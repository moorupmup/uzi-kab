<script setup lang="ts">
import {ref} from 'vue'
import {command,message} from '../api'
import PatientHistoryPanel from '../components/PatientHistoryPanel.vue'

defineProps<{patientId:number;currentId?:number}>()
const error=ref('')
async function close(){
 try{await command('close_current_history')}
 catch(e){error.value=message(e)}
}
</script>

<template>
 <UApp>
  <main class="flex h-dvh flex-col" aria-label="Предыдущие протоколы" @keydown.esc.prevent="close">
   <header class="flex justify-end border-b border-default px-4 py-3">
    <UButton color="neutral" variant="outline" autofocus @click="close">Закрыть</UButton>
   </header>
   <UAlert v-if="error" color="error" :description="error"/>
   <div class="min-h-0 flex-1"><PatientHistoryPanel :patient-id="patientId" :current-id="currentId"/></div>
  </main>
 </UApp>
</template>
