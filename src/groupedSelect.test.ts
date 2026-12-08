import {describe,it,expect} from 'vitest'
import catalog from './catalog.json'
import {reviseForm} from './formRevisions'
import {selectGroupValue,selectedParts} from './groupedSelect'
import {formFields} from './formSnapshots'
import {renderLegacy} from './legacy'
import type {FormSnapshot} from './types'

const original:FormSnapshot={code:'brooho',version:'1',configurationRevision:0,definitions:catalog.brooho_1}
const snapshot=reviseForm(original)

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

describe.each(['kontur','sel_kon','r_kontur_poch','l_kontur_poch'])('Independent contour choices: %s',key=>{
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
  expect(snapshot.definitions.find(field=>field.key==='kontur_pod')?.selectGroups).toBeUndefined()
 })
})
