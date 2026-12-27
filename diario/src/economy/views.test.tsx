import { expect, it } from 'vitest'
import {renderToStaticMarkup} from 'react-dom/server'
import {newSession, type Profile, type ViewProps} from '../model'
import {createEconomy} from './types'
import WealthView from './WealthView'
import StockView from './StockView'

function props(seed:boolean,incoming?:string):ViewProps {
 const profile:Profile={id:'p',name:'Teste',level:145,economy:createEconomy(seed),route:'Santuário Feérico',
   missions:[],sessions:[],species:'Gardevoir',shiny:[],
   strategy:{baseRoute:'',candidate:'',goals:[],goal:'',weights:[],reason:'',until:''}}
 if(seed)profile.sessions=[newSession(profile,{minutes:5,ultra:35,hyper:60,revive:10,legacy:1})]
 return {profile,incoming,update(){},notify(){},clearIncoming(){},saveSessions(){},forward(){}}
}
it('mostra a carteira inicial separada da estimativa de patrimônio',()=>{
 const html=renderToStaticMarkup(<WealthView {...props(true)}/>)
 expect(html).toContain('2.200.000')
 expect(html).toContain('1.805.000')
 expect(html).toContain('Gengar')
 expect(html).toContain('Sem cotação')
})
it('mostra a amostra de consumo e não fabrica autonomia em um perfil vazio',()=>{
 const example=props(true)
 const seed=renderToStaticMarkup(<StockView {...example}/>)
 expect(seed).toContain('Sem leitura')
 expect(seed).not.toContain('3h 51min')
 example.profile.bag={at:Date.now(),clock:'12:00:00',reviveName:'Revive',ultra:1800,hyper:2775,revive:1100}
 const html=renderToStaticMarkup(<StockView {...example}/>)
 expect(html).toContain('3h 51min')
 const empty=renderToStaticMarkup(<StockView {...props(false)}/>)
 expect(empty).toContain('Sem leitura')
 expect(empty).not.toContain('1.800')
})
it('abre a conferência para imagens, sem exibir ou armazenar o texto integral',()=>{
 const raw='nome de jogador: fora dos dados\nUltra Ball ×123'
 const html=renderToStaticMarkup(<StockView {...props(true,raw)}/>)
 expect(html).toContain('value="123"')
 expect(html).toContain('Confirmar contagem')
 expect(html).not.toContain('fora dos dados')
 const price=renderToStaticMarkup(<WealthView {...props(false,'Preço por unidade $30.859\nVolume 95')}/>)
 expect(price).toContain('value="30859"')
 expect(price).toContain('Salvar cotação')
})
