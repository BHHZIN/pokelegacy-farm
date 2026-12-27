#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod reader;
mod bridge;
use rusqlite::{Connection, OptionalExtension, params, TransactionBehavior};
use serde_json::{json, Value};
use std::{fs, path::{Path, PathBuf}, time::{SystemTime,UNIX_EPOCH},io::Write};
use tauri::Manager;

fn err(e:impl std::fmt::Display)->String { e.to_string() }
fn now()->u128 {SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_millis()}
fn diagnostic()->bool {std::env::args_os().any(|arg|arg=="--diagnostico")}
fn dir(app:&tauri::AppHandle)->Result<PathBuf,String>{
 if diagnostic(){
  static WORK:std::sync::OnceLock<PathBuf>=std::sync::OnceLock::new();
  return Ok(WORK.get_or_init(||std::env::temp_dir().join(format!("diario-diagnostico-{}-{}",std::process::id(),now()))).clone())
 }
 app.path().app_data_dir().map_err(err)
}
fn connect(folder:&Path)->Result<Connection,String>{
 fs::create_dir_all(folder).map_err(err)?;
 let db=folder.join("diario.sqlite");
 let mut c=Connection::open(db).map_err(err)?;
 c.busy_timeout(std::time::Duration::from_secs(5)).map_err(err)?;
 let version:i64=c.pragma_query_value(None,"user_version",|r|r.get(0)).map_err(err)?;
 if version>1{return Err("Banco de uma versão mais recente. Atualize o aplicativo.".into())}
 if version==0 {
  let tables:i64=c.query_row("select count(*) from sqlite_master where type='table'",[],|r|r.get(0)).map_err(err)?;
  if tables>0 {c.backup("main",folder.join(format!("antes-da-migracao-{}.sqlite",now())),None).map_err(err)?;}
  let tx=c.transaction_with_behavior(TransactionBehavior::Immediate).map_err(err)?;
  tx.execute_batch("CREATE TABLE IF NOT EXISTS revisions (id INTEGER PRIMARY KEY, saved TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, payload TEXT NOT NULL CHECK(json_valid(payload)));PRAGMA user_version=1;").map_err(err)?;
  tx.commit().map_err(err)?;
 }
 Ok(c)
}
fn latest(c:&Connection, offset:i64)->Result<Value,String>{
 let revision:i64=c.query_row("SELECT COALESCE(MAX(id),0) FROM revisions",[],|r|r.get(0)).map_err(err)?;
 let row:Option<(String,String)>=c.query_row("SELECT payload,saved FROM revisions ORDER BY id DESC LIMIT 1 OFFSET ?1",[offset],|r|Ok((r.get(0)?,r.get(1)?))).optional().map_err(err)?;
 if let Some((data,saved))=row {Ok(json!({"revision":revision,"data":serde_json::from_str::<Value>(&data).map_err(err)?,"saved":saved}))}
 else {Ok(json!({"revision":revision,"data":null}))}
}
fn commit(c:&mut Connection,expected:i64,data:&Value)->Result<i64,String>{
 if data["version"]!=2 || !matches!(data["profiles"].as_array(),Some(v) if (1..=4).contains(&v.len())) {return Err("Formato inválido".into())}
 let s=data.to_string();
 if s.len()>24*1024*1024{return Err("O diário excedeu 24 MB. Exporte uma cópia antes de continuar.".into())}
 let tx=c.transaction_with_behavior(TransactionBehavior::Immediate).map_err(err)?;
 let rev:i64=tx.query_row("SELECT COALESCE(MAX(id),0) FROM revisions",[],|r|r.get(0)).map_err(err)?;
 if rev!=expected{return Err("Dados alterados em outra janela. Feche e reabra o diário.".into())}
 // Agrupe os checkpoints consecutivos sem expulsar as revisões manuais em três minutos.
 // A revisão segue monotônica para manter a trava de concorrência entre janelas.
 let tick=if rev>=2 {
  let (a,b):(String,String)=tx.query_row("SELECT payload,(SELECT payload FROM revisions WHERE id < ?1 ORDER BY id DESC LIMIT 1) FROM revisions WHERE id=?1",[rev],|r|Ok((r.get(0)?,r.get(1)?))).map_err(err)?;
  let same=|raw:String|->bool{
   let Ok(mut doc)=serde_json::from_str::<Value>(&raw)else{return false};
   let mut next=data.clone();
   for x in [&mut doc,&mut next]{
    if let Some(profiles)=x["profiles"].as_array_mut(){
     for profile in profiles{
      if let Some(pilot)=profile.get_mut("pilot"){
       *pilot=json!({"index":pilot["index"],"enabled":pilot["enabled"],"startedAt":pilot["startedAt"]});
      }
      if let Some(live)=profile.get_mut("continuous"){
       *live=Value::Null;
      }
     }
    }
   }
   doc==next
  };
  data["profiles"].as_array().unwrap().iter().any(|x|x["pilot"]["enabled"]==true)&&same(a)&&same(b)
 }else{false};
 tx.execute("INSERT INTO revisions(id,payload) VALUES(?1,?2)",params![rev+1,s]).map_err(err)?;
 if tick {tx.execute("DELETE FROM revisions WHERE id=?1",[rev]).map_err(err)?;}
 tx.execute("DELETE FROM revisions WHERE id NOT IN (SELECT id FROM revisions ORDER BY id DESC LIMIT 20)",[]).map_err(err)?;
 tx.commit().map_err(err)?;
 Ok(rev+1)
}
#[tauri::command]
fn load_diary(app:tauri::AppHandle,offset:i64)->Result<Value,String>{
 let mut result=latest(&connect(&dir(&app)?)?,offset)?;
 if diagnostic(){result["diagnostic"]=json!(true);}
 else if std::env::args_os().any(|a|a=="--livre"){result["free"]=json!(true);}
 else if std::env::args_os().any(|a|a=="--piloto"){result["pilot"]=json!(true);}
 Ok(result)
}
#[tauri::command]
fn check_done(app:tauri::AppHandle,code:i32){
 if diagnostic(){app.exit(code);}
}
#[tauri::command]
fn save_diary(app:tauri::AppHandle,expected:i64,data:Value)->Result<i64,String>{
 commit(&mut connect(&dir(&app)?)?,expected,&data)
}
#[tauri::command]
fn export_diary(app:tauri::AppHandle,data:Value)->Result<String,String>{
 let file=app.path().download_dir().map_err(err)?.join(format!("diario-caca-{}.json",now()));
 let mut out=fs::OpenOptions::new().write(true).create_new(true).open(&file).map_err(err)?;
 out.write_all(data.to_string().as_bytes()).map_err(err)?;
 out.sync_all().map_err(err)?;
 Ok(file.display().to_string())
}
fn main(){
 tauri::Builder::default().setup(|app|{
  if diagnostic(){
    let path=dir(app.handle())?;
    fs::create_dir(&path)?;
    let handle=app.handle().clone();
    std::thread::spawn(move||{std::thread::sleep(std::time::Duration::from_secs(35));handle.exit(11);});
  }else{
    app.manage(bridge::init(dir(app.handle())?));
    if let Some(window)=app.get_webview_window("main"){
      if std::env::args_os().any(|a|a=="--discreto"){
        // Apenas a janela do Diário. O navegador e a aplicação do usuário não recebem comandos.
        use windows::Win32::UI::WindowsAndMessaging::{ShowWindow,SW_SHOWMINNOACTIVE};
        unsafe {let _=ShowWindow(window.hwnd()?,SW_SHOWMINNOACTIVE);}
      }else{window.show()?;}
    }
  }
  Ok(())
 }).invoke_handler(tauri::generate_handler![load_diary,save_diary,export_diary,check_done,bridge::live_config,bridge::live_poll,bridge::live_rotate]).run(tauri::generate_context!()).expect("Erro ao iniciar o diário");
}
#[cfg(test)]
mod tests {
 use super::*;
 #[test] fn atomic_and_reopen(){
 let p=std::env::temp_dir().join(format!("diario-test-{}-{}",std::process::id(),now()));
 let mut c=connect(&p).unwrap();
 let data=json!({"version":2,"profiles":[{"name":"Teste"}]});
 assert_eq!(commit(&mut c,0,&data).unwrap(),1);
 assert!(commit(&mut c,0,&data).is_err());
 assert!(commit(&mut c,1,&json!({})).is_err());
 c.execute_batch("CREATE TRIGGER fail BEFORE DELETE ON revisions BEGIN SELECT RAISE(ABORT,'falha'); END;").unwrap();
 for i in 1..20{commit(&mut c,i,&data).unwrap();}
 assert!(commit(&mut c,20,&data).is_err());
 drop(c);
 let recovered=latest(&connect(&p).unwrap(),0).unwrap();
 assert_eq!(recovered["revision"],20);
 assert_eq!(recovered["data"],data);
 fs::remove_file(p.join("diario.sqlite")).unwrap();
 fs::remove_dir(p).unwrap();
 }
}
