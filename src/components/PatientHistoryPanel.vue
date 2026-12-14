<script setup lang="ts">
import {ref,nextTick,onMounted,onBeforeUnmount} from 'vue'
import {command,message} from '../api'
import {date} from '../format'
import type {Study,StudySummary} from '../types'
import ProtocolDocument from './ProtocolDocument.vue'

const props=defineProps<{patientId:number;currentId?:number}>()
const viewer=ref<HTMLElement>()
const items=ref<StudySummary[]>([]),selected=ref<Study>()
const loading=ref(false),error=ref('')
let request=0
async function load(id?:number){
 const token=++request
 selected.value=undefined
 loading.value=true
 error.value=''
 try{
  if(id===undefined){
   items.value=[]
   const result=await command<{studies:StudySummary[]}>('patient_detail',{id:props.patientId})
   if(token===request)items.value=result.studies.filter(s=>s.patientId===props.patientId&&s.id!==props.currentId)
    .sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id)
  }else{
   const study=await command<Study>('study_detail',{id})
   if(study.patient_id!==props.patientId||study.id!==id||id===props.currentId)throw Error('Протокол недоступен')
   if(token!==request)return
   selected.value=study
   await nextTick()
   viewer.value?.scrollTo(0,0)
  }
 }catch(e){if(token===request)error.value=message(e)}
 finally{if(token===request)loading.value=false}
}
onMounted(()=>load())
onBeforeUnmount(()=>{request++})
</script>
<template>
  <div class="grid grid-cols-[minmax(145px,26%)_minmax(0,1fr)] h-full min-h-0">
   <nav class="overflow-auto p-2" aria-label="Записи пациента">
    <button v-for="item in items" :key="item.id" class="block w-full text-left p-3 rounded-md hover:bg-elevated aria-pressed:bg-accented" :aria-pressed="selected?.id===item.id" @click="load(item.id)">
     <strong>{{date(item.date)}}</strong><br>{{item.title}}
    </button>
   </nav>
   <div ref="viewer" class="overflow-auto bg-muted p-4 select-text">
    <p v-if="loading" role="status">Загрузка…</p>
    <p v-else-if="error" role="alert">{{error}}</p>
    <ProtocolDocument v-else-if="selected" :study="selected"/>
    <p v-else>{{items.length?'Выберите протокол для просмотра и копирования текста.':'Предыдущих протоколов нет.'}}</p>
   </div>
  </div>
</template>
<style scoped>
.select-text :deep(.document-sheet){width:100%;min-width:0;padding:24px;user-select:text}
</style>
