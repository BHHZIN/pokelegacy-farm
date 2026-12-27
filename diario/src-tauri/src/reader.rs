// Read-only fallback for the selected Brave game document. No text extraction
// from the full document, no input injection, screen capture, browser APIs or files.
use regex::Regex;
use serde_json::{json, Value};
use windows::{
    core::{BSTR, Interface, PWSTR},
    Win32::{
        Foundation::{CloseHandle, HWND, LPARAM},
        System::{
            Com::{CoCreateInstance, CoInitializeEx, CoUninitialize, CLSCTX_INPROC_SERVER, COINIT_MULTITHREADED},
            Threading::{OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION},
            Variant::VARIANT,
        },
        UI::{Accessibility::*, WindowsAndMessaging::*},
    },
};

const GAME: &str = "https://pokelegacyonline.com.br/jogar";
const TITLE: &str = "PokeLegacy Online";
type ResultText<T> = Result<T, String>;
type Element = IUIAutomationElement;
type Condition = IUIAutomationCondition;

fn pattern(s: &str) -> Regex { Regex::new(s).expect("expressão estática") }
fn value(s: &str, re: &str) -> Option<String> {
    Some(pattern(re).captures(s)?.get(1)?.as_str().trim().to_owned())
}
fn number(s: &str) -> Option<i64> {
    let digits = s.replace('.', "");
    digits.parse().ok()
}
fn metric(s: &str, name: &str, approximate: bool) -> Option<i64> {
    let exp = format!(r"(?i)(?:{})\s*(?:i\s*)?[:·]?\s*([+-]?)\s*\$?\s*([\d.]+(?:,\d+)?)\s*([km])?\b",name);
    let m = pattern(&exp).captures(s)?;
    let magnitude = match m.get(3).map(|u|u.as_str().to_ascii_lowercase()) {
        Some(_) if !approximate => return None,
        Some(s) if s=="k" => 1_000.,
        Some(_) => 1_000_000.,
        None => 1.,
    };
    let n = m.get(2)?.as_str().replace('.', "").replace(',', ".").parse::<f64>().ok()?;
    if !n.is_finite() || n > 1e14 {return None;}
    let sign = if m.get(1)?.as_str()=="-" {-1.} else {1.};
    Some((sign*n*magnitude).round() as i64)
}

fn parse_stats(s: &str) -> ResultText<Value> {
    let s = s.replace(['−','–','—'], "-").replace(['\u{fe0f}', '\u{200b}'], "");
    let s = s.split_whitespace().collect::<Vec<_>>().join(" ");
    let clock = pattern(r"(?i)SESSÃO\s*:?\s*(\d{1,5}):([0-5]\d):([0-5]\d)").captures(&s)
        .ok_or("Expanda o Analisador para mostrar o tempo da sessão.")?;
    let seconds = number(&clock[1]).unwrap_or_default()*3600+number(&clock[2]).unwrap_or_default()*60+number(&clock[3]).unwrap_or_default();
    let kills = metric(&s,r"Pokémons? derrotados|⚔",false)
        .ok_or("Aguardando o contador de abates no Analisador.")?;
    let caught = metric(&s,r"Pokémons? capturados|◓",false);
    // Only treat labelled totals from the expanded view as cumulative amounts.
    let full = s.to_lowercase().contains("xp ganha");
    let total = |name:&str| if full {metric(&s, name,false)} else {None};
    let xp_rate=value(&s,r"(?i)\b(XP\s*/\s*h\s+[\d.]+)\s+Loot\s*/\s*h")
        .and_then(|t|metric(&t,r"XP\s*/\s*h",false))
        .or_else(||metric(&s,r"XP\s*/\s*h",true));
    let gold_rate=metric(&s,r"Saldo da caçada\s*/\s*h",true).or_else(||{
        let n=value(&s,r"(?i)(Saldo da caçada\s*[+-]?\s*\$\s*[\d.,]+[kM]?)\s*/\s*h")?;
        metric(&n,"Saldo da caçada",true)
    });
    let no_double = s.replace("Super Revive","SuperRevive").replace("Hyper Revive","HyperRevive").replace("Hiper Revive","HiperRevive");
    let revive = [r"\bRevive",r"SuperRevive",r"H[yi]perRevive"].map(|name|
        metric(&no_double,&format!(r"{}\s*[x×]",name),false));
    let revive = if revive.iter().flatten().count()==1 {revive.into_iter().flatten().next()} else {None};
    Ok(json!({
        "seconds":seconds,"kills":kills,"caught":caught,
        "xp":total("XP ganha").or_else(||metric(&s,"XP TOTAL",false)),
        "goldRate":gold_rate,"xpRate":xp_rate,"balance":total("Saldo da caçada"),
        "loot":total("Loot recolhido"),"care":total("Cura e revive").map(i64::abs),
        "capture":total("Investido em captura").map(i64::abs),
        "ultra":metric(&s,r"Ultra Ball\s*[x×]",false),
        "legacy":metric(&s,r"Legacy Ball\s*[x×]",false),
        "hyper":metric(&s,r"Hiper Poção\s*[x×]",false),"revive":revive
    }))
}

