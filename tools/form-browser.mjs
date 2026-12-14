import {createServer} from 'vite'
import {chromium} from '@playwright/test'
export async function formBrowser(port){
const server=await createServer({plugins:[{name:'abdominal-test-transport',enforce:'pre',transform(code,id){
 if(id.endsWith('/src/components/OrganizationHeader.vue'))return code.replace("import organization from '../organization.json'","const organization={name:'Тестовая клиника',license:'Тестовый бланк',address:'Пример',phone:'000',website:'',email:''}")
 if(id.endsWith('/src/api.ts'))return code.replace('export const desktop = isTauri()','export const desktop = true').replace('if (desktop)','if (false)')
 if(id.endsWith('/src/views/StudyEditor.vue'))return code.replace('if(desktop)unlistenClose=','if(false)unlistenClose=')
 if(id.endsWith('/src/components/AppUpdate.vue'))return code.replace("import { getVersion } from '@tauri-apps/api/app'","const getVersion=async()=>'1.1.0'").replace("import { listen, type UnlistenFn } from '@tauri-apps/api/event'","type UnlistenFn=()=>void;const listen=async()=>()=>{}")
}}],server:{host:'127.0.0.1',port}})
await server.listen()
const browser=await chromium.launch({channel:'msedge',headless:true})
return {browser,server}
}
