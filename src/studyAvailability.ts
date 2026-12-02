import policy from './study-availability.json'

const hiddenCodes=new Set(policy.hiddenCodes)
export const unavailableStudy=(code:string,formCode?:string)=>[code,formCode].some(value=>hiddenCodes.has((value||'').toLowerCase()))

interface StudyType {id:number;code:string;formCode?:string}
interface TemplateNode {id:number;templateId:number;parentId:number;key:string}

// Filter only the presented catalog. Archive readers and database rows stay intact.
export function availableTemplates<T extends TemplateNode>(entries:T[],types:StudyType[]):T[]{
 const hiddenTypes=new Set(types.filter(type=>unavailableStudy(type.code,type.formCode)).map(type=>type.id))
 const removed=new Set(entries.filter(entry=>hiddenTypes.has(entry.templateId)||
  /^(BASE\.DECISION|CONFIG\.ADDITION|CONFIG\.USERS_PARAMS)\./i.test(entry.key)&&hiddenCodes.has(entry.key.split('.')[2]?.toLowerCase()))
  .map(entry=>entry.id))
 let previous=-1
 while(previous!==removed.size){previous=removed.size;for(const entry of entries)if(removed.has(entry.parentId))removed.add(entry.id)}
 return entries.filter(entry=>!removed.has(entry.id))
}