unsafe fn selected_title(hwnd: HWND) -> String {
    let mut title = [0u16; 256];
    let n = GetWindowTextW(hwnd, &mut title);
    if n <= 0 || n as usize >= title.len() - 1 {return String::new();}
    String::from_utf16_lossy(&title[..n as usize])
}
fn allowed_url(url: &str) -> bool {
    url == GAME || url == "https://pokelegacyonline.com.br/jogar/"
}
fn selected_game(window: &str, name: &str, minimized: bool, offscreen: bool, docs: i32) -> bool {
    // Chromium exposes the selected tab's title as the window title. Never
    // search for a hidden tab by URL. If the sole game document is offscreen,
    // accept it only when it is the *only* document in that Brave window,
    // and the entire selected-tab title agrees with the document title.
    if !name.starts_with(TITLE) || !window.starts_with(TITLE) || docs < 1 {return false;}
    if minimized || offscreen {
        return docs == 1 && (window == name || window.strip_suffix(" - Brave") == Some(name));
    }
    true
}
unsafe fn brave_game(hwnd:HWND)->bool{
    if !IsWindowVisible(hwnd).as_bool() && !IsIconic(hwnd).as_bool(){return false;}
    let mut class=[0u16;96];
    let n=GetClassNameW(hwnd,&mut class);
    if n<1 || !String::from_utf16_lossy(&class[..n as usize]).starts_with("Chrome_WidgetWin_"){return false;}
    let mut pid=0;
    GetWindowThreadProcessId(hwnd,Some(&mut pid));
    let Ok(h)=OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION,false,pid) else{return false;};
    let mut path=[0u16;1024];
    let mut size=path.len() as u32;
    let query=QueryFullProcessImageNameW(h,PROCESS_NAME_WIN32,PWSTR(path.as_mut_ptr()),&mut size);
    let _=CloseHandle(h);
    if query.is_err() || !String::from_utf16_lossy(&path[..size as usize]).to_lowercase().ends_with(r"\brave.exe"){return false;}
    selected_title(hwnd).starts_with(TITLE)
}
unsafe extern "system" fn candidate(hwnd:HWND,arg:LPARAM)->windows::core::BOOL{
    if brave_game(hwnd){(*(arg.0 as *mut Vec<HWND>)).push(hwnd);}
    true.into()
}
fn text(s:windows::core::Result<BSTR>)->String {s.map(|x|x.to_string()).unwrap_or_default()}

unsafe fn matches_game(e:&Element,hwnd:HWND,docs:i32)->bool{
    let offscreen=e.CurrentIsOffscreen().map_or(true,|b|b.as_bool());
    if !selected_game(&selected_title(hwnd),&text(e.CurrentName()),IsIconic(hwnd).as_bool(),offscreen,docs) {return false;}
    if let Ok(p)=e.GetCurrentPatternAs::<IUIAutomationValuePattern>(UIA_ValuePatternId) {
        let u=text(p.CurrentValue());
        if !u.is_empty(){return allowed_url(&u)}
    }
    for attr in [UIA_ValueValuePropertyId,UIA_LegacyIAccessibleValuePropertyId]{
        if let Ok(v)=e.GetCurrentPropertyValue(attr) {
            let url=text(BSTR::try_from(&v));
            if !url.is_empty(){return allowed_url(&url)}
        }
    }
    false
}

