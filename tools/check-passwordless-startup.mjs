import {createServer} from 'vite'
import {chromium,expect} from '@playwright/test'
import fs from 'node:fs/promises'

await fs.mkdir('.tools/passwordless',{recursive:true})
const server=await createServer({plugins:[{name:'local-access-test-transport',enforce:'pre',transform(code,id){
 if(id.endsWith('/src/api.ts'))return code.replace('export const desktop = isTauri()','export const desktop = true').replace('if (desktop)','if (false)')
 if(id.endsWith('/src/components/AppUpdate.vue'))return code.replace("import { getVersion } from '@tauri-apps/api/app'","const getVersion=async()=>'1.1.5'").replace("import { listen, type UnlistenFn } from '@tauri-apps/api/event'","type UnlistenFn=()=>void;const listen=async()=>()=>{}")
}}],server:{host:'127.0.0.1',port:24684,strictPort:true}})
await server.listen()
const browser=await chromium.launch({channel:'msedge',headless:true})
const page=await browser.newPage({viewport:{width:1440,height:1000}})
const errors=[],calls=[]
const doctors=[{id:1,name:'Тестовый врач',hidden:0,revision:1}]
let failStartup=false,restored=false,restoreArgs
page.on('pageerror',error=>errors.push(error.message))
await page.clock.install()
await page.route('**/__archive/*',async route=>{
 const name=route.request().url().split('/').at(-1),args=route.request().postDataJSON();calls.push(name)
 if(name==='auth_status'&&failStartup)return route.fulfill({status:500,json:{error:'Тест: база временно недоступна'}})
 if(name==='save_doctor'){
  if(args.id){const doctor=doctors.find(doctor=>doctor.id===args.id);Object.assign(doctor,{name:args.name,hidden:Number(args.hidden),revision:doctor.revision+1});return route.fulfill({json:doctor.id})}
  const doctor={id:doctors.length+1,name:args.name,hidden:Number(args.hidden),revision:1};doctors.push(doctor);return route.fulfill({json:doctor.id})
 }
 if(name==='restore_backup'){restoreArgs=args;restored=true;return route.fulfill({json:{safetyCopy:'test-before-restore.db'}})}
 const data={
  auth_status:{setupRequired:false,user:{id:restored?2:1,username:'local_operator',name:'Локальный пользователь',role:'admin',doctorId:null}},
  database_info:{path:'Тестовая база',patients:1,studies:0,templates:[],doctors:doctors.filter(doctor=>!doctor.hidden),migration:'{"integrity_check":"ok"}'},
  list_patients:{total:1,items:[{id:1,name:'Тестовый пациент',gender:'F',birthdate:'2000-01-01',studyCount:0,lastStudy:null,revision:1}]},
  list_doctors:doctors,list_backups:[{name:'test.db',bytes:4096,modified:'2026-12-08'}],
  check_update:{current:'1.1.5',version:null}
 }[name]
 if(data===undefined)throw Error('Unexpected command: '+name)
 await route.fulfill({json:data})
})
try{
 await page.goto('http://127.0.0.1:24684')
 await expect(page.getByRole('heading',{name:'Пациенты',exact:true})).toBeVisible()
 await expect(page.getByRole('button',{name:'Новый пациент',exact:true})).toBeEnabled()
 await expect(page.locator('input[type="password"]')).toHaveCount(0)
 await expect(page.getByRole('button',{name:'Выйти',exact:true})).toHaveCount(0)
 await expect(page.locator('a[href="#/account"]')).toHaveCount(0)
 await page.getByRole('button',{name:'Новый пациент',exact:true}).click()
 const draft=page.getByRole('dialog',{name:'Новый пациент',exact:true})
 await draft.getByPlaceholder('Введите ФИО полностью').fill('Несохранённая тестовая карточка')
 await page.clock.fastForward(31*60*1000)
 await expect(draft.getByPlaceholder('Введите ФИО полностью')).toHaveValue('Несохранённая тестовая карточка')
 await expect(draft.getByRole('button',{name:'Сохранить карточку',exact:true})).toBeEnabled()
 await draft.getByRole('button',{name:'Отмена',exact:true}).click();await expect(draft).toHaveCount(0)
 await expect(page.getByRole('heading',{name:'Пациенты',exact:true})).toBeVisible()
 await expect(page.getByRole('button',{name:'Новый пациент',exact:true})).toBeEnabled()
 await page.screenshot({path:'.tools/passwordless/patients-1440.png'})
 await page.getByRole('link',{name:'Врачи',exact:true}).click()
 await expect(page.getByRole('heading',{name:'Врачи',exact:true})).toBeVisible()
 await expect(page.getByText('Тестовый врач',{exact:true})).toBeVisible()
 await page.getByRole('button',{name:'Добавить врача',exact:true}).click()
 await page.getByLabel('Фамилия и инициалы',{exact:true}).fill('Новый тестовый врач')
 await page.getByRole('button',{name:'Добавить',exact:true}).click()
 await expect(page.getByRole('dialog')).toHaveCount(0)
 await expect(page.getByText('Новый тестовый врач',{exact:true})).toBeVisible()
 await page.getByRole('button',{name:'Изменить врача: Новый тестовый врач',exact:true}).click()
 await page.getByLabel('Фамилия и инициалы',{exact:true}).fill('Изменённый тестовый врач')
 await page.getByRole('button',{name:'Сохранить',exact:true}).click()
 await expect(page.getByText('Изменённый тестовый врач',{exact:true})).toBeVisible()
 await expect(page.getByRole('dialog')).toHaveCount(0)
 await page.setViewportSize({width:960,height:1000});await page.screenshot({path:'.tools/passwordless/doctors-960.png'})
 await page.goto('http://127.0.0.1:24684/#/users');await expect(page).toHaveURL(/#\/doctors$/)
 await page.goto('http://127.0.0.1:24684/#/account');await expect(page.getByRole('heading',{name:'Пациенты',exact:true})).toBeVisible()
 await page.getByRole('link',{name:'Настройки',exact:true}).click()
 await page.getByRole('button',{name:'Восстановить',exact:true}).click()
 let dialog=page.getByRole('dialog',{name:'Восстановить базу?',exact:true})
 await expect(dialog.locator('input[type="password"]')).toHaveCount(0)
 await expect(dialog.getByRole('button',{name:'Восстановить базу',exact:true})).toBeDisabled()
 await dialog.getByRole('button',{name:'Отмена',exact:true}).click();expect(restoreArgs).toBeUndefined()
 await page.getByRole('button',{name:'Восстановить',exact:true}).click()
 dialog=page.getByRole('dialog',{name:'Восстановить базу?',exact:true})
 await dialog.getByLabel('Введите ВОССТАНОВИТЬ для подтверждения').fill('ВОССТАНОВИТЬ')
 const initialStarts=calls.filter(name=>name==='auth_status').length
 await dialog.getByRole('button',{name:'Восстановить базу',exact:true}).click()
 await expect(page.getByRole('heading',{name:'Настройки',exact:true})).toBeVisible()
 await expect.poll(()=>calls.filter(name=>name==='auth_status').length).toBeGreaterThan(initialStarts)
 expect(restoreArgs).toEqual({name:'test.db'})
 failStartup=true;await page.reload()
 await expect(page.getByText('Не удалось открыть программу',{exact:true})).toBeVisible()
 await expect(page.locator('input[type="password"]')).toHaveCount(0)
 await page.screenshot({path:'.tools/passwordless/startup-error-960.png'})
 failStartup=false;await page.getByRole('button',{name:'Повторить',exact:true}).click()
 await expect(page.getByRole('heading',{name:'Настройки',exact:true})).toBeVisible()
 expect(calls.some(name=>['auth_login','auth_logout','setup_admin','list_users','save_user','change_password'].includes(name))).toBe(false)
 expect(errors).toEqual([])
 await fs.writeFile('docs/passwordless-startup-check.json',JSON.stringify({directStartup:true,writeAccess:true,noLoginOrLogout:true,noIdleLockAfter31Minutes:true,unsavedFormRetained:true,doctorManagement:true,legacyLinksRedirect:true,restoreWithoutPassword:true,restoreConfirmationRequired:true,automaticReopenAfterRestore:true,startupErrorRecovery:true,pageErrors:errors},null,2)+'\n')
 console.log('Passed: direct startup, 31-minute idle, doctor management, restore confirmation without password, reopen and startup retry.')
}finally{await browser.close();await server.close()}
