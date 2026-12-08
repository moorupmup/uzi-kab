import {createServer} from 'vite'
import {build} from 'esbuild'
import {chromium,expect} from '@playwright/test'
import fs from 'node:fs/promises'

await fs.mkdir('.tools/enter-navigation',{recursive:true})
await build({stdin:{contents:"import catalog from './src/catalog.json';import {reviseForm} from './src/formRevisions';export const form=reviseForm({code:'brooho',version:'1',configurationRevision:0,definitions:catalog.brooho_1});",resolveDir:process.cwd()},bundle:true,platform:'node',format:'esm',outfile:'.tools/enter-navigation/form.mjs'})
const {form}=await import('../.tools/enter-navigation/form.mjs')
const server=await createServer({plugins:[{name:'keyboard-test-transport',enforce:'pre',transform(code,id){
 if(id.endsWith('/src/api.ts'))return code.replace('export const desktop = isTauri()','export const desktop = true').replace('if (desktop)','if (false)')
 if(id.endsWith('/src/views/StudyEditor.vue'))return code.replace('if(desktop)unlistenClose=','if(false)unlistenClose=')
 if(id.endsWith('/src/components/AppUpdate.vue'))return code.replace("import { getVersion } from '@tauri-apps/api/app'","const getVersion=async()=>'1.1.5'").replace("import { listen, type UnlistenFn } from '@tauri-apps/api/event'","type UnlistenFn=()=>void;const listen=async()=>()=>{}")
}}],server:{host:'127.0.0.1',port:24682}})
await server.listen()
const browser=await chromium.launch({channel:'msedge',headless:true})
const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[]
page.on('pageerror',error=>errors.push(error.message))
let saves=0
await page.route('**/__archive/*',async route=>{
 const name=route.request().url().split('/').at(-1)
 if(name==='save_study'){saves++;return route.fulfill({json:100})}
 const data={auth_status:{setupRequired:false,user:{id:1,name:'Тестовый администратор',role:'admin',doctorId:1}},database_info:{patients:1,studies:0,templates:[{id:80,name:'УЗИ брюшной полости и забрюшинного пространства',code:'BROOHO',formCode:'brooho',version:'1',formSnapshot:form},{id:10,name:'УЗИ исследование',code:'universal',formCode:'universal',version:'1'}],doctors:[{id:1,name:'Тестовый врач'}]},patient_detail:{patient:{id:1,name:'Тестовый пациент',gender:'F',birthdate:'2000-01-01'},studies:[]},list_attachments:[],user_templates:[{id:3,templateId:80,parentId:0,key:'CONFIG.USERS_PARAMS.BROOHO.V_POLOSTI',name:'Содержимое',folder:true,hidden:false,deleted:false,value:''},{id:4,templateId:80,parentId:3,key:'',name:'Тестовая фраза',folder:false,hidden:false,deleted:false,value:'Тестовая фраза'}]}[name]
 if(data===undefined)throw Error('Unexpected command: '+name)
 await route.fulfill({json:data})
})
const field=key=>page.locator(`[data-field="${key}"]`)
const input=key=>field(key).locator('input')
const select=key=>field(key).getByRole('combobox').first()
const clarity=()=>field('kontur').getByRole('combobox').nth(1)
try{
 await page.goto('http://127.0.0.1:24682/#/studies/new/1')
 const kind=page.getByRole('combobox',{name:'Вид исследования',exact:false}),doctor=page.getByRole('combobox',{name:'Врач',exact:false})
 await kind.click();await page.getByRole('option',{name:'УЗИ брюшной полости и забрюшинного пространства',exact:true}).click()
 await kind.focus();await page.keyboard.press('Enter');await expect(doctor).toBeFocused()
 await page.keyboard.press('ArrowDown');await expect(page.getByRole('listbox')).toBeVisible()
 await page.getByRole('option',{name:'Тестовый врач',exact:true}).focus();await page.keyboard.press('Enter')
 const day=page.locator('.study-date-field [role="spinbutton"]').first()
 await expect(day).toBeFocused();await page.keyboard.press('Enter');await expect(select('pechen')).toBeFocused()
 await page.keyboard.press('Enter');await expect(input('kosoi_r')).toBeFocused()
 await input('kosoi_r').fill('123');await page.keyboard.press('Enter');await expect(input('kosoi_l')).toBeFocused()
 await input('kosoi_l').fill('45');await page.keyboard.press('Shift+Enter');await expect(input('kosoi_r')).toBeFocused()
 await expect(input('kosoi_r')).toHaveValue('123')
 await page.keyboard.press('Enter');await page.keyboard.press('Enter');await expect(input('tolsh_r')).toBeFocused()
 await page.keyboard.press('Enter');await expect(input('tolsh_l')).toBeFocused()
 await page.keyboard.press('Enter');await expect(select('kontur')).toBeFocused()
 await page.keyboard.press('ArrowDown');await page.getByRole('option',{name:'ровные',exact:true}).focus();await page.keyboard.press('Enter')
 await expect(clarity()).toBeFocused();await expect(select('kontur')).toContainText('ровные')
 await page.keyboard.press('ArrowDown');await page.getByRole('option',{name:'четкие',exact:true}).focus();await page.keyboard.press('Enter');await expect(select('struktura')).toBeFocused()
 // Confirming the same selected option must also move exactly once.
 await select('kontur').focus();await page.keyboard.press('Space');await expect(page.getByRole('listbox')).toBeVisible()
 await page.keyboard.press('Enter');await expect(clarity()).toBeFocused();await page.keyboard.press('Enter');await expect(select('struktura')).toBeFocused()
 await page.keyboard.press('Enter');const refinement=input('pechen_str_text');await expect(refinement).toBeFocused()
 await refinement.fill('Уточнение вручную');await expect(page.getByRole('dialog')).toHaveCount(0)
 await page.keyboard.press('Enter');await expect(select('ehogen')).toBeFocused();await expect(refinement).toHaveValue('Уточнение вручную')
 await page.keyboard.press('Shift+Enter');await expect(refinement).toBeFocused()
 const text=page.getByPlaceholder('Введите заключение…');await text.focus()
 await text.fill('Первая строка');await page.keyboard.press('End');await page.keyboard.press('Shift+Enter');await page.keyboard.type('Вторая строка')
 await expect(text).toHaveValue('Первая строка\nВторая строка')
 await page.keyboard.press('Control+Enter');await expect(text).toBeFocused()
 const before=await text.inputValue();await page.keyboard.press('Enter');await expect(text).toBeFocused();await expect(text).toHaveValue(before)
 await page.getByPlaceholder('При необходимости').focus();await page.keyboard.press('Enter');await expect(text).toBeFocused();await page.getByPlaceholder('При необходимости').focus()
 await page.keyboard.press('Shift+Enter');await expect(page.getByPlaceholder('При необходимости')).toBeFocused();await expect(page.getByPlaceholder('При необходимости')).toHaveValue('\n')
 await input('sel_obem').focus();await page.keyboard.press('Enter');await expect(select('sel_kon')).toBeFocused()
 await page.keyboard.press('Enter');await expect(field('sel_kon').getByRole('combobox').nth(1)).toBeFocused()
 for(const side of ['r','l']){
  const contour=`${side}_kontur_poch`
  await select(contour).focus();await page.keyboard.press('Enter');await expect(field(contour).getByRole('combobox').nth(1)).toBeFocused()
  await page.keyboard.press('Shift+Enter');await expect(select(contour)).toBeFocused()
  await page.keyboard.press('ArrowDown');await page.getByRole('option',{name:'ровные',exact:true}).focus();await page.keyboard.press('Enter');await expect(field(contour).getByRole('combobox').nth(1)).toBeFocused()
  await page.keyboard.press('ArrowDown');await page.getByRole('option',{name:'нечёткие',exact:true}).focus();await page.keyboard.press('Enter');await expect(input(`${side}_tolsh_paren_1`)).toBeFocused()
  await input(`${side}_tolsh_paren_1`).fill(side==='r'?'14':'17');await page.keyboard.press('Enter');await expect(select(`${side}_eho_paren`)).toBeFocused()
  await page.keyboard.press('ArrowDown');await page.getByRole('option',{name:'повышена',exact:true}).focus();await page.keyboard.press('Enter');await expect(field(`${side}_eho_paren`).getByRole('combobox').nth(1)).toBeFocused()
  await page.keyboard.press('ArrowDown');await page.getByRole('option',{name:'истончена',exact:true}).focus();await page.keyboard.press('Enter');await expect(select(`${side}_differ`)).toBeFocused()
 }
 for(const side of ['r','l']){
  const chls=select(`${side}_chash`)
  await chls.focus();await page.keyboard.press('ArrowDown');await page.getByRole('option',{name:'не расширена',exact:true}).focus();await page.keyboard.press('Enter')
  await expect(field(`${side}_chash_check`).getByRole('checkbox')).toBeFocused()
  await input(`${side}_chash_size`).fill('4,5');await page.keyboard.press('Enter');await expect(field(`${side}_lohanki`).getByRole('checkbox')).toBeFocused()
 }
 // Derived values and reference shortcut buttons do not interrupt data entry.
 await input('jelch_tol').focus();await page.keyboard.press('Enter');await expect(select('stenki')).toBeFocused()
 const reference=field('v_polosti').getByRole('button',{name:'Выбрать из справочника',exact:true})
 await select('soderg').focus();await page.keyboard.press('Enter');await expect(reference).toBeFocused()
 await page.keyboard.press('Enter');const dialog=page.getByRole('dialog');await expect(dialog).toBeVisible()
 const search=dialog.getByRole('textbox').first();await search.focus();await page.keyboard.press('Enter');await expect(search).toBeFocused()
 await page.keyboard.press('Escape');await expect(dialog).toBeHidden();await expect(reference).toBeFocused()
 // Selecting a disappearing branch follows the new visible DOM order.
 await select('forma_izm').focus();await page.keyboard.press('ArrowDown');await page.getByRole('option',{name:'оперативно удален',exact:true}).focus();await page.keyboard.press('Enter')
 await expect(input('jelch_dl')).toHaveCount(0)
 await expect(field('jelch_p').locator('textarea')).toBeFocused()
 // A modal opened by changing a filled study type must retain focus.
 await kind.focus();await page.keyboard.press('ArrowDown');await page.getByRole('option',{name:'УЗИ исследование',exact:true}).focus();await page.keyboard.press('Enter')
 const confirm=page.getByRole('dialog',{name:'Сменить вид исследования?',exact:true});await expect(confirm).toBeVisible()
 await expect(confirm.locator(':focus')).toHaveCount(1);await page.keyboard.press('Escape');await expect(confirm).toBeHidden()
 const last=page.getByPlaceholder('Введите заключение…');await last.focus();await page.keyboard.press('Enter');await expect(last).toBeFocused()
 if(saves)throw Error('Enter implicitly saved the study')
 for(const width of [1440,960]){await page.setViewportSize({width,height:1000});await input('kosoi_r').focus();await page.screenshot({path:`.tools/enter-navigation/editor-${width}.png`});if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error('Horizontal overflow at '+width)}

 // Native controls and teardown are exercised in the same real browser.
 const fixture=await browser.newPage()
 await fixture.goto('http://127.0.0.1:24682')
 await fixture.evaluate(async()=>{
  const {installEnterNavigation}=await import('/src/enterNavigation.ts')
  document.body.innerHTML='<button id="outside">Outside</button><div id="form"><input id="first"><input hidden><input readonly><input disabled><div style="visibility:hidden"><input></div><input id="check" type="checkbox"><input id="end"></div>'
  window.stopKeyboard=installEnterNavigation(()=>document.getElementById('form'),()=>true)
 })
 await fixture.locator('#first').focus();await fixture.keyboard.press('Enter');await expect(fixture.locator('#check')).toBeFocused()
 await fixture.keyboard.press('Space');await expect(fixture.locator('#check')).toBeChecked();await fixture.keyboard.press('Enter');await expect(fixture.locator('#end')).toBeFocused()
 await fixture.locator('#first').focus();await fixture.evaluate(()=>document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,isComposing:true})));await expect(fixture.locator('#first')).toBeFocused()
 await fixture.evaluate(()=>document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,repeat:true})));await expect(fixture.locator('#first')).toBeFocused()
 await fixture.evaluate(()=>window.stopKeyboard());await fixture.keyboard.press('Enter');await expect(fixture.locator('#first')).toBeFocused();await fixture.close()
 if(errors.length)throw Error(errors.join('\n'))
 await fs.writeFile('docs/enter-navigation-check.json',JSON.stringify({inputOrder:true,selectConfirmation:true,sameSelectValue:true,textareaNewline:true,segmentedDate:true,skipReadonlyAndHidden:true,referenceDialogs:true,conditionalFields:true,noImplicitSave:true,compositionAndRepeat:true,teardown:true,widths:[1440,960],pageErrors:errors},null,2)+'\n')
 console.log('Passed: Enter navigation, select confirmation, textareas, dates, dialogs, hidden/readonly controls and no implicit save.')
}catch(error){
 console.log(await page.evaluate(()=>({active:document.activeElement?.outerHTML,combos:Array.from(document.querySelectorAll('[role="combobox"]')).slice(0,3).map(e=>e.outerHTML),listboxes:Array.from(document.querySelectorAll('[role="listbox"]')).map(e=>e.outerHTML.slice(0,700))})))
 throw error
}finally{await browser.close();await server.close()}