fn ui_error(_: windows::core::Error)->String {"Não consegui ler o painel acessível. Confira a aba do jogo ou use a extensão.".into()}

unsafe fn role(a:&IUIAutomation,role:UIA_CONTROLTYPE_ID)->ResultText<Condition>{
    a.CreatePropertyCondition(UIA_ControlTypePropertyId,&VARIANT::from(role.0)).map_err(ui_error)
}
unsafe fn exact(a:&IUIAutomation,attr:UIA_PROPERTY_ID,s:&str)->ResultText<Condition>{
    a.CreatePropertyCondition(attr,&VARIANT::from(s)).map_err(ui_error)
}
unsafe fn contains(a:&IUIAutomation,attr:UIA_PROPERTY_ID,s:&str)->ResultText<Condition>{
    a.CreatePropertyConditionEx(attr,&VARIANT::from(s),PropertyConditionFlags_MatchSubstring).map_err(ui_error)
}
unsafe fn document(a:&IUIAutomation,hwnd:HWND)->ResultText<Element>{
    let root=a.ElementFromHandle(hwnd).map_err(ui_error)?;
    let cond=role(a,UIA_DocumentControlTypeId)?;
    let count=root.FindAll(TreeScope_Descendants,&cond).map_err(ui_error)?.Length().map_err(ui_error)?;
    // Filter in UIA before requesting any accessible name or URL.
    let only_game=a.CreateAndCondition(&cond,&contains(a,UIA_NamePropertyId,TITLE)?).map_err(ui_error)?;
    let docs=root.FindAll(TreeScope_Descendants,&only_game).map_err(ui_error)?;
    if docs.Length().map_err(ui_error)? == 1 {
        let doc=docs.GetElement(0).map_err(ui_error)?;
        if matches_game(&doc,hwnd,count){return Ok(doc);}
    }
    Err("Não confirmei uma única aba do PokeLegacy com o endereço do jogo. Restaure a janela do Brave ou use a extensão.".into())
}

unsafe fn analyzer(a:&IUIAutomation,doc:&Element)->ResultText<String>{
    let mut parent=doc.FindFirst(TreeScope_Descendants,&exact(a,UIA_AutomationIdPropertyId,"btnResetSession")?)
        .or_else(|_|doc.FindFirst(TreeScope_Descendants,&a.CreatePropertyCondition(UIA_NamePropertyId,&VARIANT::from("ANALISADOR"))?))
        .or_else(|_|doc.FindFirst(TreeScope_Descendants,&a.CreatePropertyCondition(UIA_NamePropertyId,&VARIANT::from("SESSÃO"))?))
        .map_err(|_|"Aguardando a janela do Analisador no jogo.")?;
    let walker=a.RawViewWalker().map_err(ui_error)?;
    let text_nodes=role(a,UIA_TextControlTypeId)?;
    let clock=exact(a,UIA_NamePropertyId,"SESSÃO")?;
    let button=role(a,UIA_ButtonControlTypeId)?;
    let allowed=a.CreateOrCondition(&text_nodes,&button).map_err(ui_error)?;
    let cache=a.CreateCacheRequest().map_err(ui_error)?;
    cache.AddProperty(UIA_NamePropertyId).map_err(ui_error)?;
    let chat=contains(a,UIA_NamePropertyId,"CHAT")?;
    let mut result=String::new();
    for _ in 0..7{
        parent=walker.GetParentElement(&parent).map_err(ui_error)?;
        if parent.CurrentControlType().map_err(ui_error)?==UIA_DocumentControlTypeId
            || matches!(text(parent.CurrentAutomationId()).as_str(),"app"|"hudFloatLayer"|"miniTeam"|"topStats")
            || parent.FindFirst(TreeScope_Descendants,&chat).is_ok(){break;}
        if parent.FindFirst(TreeScope_Descendants,&clock).is_err(){continue;}
        let labels=parent.FindAllBuildCache(TreeScope_Descendants,&allowed,&cache).map_err(ui_error)?;
        let n=labels.Length().map_err(ui_error)?;
        if n>350{break;}
        result.clear();
        for j in 0..n{
            let v=text(labels.GetElement(j).map_err(ui_error)?.CachedName());
            if v.len()<=160 {result.push_str(&v);result.push(' ');}
        }
        if result.contains('⚔') || result.contains("Pokémon derrotados"){return Ok(result)}
    }
    Err("Expanda o Analisador com o tempo da sessão e o contador de abates visíveis.".into())
}

