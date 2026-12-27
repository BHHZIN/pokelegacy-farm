import {creditTime} from './liveEngine'
import {useState,useRef,useCallback,useEffect,Component, type ReactNode} from 'react'
import {createRoot} from 'react-dom/client'
import {CalendarDays,Download,Route,Sparkles,ClipboardCheck,Coins,PackageOpen,UsersRound,Plus,ChevronDown,X,Database,Check,TriangleAlert,Radio} from 'lucide-react'
import {LiveView,LiveBadge,useLive,launch,changeCollection} from './Live'
import {collecting} from './policy'
import {BookOpen} from 'lucide-react'
import Guide from './Guide'
import {desktop,initial,load,save,validate,type Diary} from './data'
import type {Profile,Session,ViewProps} from './model'
import {Home,type Page} from './Home'
import Profiles from './Profiles'
import Routes from './Routes'
import ImportView from './import/ImportView'
import ShinyView from './Shiny'
import WealthView from './economy/WealthView'
import StockView from './economy/StockView'
import MissionsView from './missions/MissionsView'
import '@fontsource-variable/inter'
import '@fontsource-variable/manrope'
import './style.css'

const links=[
 ['today','Hoje','Visão geral',CalendarDays],['live','Ao vivo','Piloto de seis horas',Radio],['import','Importar','Importar e revisar',Download],
 ['routes','Rotas','Comparar rotas',Route],['shiny','Shinies','Diário shiny',Sparkles],
 ['missions','Missões','Missões de hoje',ClipboardCheck],['wealth','Patrimônio','Patrimônio',Coins],
 ['stock','Equipe e estoque','Equipe e estoque',PackageOpen],['profiles','Perfis e dados','Perfis e dados',UsersRound],
 ['help','Como usar','Como usar o diário',BookOpen]
] as const
class Boundary extends Component<{children:ReactNode},{error:string}>{
 state={error:''}
 static getDerivedStateFromError(e:Error){return {error:e.message}}
 render(){return this.state.error?<section className="card stack"><h2>Não foi possível mostrar a tela</h2><p>{this.state.error}</p><button onClick={()=>location.reload()}>Reabrir diário</button></section>:this.props.children}
}
function App(){
 const [screen,show]=useState<Page>('today'), [incoming,send]=useState<string>(), [toast,message]=useState(''),[data,setData]=useState<Diary>(),[error,setError]=useState(''),[saving,persist]=useState(false),[menu,showMenu]=useState(false)
 const [custom,setCustom]=useState(false)
 const rev=useRef(0),savingNow=useRef(false),store=useRef<Diary|undefined>(undefined), timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined)
 const notify=useCallback((s:string)=>{clearTimeout(timer.current);message(s);timer.current=setTimeout(()=>message(''),5200)},[])
 const clearIncoming=useCallback(()=>send(undefined),[])
 const [market,setMarket]=useState(false)
 const go=useCallback((page:Page,incoming?:string)=>{setMarket(false);setCustom(false);showMenu(false);show(page);send(incoming);window.scrollTo(0,0)},[])
 const customize=()=>{go('routes');setCustom(true)}
 useEffect(()=>{
  const start=async()=>{
   const s=await load()
   if(s.diagnostic){
    const {checkNative}=await import('./checkNative')
    await checkNative()
    return
   }
   let previous=s.data??initial()
   const active=previous.profiles.find(x=>x.id===previous.active)!
   if(active.pilot){
    const pilot=creditTime(active.pilot)
    if(pilot!==active.pilot){
     const extra=pilot.sessions.slice(active.pilot.index).filter(x=>x.minutes>0&&!active.sessions.some(t=>t.id===x.id))
     previous={...previous,profiles:previous.profiles.map(x=>x===active?{...x,pilot,sessions:[...extra,...x.sessions]}:x)}
    }
   }
   const doc=s.free?{...previous,profiles:previous.profiles.map(x=>x.id===previous.active?changeCollection(x,'free'):x)}:s.pilot?launch(previous):previous
   if(s.pilot)show('live')
   rev.current=s.data===doc?s.revision:await save(doc,s.revision)
   store.current=doc;setData(doc)
  }
  start().catch(e=>setError(String(e)))
 },[])
 const replace=useCallback((doc:Diary,success?:()=>void)=>{
  if(savingNow.current){notify('Aguarde a gravação e tente de novo.');return}
  try{validate(doc)}catch(e){setError(String(e));return}
  savingNow.current=true;persist(true)
  save(doc,rev.current).then(next=>{
   rev.current=next
   const changed=store.current?.active!==doc.active
   if(changed){clearIncoming();showMenu(false)}
   const oldPilot=store.current?.profiles.find(x=>x.id===doc.active)?.pilot
   const currentPilot=doc.profiles.find(x=>x.id===doc.active)?.pilot
   if(oldPilot && currentPilot && currentPilot.index>oldPilot.index)notify(currentPilot.status)
   store.current=doc;setData(doc);setError('');success?.()
  }).catch(e=>setError('Alterações não salvas. '+String(e))).finally(()=>{savingNow.current=false;persist(false)})
 },[clearIncoming,notify])
 const liveProps=useLive(store,savingNow,replace,data?.profiles.find(x=>x.id===data.active))
 if(!data)return <div className="launch"><img src="/brand.svg" width={58}/><h2>{error?'Erro ao abrir os dados':'Abrindo o diário…'}</h2>{error&&<><p>{error}</p><button onClick={()=>location.reload()}>Tentar de novo</button></>}</div>
 const p=data.profiles.find(x=>x.id===data.active)!
 const update=(patch:Partial<Profile>,success?:()=>void)=>{
  const current=store.current!
  if(patch.name&&patch.name!==p.name){
   if(collecting(p)){notify('Pause a coleta antes de trocar o nome.');return}
   patch={...patch,goldTests:undefined,npcWallet:undefined,hud:undefined,bag:undefined,bagPrevious:undefined,pilot:undefined,continuous:undefined,stoppedAt:undefined}
  }
  if(patch.strategy&&patch.strategy.mode!==p.strategy.mode)patch={...patch,goldTests:undefined}
  if(p.id!==current.active){notify('O perfil mudou. Revise os dados novamente.');return}
  replace({...current,profiles:current.profiles.map(x=>x.id===p.id?{...x,...patch}:x)},success)
 }
 function saveSessions(sessions:Session[]){
  const keys=new Set(p.sessions.map(s=>s.sourceKey).filter(Boolean))
  const items=sessions.filter(s=>{if(!s.sourceKey)return true;if(keys.has(s.sourceKey))return false;keys.add(s.sourceKey);return true})
  if(!items.length){notify('Nenhum registro novo.');return}
  update({sessions:[...items,...p.sessions]},()=>{notify(items.length===1?'Sessão registrada.':items.length+' sessões registradas.');go('routes')})
 }
 const props:ViewProps={profile:p,update,notify,saveSessions,incoming,forward:go,clearIncoming}
 const page=links.find(l=>l[0]===screen)!
 const views:Record<Page,ReactNode>={
  help:<Guide p={p} go={go}/>,
  live:<LiveView profile={p} update={update} {...liveProps} routes={()=>go('routes')} customize={customize}/>,
  today:<Home openMarket={()=>{go('wealth');setMarket(true)}} p={p} update={update} go={go} customize={customize}/>,import:<ImportView {...props}/>,routes:<Routes {...props} startEditing={custom}/>,shiny:<ShinyView {...props}/>,wealth:<WealthView startMarket={market} {...props}/>,missions:<MissionsView {...props}/>,stock:<StockView {...props}/>,profiles:<Profiles {...props} data={data} replace={d=>replace(d)}/>
 }
 return <>
 <aside className="side">
  <div className="branding"><img src="/marca.svg" alt=""/><strong>Diário de Caça</strong><span>POKELEGACY</span></div>
  <nav>{links.map(([id,name,,Icon])=><button key={id} aria-current={screen===id?'page':undefined} onClick={()=>go(id)} title={name}><Icon/><span>{name}</span></button>)}</nav>
  <div className="userWrap"><LiveBadge p={p} open={()=>go('live')}/><small className="dbStatus">{saving?<Database/>:<Check/>}{saving?'Gravando…':desktop?'SQLite local':'Prévia local'}</small>
  {menu&&<div className="profileMenu">{data.profiles.map(x=><button key={x.id} onClick={()=>{showMenu(false);if(x.id!==p.id){go('today');replace({...data,active:x.id})}}}>{x.name}{x.id===p.id&&<Check/>}</button>)}<button onClick={()=>go('profiles')}>Gerenciar perfis</button></div>}
  <button className="user" aria-label="Alternar perfil" aria-expanded={menu} onClick={()=>showMenu(!menu)}><i/><span><b>{p.name}</b><small>Nível {p.level}</small></span><ChevronDown/></button>
  </div>
 </aside>
 <main className="workspace">
 <header className="pageHead"><div><h1>{page[2]}</h1><p>Histórico local <span>·</span> {data.profiles[0].id===p.id?'Conta principal':p.name}</p></div>
 {screen!=='import'&&<button className="primary" onClick={()=>go('import')}><Plus/>Importar sessão</button>}</header>
 {error&&<div role="alert"><TriangleAlert/>{error}<button onClick={()=>setError('')}>Fechar</button></div>}
 <Boundary key={p.id+screen}>{views[screen]}</Boundary>
 </main>
 {toast&&<div className="toast" role="status">{toast}<button aria-label="Dispensar" onClick={()=>message('')}><X/></button></div>}
 </>
}
createRoot(document.getElementById('root')!).render(<Boundary><App/></Boundary>)
