<script setup lang="ts">
import {ref,onBeforeUnmount} from 'vue'
import {isTauri} from '@tauri-apps/api/core'
import {command,message} from '../api'
import PatientHistoryPanel from './PatientHistoryPanel.vue'

const props=defineProps<{patientId:number;currentId?:number}>()
const native=isTauri()
const dialog=ref<HTMLDialogElement>(),visible=ref(false),opening=ref(false),error=ref('')
let operation:Promise<void>|undefined
let scope:{patientId:number;currentId?:number}|undefined
let restore:(()=>void)|undefined
function remember(){
 const element=document.activeElement
 if(!(element instanceof HTMLElement))return
 const control=element instanceof HTMLInputElement||element instanceof HTMLTextAreaElement?element:null
 const start=control?.selectionStart,end=control?.selectionEnd
 const top=element.scrollTop,left=element.scrollLeft
 restore=()=>{
  element.focus({preventScroll:true})
  if(control&&start!=null&&end!=null)control.setSelectionRange(start,end)
  element.scrollTop=top
  element.scrollLeft=left
 }
}
function close(){
 visible.value=false
 restore?.()
 restore=undefined
}
function open(){
 if(native){
  if(opening.value)return
  const context={...props}
  scope=context
  error.value=''
  opening.value=true
  operation=command<void>('open_patient_history',context)
   .catch(e=>{error.value=message(e)})
   .finally(()=>{opening.value=false})
  return
 }
 if(!restore)remember()
 visible.value=true
 dialog.value?.showModal()
}
onBeforeUnmount(()=>{
 if(scope)void Promise.resolve(operation).then(()=>command('close_patient_history',scope)).catch(()=>{})
})
</script>
<template>
 <UButton color="neutral" variant="outline" icon="i-lucide-history" :aria-haspopup="native?undefined:'dialog'" :loading="opening" @mousedown="native&&$event.preventDefault()" @pointerdown="!native&&remember()" @click="open">Предыдущие протоколы</UButton>
 <UAlert v-if="error" color="error" :description="error"/>
 <dialog v-if="!native" ref="dialog" class="history no-print" aria-label="Предыдущие протоколы" @close="close">
  <header class="flex items-center justify-between p-4 border-b border-default">
   <h2 class="font-semibold">Предыдущие протоколы</h2>
   <UButton autofocus color="neutral" variant="outline" @click="dialog?.close()">Закрыть</UButton>
  </header>
  <div class="h-[72vh]"><PatientHistoryPanel v-if="visible" v-bind="props"/></div>
 </dialog>
</template>
<style scoped>
.history{margin:auto;width:min(1140px,96vw);border-radius:12px;background:var(--ui-bg);color:var(--ui-text)}
.history::backdrop{background:#10233466}
</style>