unsafe fn sample(a:&IUIAutomation,doc:&Element)->ResultText<Value>{
    // Restrict the accessible properties to HUD markers; never request page content or input values.
    let mut rule=contains(a,UIA_NamePropertyId,"Seu perfil reúne")?;
    for (attr,s) in [
        (UIA_NamePropertyId,"SESSÃO PAUSADA"),
        (UIA_ClassNamePropertyId,"mt-slot"),(UIA_ClassNamePropertyId,"hunt-area-chip"),
        (UIA_NamePropertyId,"Tem bônus ligado"),(UIA_NamePropertyId,"GLOBAL"),
        (UIA_NamePropertyId,"EXP 1,"),(UIA_NamePropertyId,"Shiny 2,"),(UIA_NamePropertyId,"Loot 1,"),
        (UIA_NamePropertyId,"Shiny 3,"),(UIA_NamePropertyId,"Shiny 4,"),(UIA_NamePropertyId,"EXP 2,"),
    ]{
        let next=contains(a,attr,s)?;
        rule=a.CreateOrCondition(&rule,&next).map_err(ui_error)?;
    }
    let rows=doc.FindAll(TreeScope_Descendants,&rule).map_err(ui_error)?;
    let mut trainer=String::new();
    let mut route=String::new();
    let mut pokemon=String::new();
    let mut paused=false;
    let mut bonuses=Vec::new();
    for i in 0..rows.Length().map_err(ui_error)?.min(50){
        let e=rows.GetElement(i).map_err(ui_error)?;
        let n=text(e.CurrentName()).replace(['\u{fe0f}','\u{200b}','\u{200e}'],"").split_whitespace().collect::<Vec<_>>().join(" ");
        let class=text(e.CurrentClassName());
        let is_slot=class.split_whitespace().any(|s|s=="mt-slot");
        let is_route=class.split_whitespace().any(|s|s=="hunt-area-chip");
        if n.contains("SESSÃO PAUSADA"){paused=true;}
        if n.starts_with("Tem bônus ligado"){
            let event=n.to_lowercase();
            if event.contains("loot em dobro"){bonuses.push("Loot evento 2x".into())}
            if event.contains("captura de shiny em dobro"){bonuses.push("Shiny evento 2x".into())}
            if event.contains("exp em dobro")||event.contains("experiência em dobro"){bonuses.push("EXP evento 2x".into())}
        }
        if let Some(m)=value(&n,r"(?i)^((?:EXP|Shiny|Loot)\s*\d+(?:,\d+)?x|\d+(?:,\d+)?x\s*(?:EXP|Shiny|Loot)\s+GLOBAL)"){
            bonuses.push(m.split_whitespace().collect::<Vec<_>>().join(" "));
        }
        if e.CurrentControlType().ok()!=Some(UIA_ButtonControlTypeId){continue}
        if n.contains("Seu perfil reúne"){trainer=n;continue}
        // The slot's accessible label can remain stale after a change of team.
        // Only the visually selected slot is eligible, and its help text has priority.
        if !is_route && !(is_slot && class.split_whitespace().any(|x|x=="active")){continue;}
        if is_slot && matches!(n.as_str(),"Gengar"|"Blaziken"){pokemon=n.clone();}
        let legacy=e.GetCurrentPropertyValue(UIA_LegacyIAccessibleDescriptionPropertyId).ok().map(|v|text(BSTR::try_from(&v))).unwrap_or_default();
        let full=e.GetCurrentPropertyValue(UIA_FullDescriptionPropertyId).ok().map(|v|text(BSTR::try_from(&v))).unwrap_or_default();
        for v in [n,text(e.CurrentHelpText()),full,legacy]{
            let v=v.replace(['\u{fe0f}','\u{200b}','\u{200e}'],"").split_whitespace().collect::<Vec<_>>().join(" ");
            if is_slot{
                if let Some(name)=value(&v,r"^([\pL.'’ \-]{1,40})\s*·\s*em campo"){pokemon=name;}
                continue;
            }
            if let Some(r)=value(&v,r"^(?:📍|Abrir as rotas com a busca em )\s*([\pL0-9.\- '’]{1,70})$"){route=r;}
            if is_route||v.starts_with("📍")||v.starts_with("Abrir as rotas"){
                for r in ["Santuário Feérico","Mina de Ferro"] {if v.contains(r){route=r.into()}}
            }
        }
    }
    let account=value(&trainer,r"^([\pL0-9_ .\-]{1,45})\.\s+Seu perfil reúne").ok_or("O perfil ainda não está disponível no HUD.")?;
    let level=value(&trainer,r"Nível\s+(\d+)").and_then(|x|number(&x)).ok_or("Aguardando o nível do treinador.")?;
    if paused{return Ok(json!({"account":account,"level":level,"active":false,"route":"","pokemon":"","seconds":0,"kills":0,"bonuses":"","caught":null,"xp":null,"goldRate":null,"xpRate":null,"balance":null,"loot":null,"care":null,"capture":null,"ultra":null,"hyper":null,"revive":null,"legacy":null}))}
    if route.is_empty(){return Err("Aguardando o nome da rota no HUD. Mantenha a caçada ativa e expanda a faixa de bônus.".into());}
    if pokemon.is_empty(){return Err("Pokémon em campo não exposto pela acessibilidade. Use a extensão.".into());}
    let mut result=parse_stats(&analyzer(a,doc)?)?;
    bonuses.sort();
    bonuses.dedup();
    result["bonuses"]=json!(bonuses.join(" · "));
    result["account"]=json!(account);
    result["route"]=json!(route);
    result["pokemon"]=json!(pokemon);
    result["level"]=json!(level);
    result["active"]=json!(true);
    Ok(result)
}
struct Apartment;
impl Drop for Apartment {fn drop(&mut self){unsafe{CoUninitialize()}}}
/// Called from a dedicated background thread only while local monitoring is enabled.
pub fn read()->ResultText<Value>{ read_selected(sample) }
pub fn read_hud()->ResultText<Value>{ read_selected(hud) }

