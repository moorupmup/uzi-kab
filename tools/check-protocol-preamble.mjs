import {createServer} from 'vite'
import {build} from 'esbuild'
import {chromium,expect} from '@playwright/test'
import fs from 'node:fs/promises'

await fs.mkdir('.tools/protocol-preamble',{recursive:true})
await build({stdin:{contents:"export {reviseForm} from './src/formRevisions';export {default as catalog} from './src/catalog.json';export {default as versions} from './src/legacy-versions.json';",resolveDir:process.cwd()},bundle:true,platform:'node',format:'esm',outfile:'.tools/protocol-preamble/forms.mjs'})
const {catalog,versions,reviseForm}=await import('../.tools/protocol-preamble/forms.mjs')
const types=[['brooho','УЗИ брюшной полости и забрюшинного пространства'],['ginekol','УЗИ гинекологическое'],['universal','УЗИ исследование'],['moloch','УЗИ молочных желез'],['pochki','УЗИ почек'],['shit','УЗИ щитовидной железы'],['eho_kg','Эхокардиография']]
const studies=types.map(([code,title],index)=>({id:index+1,patient_id:1,date:'2026-12-08',template_id:index+1,doctor_id:1,title,conclusion:'Тестовое заключение. Все сведения вымышлены.',addition:'Тестовые рекомендации.',fields:{description:{value:'Тестовое описание.',type:'text'}},legacy_version:versions[code]||'1',origin:'native',status:'final',revision:1,doctor:'Тестовый врач',patientName:'Тестовый пациент',patientBirthdate:'2000-01-01',templateCode:code,formSnapshot:reviseForm({code,version:versions[code]||'1',configurationRevision:0,definitions:catalog[code+'_'+(versions[code]||'1')]||[]})}))
const consent='Добровольное информированное согласие на исследование получено.'
const equipment='Исследование проводилось на аппарате экспертного класса MINDRAY DC-70.'
const server=await createServer({plugins:[{name:'preamble-test-transport',enforce:'pre',transform(code,id){
 if(id.endsWith('/src/api.ts'))return code.replace('export const desktop = isTauri()','export const desktop = true').replace('if (desktop)','if (false)')
 if(id.endsWith('/src/views/StudyEditor.vue'))return code.replace('if(desktop)unlistenClose=','if(false)unlistenClose=')
 if(id.endsWith('/src/components/AppUpdate.vue'))return code.replace("import { getVersion } from '@tauri-apps/api/app'","const getVersion=async()=>'1.1.5'").replace("import { listen, type UnlistenFn } from '@tauri-apps/api/event'","type UnlistenFn=()=>void;const listen=async()=>()=>{}")
}}],server:{host:'127.0.0.1',port:24683,strictPort:true}})
await server.listen()
const browser=await chromium.launch({channel:'msedge',headless:true})
const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[]
let role='viewer',saves=0,validated
page.on('pageerror',error=>errors.push(error.message))
await page.addInitScript(()=>{window.printCalls=0;window.print=()=>{window.printCalls++}})
await page.route('**/__archive/*',async route=>{
 const name=route.request().url().split('/').at(-1),args=route.request().postDataJSON()
 if(name==='save_study'){saves++;throw Error('Print verification must not save studies')}
 if(name==='validate_bundle_print'){validated=args;return route.fulfill({json:null})}
 const data={auth_status:{setupRequired:false,user:{id:1,name:'Тестовый пользователь',role,doctorId:1}},database_info:{patients:1,studies:7,templates:studies.map(s=>({id:s.template_id,name:s.title,code:s.templateCode,version:s.legacy_version,formSnapshot:s.formSnapshot})),doctors:[{id:1,name:'Тестовый врач'}]},patient_detail:{patient:{id:1,name:'Тестовый пациент',gender:'F',birthdate:'2000-01-01'},studies:[]},list_attachments:[],study_detail:studies.find(s=>s.id===args.id)||{...studies[0],id:99,title:'Архивная форма',templateCode:'unknown',legacy_version:'99',formSnapshot:undefined},bundle_detail:{bundle:{id:88,name:'Тестовый комплект',patient_id:1,patientName:'Тестовый пациент',deleted:false,revision:1,origin:'native',actor_id:1},studies,issues:[],canPrint:true}}[name]
 if(data===undefined)throw Error('Unexpected command: '+name)
 await route.fulfill({json:data})
})
async function checkPreamble(document){
 await expect(document.locator('.organization-header')).toHaveCount(1)
 await expect(document.locator('.organization-header')).toContainText('ООО «УЗИ Диагностика+»')
 for(const text of ['ЛО-55-01-000943','14.11.2012','Калачинск','Семашко, 2а','8-950-789-11-25','soldatowa-uzi@yandex.ru'])await expect(document.locator('.organization-header')).toContainText(text)
 await expect(document.locator('.protocol-preamble')).toHaveCount(1)
 await expect(document.locator('.protocol-preamble p')).toHaveText([consent,equipment])
 expect(await document.locator('.protocol-preamble').evaluate(element=>element.previousElementSibling?.tagName==='H2'&&element.nextElementSibling?.classList.contains('document-patient'))).toBe(true)
 const rects=await document.locator('.protocol-preamble p').evaluateAll(elements=>elements.map(element=>{const r=element.getBoundingClientRect();return {top:r.top,bottom:r.bottom}}))
 expect(rects[1].top).toBeGreaterThanOrEqual(rects[0].bottom)
}
try{
 for(const study of studies){
  await page.goto('http://127.0.0.1:24683/#/studies/'+study.id)
  const document=page.locator('.document-sheet');await checkPreamble(document)
  await expect(document.locator('[data-document-section]')).toHaveCount(2)
  await expect(document.locator('[data-document-section]').last()).toHaveAttribute('data-document-section',study.templateCode==='brooho'?'conclusion':'addition')
  await page.emulateMedia({media:'print'});await expect(page.locator('.protocol-preamble:visible')).toHaveCount(1);await page.emulateMedia({media:'screen'})
 }
 await page.goto('http://127.0.0.1:24683/#/studies/99');await checkPreamble(page.locator('.document-sheet'))
 await page.goto('http://127.0.0.1:24683/#/studies/1')
 for(const width of [1440,960]){await page.setViewportSize({width,height:1000});await page.screenshot({path:`.tools/protocol-preamble/preview-${width}.png`});if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error('Page overflow at '+width)}
 await page.emulateMedia({media:'print'});await page.pdf({path:'.tools/protocol-preamble/single.pdf',preferCSSPageSize:true,printBackground:true});await page.emulateMedia({media:'screen'})
 role='admin';await page.reload();await checkPreamble(page.locator('.editor-document'))
 await page.emulateMedia({media:'print'});await expect(page.locator('.protocol-preamble:visible')).toHaveCount(1)
 await page.pdf({path:'.tools/protocol-preamble/from-editor.pdf',preferCSSPageSize:true,printBackground:true});await page.emulateMedia({media:'screen'})
 await page.goto('http://127.0.0.1:24683/#/studies/new/1');await expect(page.locator('.protocol-preamble')).toHaveCount(0)
 await page.getByRole('combobox',{name:'Вид исследования',exact:false}).click();await page.getByRole('option',{name:studies[0].title,exact:true}).click();await checkPreamble(page.locator('.editor-document'))
 await page.goto('http://127.0.0.1:24683/#/bundles/88');await page.getByRole('button',{name:'Выйти без сохранения',exact:true}).click()
 await expect(page.locator('.bundle-documents>.document-sheet')).toHaveCount(7)
 for(const document of await page.locator('.bundle-documents>.document-sheet').all())await checkPreamble(document)
 await page.getByRole('button',{name:'Печать всех исследований',exact:true}).click()
 await expect(page.locator('.bundle-print-blocked')).toHaveCount(0)
 expect(validated.expected).toHaveLength(7)
 await page.emulateMedia({media:'print'});await page.pdf({path:'.tools/protocol-preamble/bundle.pdf',preferCSSPageSize:true,printBackground:true})
 if(saves||errors.length)throw Error('Unexpected mutation or page errors: '+JSON.stringify({saves,errors}))
 await fs.writeFile('docs/protocol-preamble-check.json',JSON.stringify({organizationHeader:true,organizationHeaderAllProtocols:true,abdominalConclusionLast:true,types:types.map(([code])=>code),archiveFallback:true,afterTitle:true,separateLines:true,editor:true,singlePrint:true,printFromEditor:true,bundlePrint:true,noDuplicatePrintedPreamble:true,noStudyMutations:true,widths:[1440,960],pageErrors:errors},null,2)+'\n')
 console.log('Passed: preamble for all seven protocols, archive fallback, editor, single print and seven-study bundle.')
}finally{await browser.close();await server.close()}
