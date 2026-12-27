//! Recepção local de contadores. A extensão pareada recebe apenas as notas das quatro rotas.
use crate::{connect,dir,err,now,reader};
use rusqlite::{params,Connection,OptionalExtension,TransactionBehavior};
use serde_json::{json,Value};
use std::{path::{Path,PathBuf},sync::{Arc,Mutex},net::{TcpListener,TcpStream},io::{Read,Write},thread,time::Duration};

const HOST:&str="127.0.0.1:34761";
const RETENTION:i64=72*3600*1000;
const INPUTS:[&str;12]=["caught","xp","goldRate","xpRate","balance","loot","care","capture","ultra","hyper","revive","legacy"];
#[derive(Default)]
struct State {
 account:String, native:bool, code:String, listener:bool, note:String, last_extension:i64, last_sample:i64,
 hud:Value, ranking:Value, offers:Vec<Value>, scan:Value, materials:Value, decision:Value, control:Value, receipt:Value, daily:Value, hunt_daily:Value, supplies:Value, control_at:i64, contracts:Value, rejected:u32, rejected_since:i64, generation:u64
}
#[derive(Clone,Default)]
pub struct Bridge(Arc<Mutex<State>>);
fn timestamp()->i64 {now() as i64}
fn fresh_code()->Result<String,String>{
 let mut bytes=[0u8;4];
 getrandom::fill(&mut bytes).map_err(|_|"Falha ao gerar código local")?;
 Ok(format!("{:08X}",u32::from_le_bytes(bytes)))
}
// Um vínculo por instalação local. Não incluir o código em revisões do diário,
// arquivos de diagnóstico, exportações ou respostas enviadas ao navegador.
const PAIRING_DB:&str="pareamento.sqlite";
fn pairing_code(folder:&Path, rotate:bool)->Result<String,String>{
 let storage_error=|_:rusqlite::Error|"Não foi possível abrir ou atualizar o pareamento local.".to_owned();
 std::fs::create_dir_all(folder).map_err(|_|"Pasta do pareamento indisponível.")?;
 let mut connection=Connection::open(folder.join(PAIRING_DB)).map_err(storage_error)?;
 connection.busy_timeout(Duration::from_secs(3)).map_err(storage_error)?;
 // Duas aberturas simultâneas não podem gerar dois códigos iniciais.
 let tx=connection.transaction_with_behavior(TransactionBehavior::Immediate).map_err(storage_error)?;
 tx.execute_batch("CREATE TABLE IF NOT EXISTS pairing (
    id INTEGER PRIMARY KEY CHECK(id=1),
    code TEXT NOT NULL CHECK(length(code)=8 AND code NOT GLOB '*[^A-F0-9]*')
 )").map_err(storage_error)?;
 let previous:Option<String>=tx.query_row("SELECT code FROM pairing WHERE id=1",[],|row|row.get(0))
     .optional().map_err(storage_error)?;
 let code=match previous.as_ref(){
  Some(current) if !rotate=>{
   if current.len()!=8||!current.bytes().all(|b|b.is_ascii_hexdigit()){
    return Err("Pareamento inválido. Gere um novo código.".into());
   }
   current.to_ascii_uppercase()
  }
  _=>{
   let mut value=fresh_code()?;
   while previous.as_ref().is_some_and(|old|old.eq_ignore_ascii_case(&value)){
    value=fresh_code()?;
   }
   tx.execute("INSERT INTO pairing(id,code) VALUES(1,?1) ON CONFLICT(id) DO UPDATE SET code=excluded.code",
       [&value]).map_err(storage_error)?;
   value
  }
 };
 tx.commit().map_err(storage_error)?;
 Ok(code)
}
fn db(folder:&Path)->Result<Connection,String>{
 let c=connect(folder)?;
 c.execute_batch("CREATE TABLE IF NOT EXISTS live_samples(
  t INTEGER PRIMARY KEY, trainer TEXT NOT NULL, body TEXT NOT NULL CHECK(json_valid(body))
 ); CREATE INDEX IF NOT EXISTS sample_which ON live_samples(trainer,t);
 CREATE TABLE IF NOT EXISTS wallet(
  t INTEGER PRIMARY KEY, trainer TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount>=0)
 ); CREATE INDEX IF NOT EXISTS wallet_which ON wallet(trainer,t);").map_err(err)?;
 Ok(c)
}
fn sanitize(raw:Value,source:&str,stamp:i64,account:&str)->Result<Value,String>{
 let mut body=json!({"source":source,"at":stamp});
 let invalid=||"Amostra incompleta ou inválida".to_string();
 let player=raw["account"].as_str().ok_or_else(invalid)?.trim();
 if player.is_empty()||!player.eq_ignore_ascii_case(account){return Err("Treinador diferente do perfil em teste".into());}
 let active=raw["active"].as_bool().ok_or_else(invalid)?;
 body["account"]=json!(account);
 body["active"]=json!(active);
 for (k,limit) in [("route",90),("pokemon",50),("bonuses",160)]{
  let s=raw[k].as_str().unwrap_or("").trim();
  if (k!="bonuses" && active && s.is_empty())||s.chars().count()>limit||s.chars().any(|c|c.is_control()) {return Err(invalid())}
  body[k]=json!(s);
 }
 for (k,max) in [("level",100000),("seconds",315360000),("kills",1000000000)]{
  let n=raw[k].as_u64().ok_or_else(invalid)?;
  if n>max || (k=="level"&&n==0){return Err(invalid())}
  body[k]=json!(n);
 }
 for k in INPUTS {
  if !raw[k].is_null(){
   let n=raw[k].as_f64().ok_or_else(invalid)?;
   if n.abs()>1e14||(!matches!(k,"balance"|"goldRate")&&n<0.)||(!matches!(k,"goldRate"|"xpRate")&&n.fract()!=0.){return Err(invalid())}
  }
  body[k]=raw[k].clone();
 }
 Ok(body)
}
fn store(folder:&Path,b:&Bridge,v:Value,source:&str,gen:u64)->Result<(),String>{
 let mut state=b.0.lock().unwrap();
 let at=timestamp();
 if state.generation!=gen||state.account.is_empty(){return Err("Coleta inativa".into())}
 if source=="windows" && at-state.last_extension<35000{return Ok(())}
 let sample=sanitize(v,source,at,&state.account)?;
 if source=="brave"{state.last_extension=at;}
 if at-state.last_sample<2500{return Ok(())}
 let c=db(folder)?;
 c.execute("INSERT INTO live_samples(t,trainer,body) VALUES(?1,?2,?3)",params![at,state.account,sample.to_string()]).map_err(err)?;
 c.execute("DELETE FROM live_samples WHERE t<?1",[at-RETENTION]).map_err(err)?;
 state.last_sample=at;
 state.note=if source=="brave"{"Extensão conectada"}else{"Leitura do Windows conectada"}.to_owned();
 Ok(())
}
// Saldo da carteira enviado pela automação. Guarda o caixa mais recente por
// perfil; o Diário lê no live_poll para mostrar o saldo sem leitura manual.
fn store_wallet(folder:&Path,b:&Bridge,v:Value,gen:u64)->Result<(),String>{
 let at=timestamp();
 let player=v["account"].as_str().ok_or_else(||"Carteira inválida".to_string())?.trim();
 let wallet=v["wallet"].as_i64().ok_or_else(||"Carteira inválida".to_string())?;
 if wallet<0||wallet>1_000_000_000_000_00{return Err("Carteira fora de faixa".into())}
 let state=b.0.lock().unwrap();
 if state.generation!=gen||state.account.is_empty(){return Err("Coleta inativa".into())}
 if player.is_empty()||!player.eq_ignore_ascii_case(&state.account){return Err("Treinador diferente do perfil em teste".into())}
 let c=db(folder)?;
 c.execute("INSERT INTO wallet(t,trainer,amount) VALUES(?1,?2,?3)",params![at,state.account,wallet]).map_err(err)?;
 c.execute("DELETE FROM wallet WHERE t<?1",[at-RETENTION]).map_err(err)?;
 Ok(())
}
fn origin_allowed(origin:&str)->bool{
 origin.strip_prefix("chrome-extension://").is_some_and(|s|s.len()==32&&s.bytes().all(|b|(b'a'..=b'p').contains(&b)))
}
fn strategy(b:&Bridge,value:Value,generation:u64)->Result<Value,String>{
 let mut s=b.0.lock().unwrap();
 let now=timestamp();
 if s.account.is_empty()||s.generation!=generation||value["account"].as_str()!=Some(&s.account){
  return Err("Treinador divergente".into())
 }
 if value["sync"]==true{
  if !(0..=30000).contains(&(now-s.control_at))||!s.control.is_object(){return Ok(json!({"ok":true,"control":null}))}
  if value["ack"].is_string()&&value["ack"]==s.control["id"]{
   s.receipt=json!({"id":value["ack"],"at":now,"tasks":value["tasks"]==true,"travel":value["travel"]==true});
  }
  return Ok(json!({"ok":true,"control":s.control}))
 }
 let hunt=value.get("huntDaily").is_some();
 if let Some(items)=value[if hunt{"huntDaily"}else{"daily"}].as_array(){
  let enabled=if hunt{s.control["huntDaily"].is_object()}else{s.control["daily"]==true};
  let max_rows=if hunt{2}else{24};
  if !enabled||!(0..=30000).contains(&(now-s.control_at))||!value["id"].is_string()||
     value["id"]!=s.control["id"]||items.is_empty()||items.len()>max_rows{return Err("Diárias inválidas".into())}
  let mut rows=Vec::new();
  for item in items {
   let title=item["title"].as_str().filter(|t|!t.is_empty()&&t.len()<=360&&!t.chars().any(char::is_control)).ok_or("Missão inválida")?;
   let progress=item["progress"].as_str().filter(|t|t.len()<40&&t.bytes().all(|b|b"0123456789. /".contains(&b))).ok_or("Progresso inválido")?;
   let mask=item["mask"].as_u64().filter(|n|*n<256).ok_or("Destino inválido")?;
   let kind=if hunt { item["kind"].as_str().filter(|k|matches!(*k,"kill"|"capture")).ok_or("Tipo inválido")? }else{"pass"};
   if hunt&&s.control["huntDaily"][kind]=="off"{return Err("Pausada".into())}
   let mut row=json!({"kind":kind,"title":title,"progress":progress,"done":item["done"]==true,"mask":mask});
   if hunt{
    row["options"]=json!({});
    for key in ["easy","medium","hard"]{
     let opt=&item["options"][key];
     if let Some(amount)=opt["amount"].as_u64().filter(|n|*n>0&&*n<=1000000){
      row["options"][key]=json!({"amount":amount,"locked":opt["locked"]==true});
     }
    }
    if let Some(d)=item["difficulty"].as_str().filter(|d|matches!(*d,"Fácil"|"Médio"|"Difícil"|"Outland")){row["difficulty"]=json!(d)}
    if let Some(locations)=item["locations"].as_array(){
     row["locations"]=json!(locations.iter().filter_map(Value::as_str).filter(|n|n.len()<=140&&!n.chars().any(char::is_control)).take(4).collect::<Vec<_>>());
    }
    row["claimed"]=json!(item["claimed"]==true&&item["done"]==true);
   }
   rows.push(row);
  }
  let report=json!({"at":now,"rows":rows});
  if hunt{s.hunt_daily=report}else{s.daily=report}
  return Ok(json!({"ok":true}))
 }
 if let Some(items)=value["supplies"].as_object(){
  if value["id"]!=s.control["id"]||!s.control["other"].is_object(){return Err("Meta diferente".into())}
  let qty=|k:&str|items.get(k).and_then(Value::as_u64).filter(|n|*n<=100_000_000_000_000).ok_or("Quantidade inválida");
  s.supplies=json!({"at":now,"goal":s.control["other"]["key"],"first":qty("first")?,"second":qty("second")?,"gold":qty("gold")?});
  return Ok(json!({"ok":true}))
 }
 if let Some(items)=value["materials"].as_object(){
  let quantity=|k:&str|items.get(k).and_then(Value::as_u64).filter(|n|*n<=1_000_000_000).ok_or("Quantidade inválida");
  let gold=items.get("gold").and_then(Value::as_u64).filter(|n|*n<=100_000_000_000_000).ok_or("Caixa inválido")?;
  s.materials=json!({"at":now,"account":s.account,"darkness":quantity("darkness")?,"venom":quantity("venom")?,"gold":gold});
  return Ok(json!({"ok":true}))
 }
 if let Some(reason)=value["decision"].as_str(){
  let destination=value["destination"].as_u64().filter(|r|*r<8).ok_or("Rota inválida")?;
  if !matches!(reason,"profit"|"sample"|"least"|"materials"|"mission"|"return"|"score"|"shiny"|"daily"|"benchmark"|"yield"){return Err("Decisão inválida".into())}
  s.decision=json!({"at":now,"destination":destination,"reason":reason});
  return Ok(json!({"ok":true}))
 }
 if value["marketReady"]==true{return Ok(json!({"ok":true,"limit":2048}))}
 if let Some(report)=value["scan"].as_object(){
  let start=report.get("start").and_then(Value::as_i64).filter(|t|(0..=180000).contains(&(now-t))).ok_or("Horário inválido")?;
  let total=report.get("total").and_then(Value::as_u64).filter(|n|*n<=50000).ok_or("Quantidade inválida")?;
  let count=s.offers.iter().filter(|o|o["at"].as_i64().is_some_and(|t|t>=start)).count();
  let complete=total>0&&total==count as u64&&value["scan"]["complete"]==true;
  s.scan=json!({"start":start,"at":now,"total":total,"count":count,"complete":complete});
  return Ok(json!({"ok":true,"count":count,"complete":complete}))
 }
 if let Some(items)=value["offers"].as_array(){
  if items.len()>32{return Err("Limite de anúncios".into())}
  for item in items {
   let Some(species)=item["species"].as_str() else{continue};
   let Some(price)=item["price"].as_u64() else{continue};
   let Some(currency @ ("GOLD"|"LC"))=item["currency"].as_str() else{continue};
   if species.trim().is_empty()||species.chars().count()>45||!species.chars().all(|c|c.is_alphanumeric()||" .’'-♀♂:".contains(c))||!(1..=9_007_199_254_740_991).contains(&price){continue}
   s.offers.retain(|a|a["species"]!=species||a["currency"]!=currency);
   s.offers.push(json!({"species":species,"price":price,"currency":currency,"at":now}));
  }
  if s.offers.len()>2048{let n=s.offers.len()-2048;s.offers.drain(..n);}
  return Ok(json!({"ok":true}))
 }
 let route=value["route"].as_u64().filter(|r|*r<8).ok_or("Rota inválida")?;
 let goals=value["goals"].as_u64().filter(|g|*g<256).ok_or("Contratos inválidos")?;
 s.contracts=json!({"at":now,"route":route,"goals":goals});
 let r=&s.ranking;
 let fresh=r["at"].as_i64().is_some_and(|t|(0..=90000).contains(&(now-t)));
 let current=fresh&&r["route"]==route&&r["account"]==s.account;
 Ok(json!({"ok":true,"classic":r["classic"]==true,"ranking":if current{json!({"account":s.account,"route":route,"at":r["at"],"economy":r["economy"],"scores":r["scores"],"bonus":r["bonus"],"emergency":r["emergency"],"objective":r["objective"]})}else{Value::Null}}))
}
fn receive(stream:&mut TcpStream,b:&Bridge,path:&Path)->Result<Value,String>{
 let bad=||"Pedido inválido".to_string();
 let mut buf=[0u8;20480];
 let mut n=0;
 let (start,size,code,wallet,planning)=loop{
  if n>=buf.len(){return Err(bad())}
  let amount=stream.read(&mut buf[n..]).map_err(|_|bad())?;
  if amount==0{return Err(bad())}
  n+=amount;
  let mut hs=[httparse::EMPTY_HEADER;48];
  let mut req=httparse::Request::new(&mut hs);
  if let httparse::Status::Complete(end)=req.parse(&buf[..n]).map_err(|_|bad())?{
   let header=|key:&str|req.headers.iter().find(|h|h.name.eq_ignore_ascii_case(key)).and_then(|h|std::str::from_utf8(h.value).ok()).unwrap_or("");
   let wallet=req.path==Some("/v1/carteira");
   let planning=req.path==Some("/v1/estrategia");
   if !planning&&!wallet&&req.path!=Some("/v1/amostra")||req.method!=Some("POST")||header("Host")!=HOST||!origin_allowed(header("Origin"))||
    header("Content-Type").split(';').next()!=Some("application/json")||!header("Transfer-Encoding").is_empty(){return Err(bad())}
   let len=header("Content-Length").parse::<usize>().map_err(|_|bad())?;
   if len>(if planning{16384}else{4096})||len+end>buf.len(){return Err(bad())}
   break (end,len,header("X-Diario-Code").to_owned(),wallet,planning)
  }
 };
 let generation={
  let mut s=b.0.lock().unwrap();
  if s.code.is_empty()||s.account.is_empty(){return Err("Coleta inativa".into())}
  let stamp=timestamp();
  if stamp-s.rejected_since>60000{s.rejected=0;s.rejected_since=stamp}
  if s.rejected>=12{return Err("Muitas tentativas. Aguarde um minuto.".into())}
  if code.len()!=8||!s.code.eq_ignore_ascii_case(&code){s.rejected+=1;return Err("Código inválido".into())}
  s.generation
 };
 if n<start+size{stream.read_exact(&mut buf[n..start+size]).map_err(|_|bad())?}
 let value=serde_json::from_slice::<Value>(&buf[start..start+size]).map_err(|_|bad())?;
 if planning{return strategy(b,value,generation)}
 if wallet{
  store_wallet(path,b,value,generation).map_err(|e|if e.contains("Treinador")||e.contains("inativa"){e}else{"Carteira não recebida".into()})
 }else{
  store(path,b,value,"brave",generation).map_err(|e|if e.contains("Treinador")||e.contains("inativa"){e}else{"Amostra não recebida".into()})
 }?;
 Ok(json!({"ok":true}))
}
fn serve(listener:TcpListener,folder:PathBuf,b:Bridge){
 for mut s in listener.incoming().flatten(){
  let _=s.set_read_timeout(Some(Duration::from_secs(2)));
  let _=s.set_write_timeout(Some(Duration::from_secs(2)));
  let (status,reply)=match receive(&mut s,&b,&folder){
   Ok(v)=>("200 OK",v),Err(e)=>("400 Bad Request",json!({"ok":false,"error":e}))
  };
  let body=reply.to_string();
  let _=write!(s,"HTTP/1.1 {status}\r\nContent-Type: application/json; charset=utf-8\r\nConnection: close\r\nCache-Control: no-store\r\nContent-Length: {}\r\n\r\n{body}",body.len());
 }
}
pub fn init(folder:PathBuf)->Bridge{
 let b=Bridge::default();
 if let Ok(listener)=TcpListener::bind(HOST){
  b.0.lock().unwrap().listener=true;
  let copy=b.clone();let root=folder.clone();
  thread::spawn(move||serve(listener,root,copy));
 }
 let extra=b.clone();
 thread::spawn(move||loop{
  let request={let s=extra.0.lock().unwrap();(s.native&&!s.account.is_empty(),s.generation)};
  if request.0{
   if let Ok(mut v)=reader::read_hud(){
    let mut s=extra.0.lock().unwrap();
    if s.generation==request.1 && v["account"].as_str()==Some(s.account.as_str()){
     v["at"]=json!(timestamp());
     s.hud=v;
    }
   }
  }
  thread::sleep(Duration::from_secs(15));
 });
 let copy=b.clone();
 thread::spawn(move||loop{
  let req={let s=copy.0.lock().unwrap();(s.native&&!s.account.is_empty()&&timestamp()-s.last_extension>35000,s.generation)};
  if req.0{
   let response=reader::read().and_then(|v|store(&folder,&copy,v,"windows",req.1));
   if let Err(message)=response{
    let mut s=copy.0.lock().unwrap();
    if s.generation==req.1 && timestamp()-s.last_extension>35000{s.note=message}
   }
  }
  thread::sleep(Duration::from_secs(if req.0{9}else{1}));
 });
 b
}
fn configure(folder:&Path,bridge:&Bridge,account:String,native:bool)->Result<Value,String>{
 if account.len()>160||account.chars().any(|c|c.is_control()){return Err("Perfil inválido".into())}
 let account=account.trim().to_owned();
 let mut s=bridge.0.lock().unwrap();
 if s.account!=account||s.native!=native{
  s.generation+=1;s.ranking=Value::Null;s.contracts=Value::Null;s.offers.clear();s.scan=Value::Null;s.materials=Value::Null;s.decision=Value::Null;s.control=Value::Null;s.receipt=Value::Null;s.daily=Value::Null;s.hunt_daily=Value::Null;s.supplies=Value::Null;s.hud=Value::Null;s.last_extension=0;s.last_sample=0;s.account=account;s.native=native;
  s.note="Esperando uma leitura do Analisador".into();
 }
 if s.account.is_empty()||!s.listener{
  return Ok(json!({"listener":false,"code":"","note":s.note}));
 }
 if s.code.is_empty(){
  match pairing_code(folder,false){
   Ok(code)=>s.code=code,
   Err(message)=>return Ok(json!({"listener":false,"code":"","note":s.note,"pairingError":message})),
  }
 }
 Ok(json!({"listener":true,"code":s.code,"note":s.note}))
}
#[tauri::command]
pub fn live_config(app:tauri::AppHandle,bridge:tauri::State<'_,Bridge>,account:String,native:bool)->Result<Value,String>{
 configure(&dir(&app)?,&bridge,account,native)
}
fn rotate(folder:&Path,bridge:&Bridge)->Result<Value,String>{
 let mut s=bridge.0.lock().unwrap();
 if !s.listener{return Err("Ponte indisponível. Confira se há outro Diário aberto.".into())}
 // A gravação é confirmada antes de substituir o código em memória. O mesmo
 // bloqueio protege o aceite de POST e o descarte de leituras já em trânsito.
 let new_code=pairing_code(folder,true)?;
 s.code=new_code;
 s.generation+=1;s.ranking=Value::Null;s.contracts=Value::Null;s.offers.clear();s.scan=Value::Null;s.materials=Value::Null;s.decision=Value::Null;s.control=Value::Null;s.receipt=Value::Null;s.daily=Value::Null;s.hunt_daily=Value::Null;s.supplies=Value::Null;
 s.rejected=0;s.rejected_since=0;s.last_extension=0;
 s.note="Código trocado. Pareie novamente a extensão.".into();
 Ok(json!({"listener":true,"code":s.code,"note":s.note}))
}
#[tauri::command]
pub fn live_rotate(app:tauri::AppHandle,bridge:tauri::State<'_,Bridge>)->Result<Value,String>{
 rotate(&dir(&app)?,&bridge)
}
fn samples(c:&Connection,account:&str,after:i64)->Result<Vec<Value>,String>{
 let mut stmt=c.prepare("SELECT body FROM live_samples WHERE trainer=?1 AND t>?2 ORDER BY t LIMIT 500").map_err(err)?;
 let rows=stmt.query_map(params![account,after],|r|r.get::<_,String>(0)).map_err(err)?;
 let mut v=Vec::new();
 for row in rows { v.push(serde_json::from_str::<Value>(&row.map_err(err)?).map_err(err)?); }
 Ok(v)
}
fn latest_wallet(c:&Connection,account:&str)->Result<Option<(i64,i64)>,String>{
 c.query_row("SELECT amount,t FROM wallet WHERE trainer=?1 ORDER BY t DESC LIMIT 1",params![account],|r|Ok((r.get(0)?,r.get(1)?))).optional().map_err(err)
}
#[tauri::command]
pub fn live_poll(app:tauri::AppHandle,bridge:tauri::State<'_,Bridge>,account:String,after:i64,ranking:Option<Value>,control:Option<Value>)->Result<Value,String>{
 let (note,enabled,hud,offers,contracts,scan,materials,decision,receipt,daily,hunt_daily,supplies)={
  let mut s=bridge.0.lock().unwrap();
  let enabled=!s.account.is_empty()&&s.account==account;
  if enabled{s.ranking=ranking.unwrap_or(Value::Null);s.control=control.unwrap_or(Value::Null);s.control_at=timestamp()}
  (s.note.clone(),enabled,s.hud.clone(),s.offers.clone(),s.contracts.clone(),s.scan.clone(),s.materials.clone(),s.decision.clone(),s.receipt.clone(),s.daily.clone(),s.hunt_daily.clone(),s.supplies.clone())
 };
 if !enabled{return Err("Coleta encerrada".into())}
 let folder=dir(&app)?;
 let c=db(&folder)?;
 let batch=samples(&c,&account,after)?;
 let wallet=latest_wallet(&c,&account)?;
 // Diagnóstico local sem credenciais, conteúdo da página ou nomes de outras janelas.
 let status=json!({"t":timestamp(),"note":note,"received":batch.len()});
 let _=std::fs::write(folder.join("coleta-status.json"),status.to_string());
 Ok(json!({"note":note,"batch":batch,"offers":offers,"contracts":contracts,"scan":scan,"materials":materials,"decision":decision,"receipt":receipt,"daily":daily,"huntDaily":hunt_daily,"supplies":supplies,"hud":hud,"wallet":wallet.map(|r|r.0),"walletAt":wallet.map(|r|r.1)}))
}
#[cfg(test)]
mod tests{
 use super::*;
 use std::fs;
 fn measure()->Value{json!({"account":"Ana","active":true,"level":145,"pokemon":"Gengar","route":"Santuário Feérico","kills":32,"seconds":300,"chat":"ignorar","at":10})}
 fn temp_folder(tag:&str)->PathBuf{
  std::env::temp_dir().join(format!("diario-test-{tag}-{}-{}",std::process::id(),now()))
 }
 fn listening()->Bridge{
  let b=Bridge::default();
  b.0.lock().unwrap().listener=true;
  b
 }
 fn paired(folder:&Path,bridge:&Bridge)->String{
  let reply=configure(folder,bridge,"Ana".to_owned(),true).unwrap();
  assert!(reply["listener"]==true);
  let code=reply["code"].as_str().unwrap();
  assert!(code.len()==8&&code.bytes().all(|b|b.is_ascii_hexdigit()&&!b.is_ascii_lowercase()));
  code.to_owned()
 }
 fn post(b:&Bridge,path:&Path,code:&str)->Result<(),String>{
  let listener=TcpListener::bind("127.0.0.1:0").unwrap();
  let payload=measure().to_string();
  let mut client=TcpStream::connect(listener.local_addr().unwrap()).unwrap();
  let (mut server,_)=listener.accept().unwrap();
  write!(client,"POST /v1/amostra HTTP/1.1\r\nHost: {HOST}\r\nOrigin: chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\r\nContent-Type: application/json\r\nX-Diario-Code: {code}\r\nContent-Length: {}\r\n\r\n{payload}",payload.len()).unwrap();
  receive(&mut server,b,path).map(|_|())
 }
 #[test]fn pairing_survives_pause_profile_and_restart(){
  let p=temp_folder("persistence");
  let b=listening();
  let old=paired(&p,&b);
  assert!(!p.join("diario.sqlite").exists());
  let paused=configure(&p,&b,String::new(),false).unwrap();
  assert!(paused["code"]=="");
  assert!(post(&b,&p,&old).is_err());
  let other=configure(&p,&b,"Bia".to_owned(),false).unwrap();
  assert!(other["code"]==old);
  assert!(paired(&p,&b)==old);
  drop(b);
  assert!(paired(&p,&listening())==old);
  fs::remove_file(p.join(PAIRING_DB)).unwrap();fs::remove_dir(p).unwrap();
 }
 #[test]fn first_pairing_rejects_invalid_configuration_and_unbound_port(){
  let p=temp_folder("unbound");
  let b=Bridge::default();
  let offline=configure(&p,&b,"Ana".into(),true).unwrap();
  assert!(offline["listener"]==false&&offline["code"]=="");
  assert!(rotate(&p,&b).is_err());
  let bound=listening();
  assert!(configure(&p,&bound,"Ana\n".into(),true).is_err());
  assert!(configure(&p,&bound,"   ".into(),true).unwrap()["code"]=="");
  assert!(!p.exists());
  fs::write(&p,"pasta indisponível").unwrap();
  let failed=configure(&p,&bound,"Ana".into(),true).unwrap();
  assert!(failed["listener"]==false&&failed["code"]==""&&failed["pairingError"].is_string());
  assert!(bound.0.lock().unwrap().code.is_empty());
  fs::remove_file(&p).unwrap();
 }
 #[test]fn rotation_revokes_old_code_and_rejects_inflight_readings(){
  let p=temp_folder("rotate");
  let b=listening();
  let old=paired(&p,&b);
  let gen=b.0.lock().unwrap().generation;
  let reply=rotate(&p,&b).unwrap();
  let new=paired(&p,&b);
  assert!(reply["code"]==new&&old!=new);
  assert!(store(&p,&b,measure(),"brave",gen).is_err());
  assert!(post(&b,&p,&old).is_err());
  assert!(post(&b,&p,&new.to_ascii_lowercase()).is_ok());
  assert!(paired(&p,&listening())==new);
  let diary=connect(&p).unwrap();
  let leaked:i64=diary.query_row("SELECT count(*) FROM sqlite_master WHERE name='pairing'",[],|r|r.get(0)).unwrap();
  assert_eq!(leaked,0);
  assert_eq!(samples(&diary,"Ana",0).unwrap().len(),1);
  drop(diary);
  fs::remove_file(p.join("diario.sqlite")).unwrap();fs::remove_file(p.join(PAIRING_DB)).unwrap();fs::remove_dir(p).unwrap();
 }
 #[test]fn failed_rotation_preserves_prior_code(){
  let p=temp_folder("rollback");
  let b=listening();
  let old=paired(&p,&b);
  let db=Connection::open(p.join(PAIRING_DB)).unwrap();
  db.execute_batch("CREATE TRIGGER fail BEFORE UPDATE ON pairing BEGIN SELECT RAISE(ABORT,'falha'); END;").unwrap();
  assert!(rotate(&p,&b).is_err());
  assert!(paired(&p,&b)==old&&paired(&p,&listening())==old);
  drop(db);
  fs::remove_file(p.join(PAIRING_DB)).unwrap();fs::remove_dir(p).unwrap();
 }
 #[test]fn simultaneous_pairing_uses_one_code(){
  let p=temp_folder("concurrent");
  let q=p.clone();
  let task=thread::spawn(move||paired(&q,&listening()));
  let code=paired(&p,&listening());
  assert!(code==task.join().unwrap());
  fs::remove_file(p.join(PAIRING_DB)).unwrap();fs::remove_dir(p).unwrap();
 }
 #[test]fn filters_and_guards(){
  let s=sanitize(measure(),"brave",100,"Ana").unwrap();
  assert!(s.get("chat").is_none());assert_eq!(s["at"],100);
  assert!(sanitize(measure(),"brave",100,"Outra").is_err());
  assert!(!origin_allowed("https://pokelegacyonline.com.br"));
  assert!(origin_allowed("chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"));
 }
 #[test]fn strategy_requires_current_trainer_fresh_route_and_generation(){
  let b=listening();
  let rank=json!({"at":timestamp(),"account":"Ana","route":1,"economy":{"elapsed":600},"scores":[60,null,37,50],"bonus":15,"private":true});
  {let mut s=b.0.lock().unwrap();s.account="Ana".into();s.ranking=rank;}
  let request=json!({"account":"Ana","route":1,"goals":4});
  let answer=strategy(&b,request.clone(),0).unwrap();
  assert_eq!(answer["ranking"]["scores"][0],60);
  assert_eq!(answer["ranking"]["economy"]["elapsed"],600);
  assert!(answer["ranking"].get("private").is_none());
  assert!(strategy(&b,request.clone(),1).is_err());
  assert!(strategy(&b,json!({"account":"Bia","offers":[]}),0).is_err());
  assert!(strategy(&b,json!({"account":"Ana","route":0,"goals":1}),0).unwrap()["ranking"].is_null());
  b.0.lock().unwrap().ranking["at"]=json!(timestamp()-91000);
  assert!(strategy(&b,request,0).unwrap()["ranking"].is_null());
  for n in [12,20]{
   strategy(&b,json!({"account":"Ana","offers":[{"species":"Tauros","price":n,"currency":"GOLD","seller":"private"},{"species":"M","price":0,"currency":"LC"}]}),0).unwrap();
  }
  let state=b.0.lock().unwrap();
  assert_eq!(state.offers.len(),1);
  assert_eq!(state.offers[0]["price"],20);
  assert!(state.offers[0].get("seller").is_none());
 }
 #[test]fn hunt_daily_reports_require_enabled_kind(){
  let b=listening();
  {let mut s=b.0.lock().unwrap();s.account="Ana".into();s.control_at=timestamp();s.control=json!({"id":"x","huntDaily":{"kill":"watch","capture":"off"}});}
  let report=|kind:&str|strategy(&b,json!({"account":"Ana","id":"x","huntDaily":[{"title":"Abate","kind":kind,"mask":2,"progress":"0/50","done":false}]}),0);
  assert!(report("capture").is_err());
  assert!(report("kill").is_ok());
  let s=b.0.lock().unwrap();assert!(s.daily.is_null());assert_eq!(s.hunt_daily["rows"][0]["mask"],2);
 }
 #[test]fn settings_are_scoped_and_acknowledged(){
  let b=listening();
  {let mut s=b.0.lock().unwrap();s.account="Ana".into();s.control_at=timestamp();s.control=json!({"id":"abc","daily":true});}
  let ping=json!({"account":"Ana","sync":true,"ack":"abc","travel":true});
  assert!(strategy(&b,ping.clone(),1).is_err());
  assert_eq!(strategy(&b,ping.clone(),0).unwrap()["control"]["id"],"abc");
  assert_eq!(b.0.lock().unwrap().receipt["travel"],true);
  assert!(strategy(&b,json!({"account":"Bia","sync":true}),0).is_err());
  assert!(strategy(&b,json!({"account":"Ana","id":"abc","daily":[{"title":"Teste","progress":"1 / 2","mask":1}]}),0).is_ok());
  b.0.lock().unwrap().control_at=0;
  assert!(strategy(&b,ping,0).unwrap()["control"].is_null());
 }
 #[test]fn goal_receipts_and_emergency_are_scoped(){
  let b=listening();
  {let mut s=b.0.lock().unwrap();s.account="Ana".into();s.ranking=json!({"account":"Ana","at":timestamp(),"route":4,"objective":"stones","emergency":{"loss":true}})}
  let packet=json!({"account":"Ana","materials":{"darkness":5,"venom":19,"gold":1250000}});
  assert!(strategy(&b,packet.clone(),1).is_err());
  assert!(strategy(&b,json!({"account":"Ana","materials":{"gold":2}}),0).is_err());
  strategy(&b,packet,0).unwrap();
  assert_eq!(b.0.lock().unwrap().materials["venom"],19);
  let r=strategy(&b,json!({"account":"Ana","route":4,"goals":31}),0).unwrap();
  assert_eq!(r["ranking"]["emergency"]["loss"],true);
  assert_eq!(r["ranking"]["objective"],"stones");
  assert!(strategy(&b,json!({"account":"Ana","destination":8,"decision":"profit"}),0).is_err());
  assert!(strategy(&b,json!({"account":"Ana","destination":4,"decision":"materials"}),0).is_ok());
 }
 #[test]fn full_scan_preserves_more_than_256_prices_and_verifies_completion(){
  let b=listening(); b.0.lock().unwrap().account="Ana".into();
  let start=timestamp();
  for i in 0..331{
   strategy(&b,json!({"account":"Ana","offers":[{"species":format!("Mon{i}"),"currency":"GOLD","price":123}]}),0).unwrap();
  }
  let report=|total|strategy(&b,json!({"account":"Ana","scan":{"start":start,"total":total,"complete":true}}),0).unwrap();
  assert_eq!(report(332)["complete"],false);
  assert_eq!(report(331)["count"],331);
  assert_eq!(report(331)["complete"],true);
 }
 #[test]fn loopback(){
  let p=std::env::temp_dir().join(format!("diario-bridge-{}-{}",std::process::id(),now()));
  let b=Bridge::default();{let mut s=b.0.lock().unwrap();s.code="1234ABCD".into();s.account="Ana".into()}
  let l=TcpListener::bind("127.0.0.1:0").unwrap();
  let addr=l.local_addr().unwrap();
  let payload=measure().to_string();
  for code in ["sem-code","1234ABCD"]{
   let mut client=TcpStream::connect(addr).unwrap();let (mut server,_)=l.accept().unwrap();
   write!(client,"POST /v1/amostra HTTP/1.1\r\nHost: {HOST}\r\nOrigin: chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\r\nContent-Type: application/json\r\nX-Diario-Code: {code}\r\nContent-Length: {}\r\n\r\n{payload}",payload.len()).unwrap();
   assert_eq!(receive(&mut server,&b,&p).is_ok(),code=="1234ABCD");
  }
  let c=db(&p).unwrap();
  let v=samples(&c,"Ana",0).unwrap();
  assert_eq!(v.len(),1);assert!(samples(&c,"Bia",0).unwrap().is_empty());
  drop(c);fs::remove_file(p.join("diario.sqlite")).unwrap();fs::remove_dir(p).unwrap();
 }
}
