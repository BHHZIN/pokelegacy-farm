import {expect,it} from 'vitest'
import {shinyWindow} from './shinyWindow'
it('separa bônus e ignora EXP e rótulos repetidos',()=>{
 expect(shinyWindow()).toBeNull()
 expect(shinyWindow('2,00x EXP GLOBAL · Shiny 2,00x')).toBe(200)
 expect(shinyWindow('2,00x Shiny GLOBAL · Shiny 2,00x · Shiny evento 2x · Shiny evento 2x')).toBe(50)
})