fn parse_hud(account:&str,rows:&[String])->Value{
    let mut result=json!({"account":account,"trackers":[]});
    let shiny=Regex::new(r"(?i)^Shiny ([\pL0-9.'’♀♂ -]{1,45})\s+([\d.]+)\s*/\s*([\d.]+)\s*brokes\b(?:\s*·\s*([\d.]+)\s*bolas?\b)?").unwrap();
    let bag=Regex::new(r"(\d\d:\d\d:\d\d) Hiper Poção ([\d.]+) · ((?:Super |Hyper )?Revive) ([\d.]+) · Ultra Ball ([\d.]+)(?: |$)").unwrap();
    let cash=Regex::new(r"^Moedas\..*Saldo atual:\s*\$\s*([\d.]+)$").unwrap();
    for n in rows{
        if let Some(c)=cash.captures(n){result["gold"]=json!(number(&c[1]));}
        let label=if n.contains("Tempo estimado de sessão para capturar o Shiny "){&n[n.rfind("Shiny ").unwrap_or(0)..]}else{n.as_str()};
        if let Some(c)=shiny.captures(label){
            if let (Some(points),Some(limit))=(number(&c[2]),number(&c[3])){
                if limit>0 && points<=limit{
                    result["trackers"].as_array_mut().unwrap().push(json!({"species":c[1].trim(),"points":points,"limit":limit,"balls":c.get(4).and_then(|v|number(v.as_str()))}));
                }
            }
        }
        if result.get("stock").is_none(){
            if let Some(c)=bag.captures(n){
                if let (Some(hyper),Some(revive),Some(ultra))=(number(&c[2]),number(&c[4]),number(&c[5])){
                    result["stock"]=json!({"clock":&c[1],"hyper":hyper,"reviveName":&c[3],"revive":revive,"ultra":ultra});
                }
            }
        }
    }
    result
}
unsafe fn hud(a:&IUIAutomation,doc:&Element)->ResultText<Value>{
    let mut rule=contains(a,UIA_NamePropertyId,"Seu perfil reúne")?;
    for marker in ["Saldo atual:","brokes","Hiper Poção ","Perfil · "]{
        rule=a.CreateOrCondition(&rule,&contains(a,UIA_NamePropertyId,marker)?).map_err(ui_error)?;
    }
    let rows=doc.FindAll(TreeScope_Descendants,&rule).map_err(ui_error)?;
    let mut account=None;
    let mut panel=None;
    let mut data=Vec::new();
    for i in 0..rows.Length().map_err(ui_error)?.min(80){
        let e=rows.GetElement(i).map_err(ui_error)?;
        let n=text(e.CurrentName()).split_whitespace().collect::<Vec<_>>().join(" ");
        let role=e.CurrentControlType().ok();
        if role==Some(UIA_ButtonControlTypeId)&&n.contains("Seu perfil reúne"){
            account=value(&n,r"^([\pL0-9_ .\-]{1,45})\.\s+Seu perfil reúne");
        }else if role==Some(UIA_ButtonControlTypeId)&&n.starts_with("Shiny ")||n.starts_with("Moedas."){
            data.push(n);
        }else if role==Some(UIA_TextControlTypeId){
            if let Some(owner)=n.strip_prefix("Perfil · "){panel=Some(owner.to_owned())}
            if n.contains("Hiper Poção ") && n.contains(" · Ultra Ball "){data.push(n)}
        }
    }
    let trainer=account.ok_or("Treinador indisponível")?;
    let mut out=parse_hud(&trainer,&data);
    if panel.as_ref()!=Some(&trainer){out.as_object_mut().unwrap().remove("stock");}
    Ok(out)
}
fn read_selected(extract:unsafe fn(&IUIAutomation,&Element)->ResultText<Value>)->ResultText<Value>{
    unsafe{
        CoInitializeEx(None,COINIT_MULTITHREADED).ok().map_err(ui_error)?;
        let _guard=Apartment;
        let mut windows:Vec<HWND>=Vec::new();
        EnumWindows(Some(candidate),LPARAM(&mut windows as *mut _ as isize)).map_err(ui_error)?;
        if windows.is_empty(){return Err("Deixe a aba do jogo selecionada em uma janela do Brave.".into())}
        if windows.len()>1{return Err("Mais de uma janela do jogo detectada. Use a extensão para selecionar a conta.".into())}
        let hwnd=windows[0]; #[cfg(test)] eprintln!("Janela do jogo minimizada: {}",IsIconic(hwnd).as_bool());
        let a:IUIAutomation=CoCreateInstance(&CUIAutomation8,None,CLSCTX_INPROC_SERVER).map_err(ui_error)?;
        if let Ok(a2)=a.cast::<IUIAutomation2>(){
            let _=a2.SetConnectionTimeout(2000);
            let _=a2.SetTransactionTimeout(3000);
        }
        let doc=document(&a,hwnd)?;
        let s=extract(&a,&doc)?;
        if !brave_game(hwnd)||!a.CompareElements(&doc,&document(&a,hwnd)?).map_err(ui_error)?.as_bool(){
            return Err("A página mudou durante a leitura.".into())
        }
        Ok(s)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_selected_minimized_or_covered_game() {
        let page="PokeLegacy Online — MMORPG de Pokémon no navegador";
        let title=format!("{page} - Brave");
        assert!(selected_game(&title,page,false,false,1));
        for (minimized,offscreen) in [(true,true),(true,false),(false,true)] {
            assert!(selected_game(&title,page,minimized,offscreen,1));
            assert!(!selected_game(&title,page,minimized,offscreen,2));
            assert!(!selected_game(&title,page,minimized,offscreen,0));
            assert!(!selected_game("PokeLegacy Online — Outra página - Brave",page,minimized,offscreen,1));
            assert!(!selected_game("Outro título - Brave",page,minimized,offscreen,1));
        }
    }
    #[test]
    fn exact_game_address_only(){
        assert!(allowed_url(GAME));
        assert!(allowed_url("https://pokelegacyonline.com.br/jogar/"));
        for url in ["","https://pokelegacyonline.com.br/","https://pokelegacyonline.com.br/jogar?extra",
                    "https://pokelegacyonline.com.br/jogar/#outra","http://pokelegacyonline.com.br/jogar",
                    "https://exemplo.invalid/jogar","https://pokelegacyonline.com.br.exemplo.invalid/jogar"] {
            assert!(!allowed_url(url));
        }
    }
    #[test]
    #[ignore = "Somente com permissão do jogador e o jogo visível"]
    fn hud_status() {
        let sample=read();
        eprintln!("Caça ativa, rota do piloto, Pokémon correspondente e números de tempo/abates/gold/h/XP/h: {:?}",sample.as_ref().map(|s|(s["active"].clone(),matches!(s["route"].as_str(),Some("Santuário Feérico"|"Mina de Ferro")),(s["route"]=="Santuário Feérico"&&s["pokemon"]=="Gengar")||(s["route"]=="Mina de Ferro"&&s["pokemon"]=="Blaziken"),s["seconds"].is_number(),s["kills"].is_number(),s["goldRate"].is_number(),s["xpRate"].is_number())));
        assert!(sample.is_ok());
    }
    #[test]
    fn compact() {
        let s = parse_stats("SESSÃO 01:02:03 PRÓXIMO NÍVEL 00:12:13 XP TOTAL 1,2M XP/H 7,8M Por hora Total Loot recolhido $311k/h Cura e revive -$71k/h Loot líquido i $239k/h Investido em captura i -$39k/h Saldo da caçada $199k/h ⚔ 1.572 ◓ 10").unwrap();
        assert_eq!(s["seconds"],3723);
        assert_eq!(s["kills"],1572);
        assert_eq!(s["caught"],10);
        assert_eq!(s["goldRate"],199000);
        assert_eq!(s["xpRate"],7800000);
        assert!(s["xp"].is_null() && s["balance"].is_null() && s["loot"].is_null());
    }
    #[test]
    fn expanded() {
        let s = parse_stats("SESSÃO 00:05:00 XP TOTAL 623k XP/H 7,4M ⚔ 36 ◓ 0 Por hora 7,4M XP/h ▾ XP/h 7.475.615 Loot/h $412.134 Cura e revive/h -$69.557 Captura/h -$37.776 Saldo da caçada/h $304.800 Sessão $28.565 ▾ Pokémon derrotados 36 Pokémon capturados 0 XP ganha 623.348 Loot recolhido $34.365 Cura e revive -$5.800 Loot líquido i $28.565 Investido em captura i -$3.150 Saldo da caçada $25.415 Hiper Poção x60 Revive x10 Ultra Ball x35 Legacy Ball x1").unwrap();
        assert_eq!(s["xp"],623348);
        assert_eq!(s["goldRate"],304800);
        assert_eq!(s["xpRate"],7475615);
        assert_eq!(s["balance"],25415);
        assert_eq!(s["care"],5800);
        assert_eq!(s["capture"],3150);
        assert_eq!(s["hyper"],60);
        assert_eq!(s["ultra"],35);
        assert_eq!(s["revive"],10);
        assert_eq!(s["legacy"],1);
    }
    #[test]
    fn hud_example_values(){
        let h=parse_hud("Teste",&[
          "Shiny Gardevoir Tempo estimado de sessão para capturar o Shiny Gardevoir 161 / 9.100brokes · 134 bolas".into(),
          "Shiny Mudkip 6 / 400 brokes · 3 bolas".into(),
          "10:05:00 Contratos conferidos 10:04:30 Hiper Poção 700 · Super Revive 850 · Ultra Ball 1.600 10:04:29 Shiny: Ultra Ball".into(),
          "Moedas. É o dinheiro comum usado no Mercado Local, em serviços e negociações. Saldo atual: $600.000".into()
        ]);
        assert_eq!(h["stock"]["hyper"],700);
        assert_eq!(h["stock"]["ultra"],1600);
        assert_eq!(h["stock"]["reviveName"],"Super Revive");
        assert_eq!(h["trackers"][0]["balls"],134);
        assert_eq!(h["trackers"][0]["limit"],9100);
        assert_eq!(h["trackers"][1]["points"],6);
        assert_eq!(h["gold"],600000);
    }
    #[test]
    #[ignore]
    fn inspect_hud(){
        let h=read_hud().unwrap();
        eprintln!("Leitura de saldo {:?}, mochila {:?}, rastreadores {:?}",h["gold"],h["stock"],h["trackers"]);
    }
    #[test]
    fn reject_partial() {
        assert!(parse_stats("PRÓXIMO NÍVEL 00:12:20 ⚔ 2").is_err());
        assert!(parse_stats("SESSÃO 00:60:05 ◓ 2").is_err());
        assert!(parse_stats("SESSÃO 01:02:03 sem abates").is_err());
    }
}
