import models from './editor-conditions.json'
import type {FieldDefinition,FieldValue} from './types'
interface Rule {field:string;defaultValue?:string;id?:string;equals?:string;outcomes?:Record<string,Record<string,boolean>>}
interface EditorModel {initial:Record<string,boolean>;fields:Record<string,string[][]>;rules:Rule[]}
export function editorFields(code:string,version:string,definitions:FieldDefinition[],fields:Record<string,FieldValue>,fallback:string[]):FieldDefinition[]{
 const model=(models as unknown as Record<string,EditorModel>)[code.toLowerCase()+'_'+version]
 if(!model)return definitions.filter(d=>fallback.includes(d.key))
 // The original JSP nests the left kidney under the right kidney's display9.
 // Only revised snapshots with position aliases opt out of this parent.
 const independentKidneys=code.toLowerCase()==='brooho'&&version==='1'&&definitions.some(d=>d.key==='l_pochka'&&d.conditionAliases)
 const byKey=new Map(definitions.map(d=>[d.key,d]))
 const visibility={...model.initial}
 for(const rule of model.rules){const field=fields[rule.field];const raw=(field?.baseValue==='__text'?field.value:field?.baseValue??field?.value)||rule.defaultValue||'';const value=byKey.get(rule.field)?.conditionAliases?.[raw]??raw;if(rule.id)visibility[rule.id]=value===rule.equals||Boolean(field?.value&&byKey.get(rule.field)?.conditionExtensions?.some(extension=>extension.equals===rule.equals&&extension.values.includes(value)));else Object.assign(visibility,rule.outcomes?.[value]??rule.outcomes?.__other)}
 return definitions.filter(d=>{const locations=model.fields[d.after??d.key];return locations?locations.some(parents=>parents.every(id=>visibility[id]!==false||(independentKidneys&&id==='display9'&&d.key.startsWith('l_')))):fallback.includes(d.key)})
}
