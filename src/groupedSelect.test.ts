import {describe,it,expect} from 'vitest'
import catalog from './catalog.json'
import {reviseForm} from './formRevisions'
import {selectGroupValue,selectedParts} from './groupedSelect'
import {formFields} from './formSnapshots'
import {renderLegacy} from './legacy'
import type {FormSnapshot} from './types'

const original:FormSnapshot={code:'brooho',version:'1',configurationRevision:0,definitions:catalog.brooho_1}
const snapshot=reviseForm(original)

const gyn=reviseForm({code:'ginekol',version:'11',configurationRevision:0,definitions:catalog.ginekol_11})
it('prints endometrium pairs and retains the clarification and single values',()=>{
 const field=gyn.definitions.find(f=>f.key==='endom_kontur')!
 for(const clear of ['760','761'])for(const deformation of ['762','763']){
  const pair=selectGroupValue(field,clear,1,deformation)
  expect(selectGroupValue(field,pair,0,'')).toBe(deformation)
  expect(selectGroupValue(field,pair,1,'')).toBe(clear)
  for(const value of [pair,clear,deformation]){
   const fields=formFields({endom_kontur:{value,type:'select'},endom_kontur_text:{value:'Уточнение',type:'string'}},gyn)
   const {html}=renderLegacy('ginekol','11',fields,gyn)
   expect(html.split(fields.endom_kontur.label!)).toHaveLength(2)
   expect(html).toContain('Уточнение')
   expect(html).not.toContain('Не указано')
  }
 }
})

describe.each(['r_eho_paren','l_eho_paren'])('Independent echogenicity and parenchyma thickness: %s',key=>{
 const field=snapshot.definitions.find(field=>field.key===key)!
 it('retains and prints all six pairs and allows either parameter to be cleared independently',()=>{
  for(const echo of ['716','717','718'])for(const thickness of ['preset_brooho_parenchyma_thin','preset_brooho_parenchyma_thick']){
   const value=selectGroupValue(field,echo,1,thickness)
   expect(selectedParts(field,value)).toEqual([echo,thickness])
   const fields=formFields({[key]:{value,type:'select'}},JSON.parse(JSON.stringify(snapshot)))
   const printed=renderLegacy('brooho','1',fields)
   expect(printed.unknownValues).toEqual([]);expect(printed.html).toContain(fields[key].label)
   expect(selectGroupValue(field,value,0,'')).toBe(thickness)
   expect(selectGroupValue(field,value,1,'')).toBe(echo)
   const onlyThickness=formFields({[key]:{value:thickness,type:'select'}},snapshot)
   expect(renderLegacy('brooho','1',onlyThickness).unknownValues).toEqual([])
   expect(selectedParts(field,selectGroupValue(field,value,0,'717'))).toEqual(['717',thickness])
   expect(selectGroupValue(field,selectGroupValue(field,'',1,thickness),0,echo)).toBe(value)
  }
 })
})

describe.each(['kontur','kontur_pod','sel_kon','r_kontur_poch','l_kontur_poch'])('Independent contour choices: %s',key=>{
 const field=snapshot.definitions.find(field=>field.key===key)!
 it('saves and prints all four pairs, with one choice per group and no unknown codes',()=>{
  for(const even of ['120','121'])for(const clear of ['preset_brooho_clear','preset_brooho_unclear']){
   let value=selectGroupValue(field,'',0,even)
   value=selectGroupValue(field,value,1,clear)
   expect(selectedParts(field,value)).toEqual([even,clear])
   const fields=formFields({[key]:{value,type:'select'}},JSON.parse(JSON.stringify(snapshot)))
   const expected=[even,clear].map(value=>field.options!.find(option=>option.value===value)!.label).join(', ')
   expect(fields[key].label).toBe(expected)
   const printed=renderLegacy('brooho','1',fields)
   expect(printed.unknownValues).toEqual([]);expect(printed.html).toContain(expected)
   expect(selectGroupValue(field,value,0,'')).toBe(clear)
   expect(selectGroupValue(field,value,1,'')).toBe(even)
   expect(selectGroupValue(field,clear,1,'')).toBe('')
   const reversed=selectGroupValue(field,selectGroupValue(field,'',1,clear),0,even)
   expect(reversed).toBe(value)
  }
 })
 it('replaces only the changed group and keeps previous single or custom values intact until edited',()=>{
  const pair=selectGroupValue(field,'120',1,'preset_brooho_clear')
  expect(selectedParts(field,selectGroupValue(field,pair,0,'121'))).toEqual(['121','preset_brooho_clear'])
  expect(selectedParts(field,selectGroupValue(field,pair,1,'preset_brooho_unclear'))).toEqual(['120','preset_brooho_unclear'])
  for(const value of ['120','121','preset_brooho_clear','preset_brooho_unclear'])expect(selectedParts(field,value)).toEqual([value])
  for(const value of ['122','123','custom_local'])expect(selectedParts(field,value)).toEqual([])
  const before=JSON.stringify(original)
  expect(formFields({kontur:{value:'123',type:'select'}},original).kontur.label).toBe('нечеткие, ровные')
  expect(JSON.stringify(original)).toBe(before)
  expect(original.definitions.find(field=>field.key==='kontur_pod')?.selectGroups).toBeUndefined()
 })
})

it('prints revised measurements only with values and respects absent cervix',()=>{
 const print=(data:Record<string,string>)=>renderLegacy('ginekol','11',formFields(Object.fromEntries(
   Object.entries(data).map(([key,value])=>[key,{value,type:'string'}])),gyn),gyn).html
 expect(print({})).not.toContain('Менопауза')
 expect(print({payza_months:'0'})).toContain('Менопауза 0 месяцев.')
 expect(print({payza:'4'})).toContain('Менопауза 4 года.')
 expect(print({sheika_tol:'19'})).toContain('Толщина 19 мм.')
 expect(print({sheika_m:'769',sheika_tol:'19'})).not.toContain('Толщина 19')
 expect(print({sheika_dl:'31',sheika_sh:'27'})).not.toContain('Толщина  мм')
 expect(print({polost_m:'766',polost_m_raz:'7 мм'})).toContain('расширена до 7 мм.')
 expect(print({polost_m:'765',polost_m_raz:'7'})).not.toContain('7 мм')
})

it('prints each kidney measurement on its own side after reopening',()=>{
 for(const r of ['670','673','674','675','1053','1054','676'])for(const l of ['670','673','674','675','1053','1054','676']){
  const fields=formFields({r_pochka:{type:'select',value:r},l_pochka:{type:'select',value:l},
   r_razm_poch_1:{type:'string',value:'101.5'},l_razm_poch_1:{type:'string',value:'102.5'}},snapshot)
  const [right,left]=renderLegacy('brooho','1',JSON.parse(JSON.stringify(fields)),snapshot).html.split('Левая почка')
  expect(right.includes('101.5')).toBe(r!=='676')
  expect(left.includes('102.5')).toBe(l!=='676')
  expect(right).not.toContain('102.5')
  expect(left).not.toContain('101.5')
 }
})
