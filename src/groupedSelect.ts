import type {FieldDefinition} from './types'

export function selectedParts(field:FieldDefinition,value:string):string[] {
 const option=field.options?.find(option=>option.value===value)
 return option?.parts||field.selectGroups?.some(group=>group.values.includes(value))&&[value]||[]
}

// Store a defined option in the existing field; its snapshot owns the printed
// label, just as for ordinary selects. No new database columns or free codes.
export function selectGroupValue(field:FieldDefinition,value:string,index:number,next:string):string {
 const selected=selectedParts(field,value)
 const parts=(field.selectGroups||[]).flatMap((group,i)=>{
  const choice=i===index?next:selected.find(part=>group.values.includes(part))
  return choice&&group.values.includes(choice)?[choice]:[]
 })
 if(!parts.length)return ''
 if(parts.length===1)return parts[0]!
 const option=field.options?.find(option=>option.parts?.length===parts.length&&option.parts.every(part=>parts.includes(part)))
 return option?.value??value
}
