import {formBrowser} from './form-browser.mjs'
import {expect} from '@playwright/test'
import {build} from 'esbuild'
import fs from 'node:fs/promises'
const dir='.tools/doctor-check'
await fs.mkdir(dir,{recursive:true})
await build({stdin:{contents:"import catalog from './src/catalog.json';import {reviseForm} from './src/formRevisions';export const forms=['ginekol_11','brooho_1','shit_1'].map(key=>{const [code,version]=key.split('_');return reviseForm({code,version,configurationRevision:0,definitions:catalog[key]})})",resolveDir:process.cwd()},bundle:true,platform:'node',format:'esm',outfile:dir+'/forms.mjs'})
const {forms}=await import('../.tools/doctor-check/forms.mjs')
const {browser,server}=await formBrowser(24682)
const page=await browser.newPage({viewport:{width:1440,height:1000}})
const url='http://127.0.0.1:24682/#/studies/'
page.setDefaultTimeout(7000)
const patient={id:1,name:'Тестовая Пациентка',gender:'F',birthdate:'2000-01-01'}
const templates=forms.map((formSnapshot,i)=>({id:i+1,name:['Гинекология','Брюшная полость','Щитовидная железа'][i],code:formSnapshot.code,formCode:formSnapshot.code,version:formSnapshot.version,formSnapshot}))
const doctor={id:1,name:'Тестовый врач'}
let saved,empty=false
const documents=[]
const notice={type:'meta',value:'1'}
const rows=[1,2,3,4,5].map(id=>({id,patientId:id===4?2:1,patientName:patient.name,date:'2026-11-0'+id,title:'Запись '+id}))
await page.route('**/__archive/*',async route=>{
 const name=route.request().url().split('/').at(-1),{id,input}=route.request().postDataJSON()
 if(name==='save_study'){saved=input;return route.fulfill({json:1})}
 if(name==='study_detail'&&id===5)return route.fulfill({status:500,body:'Ошибка загрузки'})
 const t=templates[id-1]||templates[0]
 const data={
  auth_status:{setupRequired:false,user:{...doctor,role:'doctor',doctorId:1}},
  check_update:{current:'1.1.5',version:null},database_info:{patients:2,studies:4,templates,doctors:[doctor]},
  patient_detail:{patient,studies:empty?[]:rows},list_attachments:[],user_templates:[],
  study_detail:{id,patient_id:1,patientName:patient.name,date:'2026-11-01',template_id:t.id,doctor_id:1,title:t.name,
   conclusion:id===1?saved?.conclusion:'Тестовая строка.\n'.repeat(65),addition:id===1?saved?.addition:'',
   fields:{...(id===1?saved?.fields:{}),_conclusion_notice:notice},legacy_version:t.version,origin:'native',status:'draft',revision:1,doctor:doctor.name,templateCode:t.code,formSnapshot:t.formSnapshot}
 }[name]
 if(name==='bundle_detail')return route.fulfill({json:{bundle:{id:1,name:'Тестовый комплект'},studies:[...documents,{...documents[0],id:7,fields:{}},{...documents[0],id:8,conclusion:''}],issues:[],canPrint:true}})
 if(name==='study_detail')documents[id-1]=data
 if(!data)throw Error(name)
 await route.fulfill({json:data})
})
const field=k=>page.locator('[data-field="'+k+'"]')
const input=k=>field(k).locator('input')
const button=name=>page.getByRole('button',{name,exact:true})
async function choose(k,name,index=0){
 await field(k).getByRole('combobox').nth(index).click()
 await page.getByRole('option',{name,exact:true}).click()
 await expect(page.locator('[role=listbox]')).toHaveCount(0)
}
try{
 await page.goto(url+'new/1')
 await page.getByRole('combobox').first().click()
 await page.getByRole('option',{name:'Гинекология'}).click()
 await expect(page.getByRole('listbox')).toHaveCount(0)
 await input('payza').click()
 await input('payza').fill('2')
 await input('payza').press('Enter')

 await expect(input('payza_months')).toBeFocused()
 await input('payza_months').press('Shift+Enter')
 await expect(input('payza')).toBeFocused()
 await expect(input('payza_months')).toHaveAttribute('type','text')
 for(const n of ['-1','12','1.5','abc']){
  await input('payza_months').fill(n)
  await button('Сохранить черновик').click()
  await expect(page.getByText('Менопауза, полных месяцев: введите целое число от 0 до 11')).toBeVisible()
  expect(saved).toBeUndefined()
 }
 await input('payza_months').fill('3')
 for(const [k,v] of Object.entries({matka_dl:'60',matka_tol:'40',matka_sh:'50',sheika_dl:'31',sheika_tol:'19',sheika_sh:'27'}))await input(k).fill(v)
 await expect(input('matka_ob')).toHaveValue('62.76')
 await input('matka_dl').clear()
 await expect(input('matka_ob')).toHaveValue('')
 await input('matka_dl').fill('60')
 await choose('polost_m','расширена до')
 await input('polost_m_raz').fill('7')
 await choose('endom_kontur','четкие')
 await choose('endom_kontur','не деформированы',1)
 await input('endom_kontur_text').fill('Уточнение')
 for(const width of [960,1440]){
  await page.setViewportSize({width,height:1000})
  await field('endom_kontur').evaluate(e=>e.scrollIntoView({block:'center'}))
  const [a,b]=await field('endom_kontur').getByRole('combobox').evaluateAll(nodes=>nodes.map(e=>e.getBoundingClientRect()))
  await field('endom_kontur').screenshot({path:dir+'/select.png'})
  expect(a.y).toBe(b.y);expect(Math.abs(a.width-b.width)).toBeLessThan(2)
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
  await page.screenshot({path:dir+'/form-'+width+'.png'})
 }
 await page.locator('#study-recommendations textarea').first().fill('Контроль дополнений')
 const conclusion=page.locator('#study-conclusion textarea').first()
 await conclusion.fill('Контроль заключения')
 await button('Сохранить черновик').click()
 await page.waitForURL(url+'1')
 await expect(input('sheika_tol')).toHaveValue('19')
 await expect(input('matka_ob')).toHaveValue('62.76')
 await conclusion.fill('Черновик')
 await conclusion.evaluate(e=>e.setSelectionRange(3,3))
 const history=button('Предыдущие протоколы'),dialog=page.locator('dialog[open]')
 await history.scrollIntoViewIfNeeded()
 const scroll=await page.evaluate(()=>window.scrollY)
 await history.click()
 await expect(dialog.locator('nav button')).toHaveCount(3)
 await dialog.getByText('Запись 5').click()
 await expect(dialog.getByRole('alert')).toBeVisible()
 for(const id of [3,2]){
  await dialog.getByText('Запись '+id).click()
  await expect(dialog.locator('article h2')).toHaveText(templates[id-1].name)
 }
 await page.screenshot({path:dir+'/history.png'})
 await page.keyboard.press('Escape')
 await expect(conclusion).toBeFocused()
 await expect(conclusion).toHaveValue('Черновик')
 expect(await conclusion.evaluate(e=>e.selectionStart)).toBe(3)
 expect(await page.evaluate(()=>window.scrollY)).toBe(scroll)
 empty=true
 await history.click()
 await expect(dialog).toContainText('Предыдущих протоколов нет')
 await page.keyboard.press('Escape')
 await conclusion.fill('Контроль заключения')
 for(const id of [1,2,3]){
  if(id!==1)await page.goto(url+id)
  await expect(page.locator('.editor-document h2')).toHaveText(templates[id-1].name)
  await button('Ещё').click()
  await page.getByRole('menuitem',{name:'Предпросмотр документа'}).click()
  const doc=page.locator('article.document-sheet:visible')
  await expect(doc.getByText(/Ультразвуковое заключение/)).toHaveCount(1)
  if(id===1){
   for(const phrase of ['Менопауза 2 года 3 месяца','Толщина 19 мм','62.76','7 мм','четкие, не деформированы','Уточнение'])await expect(doc).toContainText(phrase)
   await expect(doc.locator('[data-document-section=addition] + [data-document-section=conclusion]')).toBeVisible()
  }
  await doc.screenshot({path:dir+'/preview-'+id+'.png'})
  await page.pdf({path:dir+'/print-'+id+'.pdf',format:'A4'})
 }
 await page.goto('http://127.0.0.1:24682/#/bundles/1')
 const bundle=page.locator('.bundle-documents')
 await expect(bundle.locator('article')).toHaveCount(5)
 await expect(bundle.locator('.conclusion-notice')).toHaveCount(1)
 await expect(bundle.locator('article').nth(2).locator('.conclusion-notice')).toHaveCount(1)
 console.log('Doctor feedback UI passed')
}finally{await browser.close();await server.close()}
