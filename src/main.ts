import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { createRouter, createWebHashHistory } from 'vue-router'
import ui from '@nuxt/ui/vue-plugin'
import App from './App.vue'
const PatientIndex=()=>import('./views/PatientIndex.vue')
const PatientDetail=()=>import('./views/PatientDetail.vue')
const StudyEditor=()=>import('./views/StudyEditor.vue')
const StudyIndex=()=>import('./views/StudyIndex.vue')
const DatabaseSettings=()=>import('./views/DatabaseSettings.vue')
import './style.css'

const router = createRouter({ history: createWebHashHistory(), routes: [
  { path: '/', component: PatientIndex },
  { path: '/patients/:id', component: PatientDetail },
  { path: '/studies', component: StudyIndex },
  { path: '/studies/new/:patientId', component: StudyEditor },
  { path: '/studies/:id', component: StudyEditor },
  { path: '/database', component: DatabaseSettings },
  { path: '/account', redirect: '/' },
  { path: '/templates', component: ()=>import('./views/TemplateIndex.vue') },
  { path: '/statistics', component: ()=>import('./views/Statistics.vue') },
  { path: '/doctors', component: ()=>import('./views/Doctors.vue') },
  { path: '/users', redirect: '/doctors' },
  { path: '/orphans', redirect: '/studies' },
  { path: '/bundles/:id', component: ()=>import('./views/BundleView.vue') }
] })
const historyWindow=location.hash.match(/^#\/patient-history\/(\d+)(?:\/(\d+))?$/)
if(historyWindow){
 const [,patientId,currentId]=historyWindow
 void import('./views/PatientHistoryWindow.vue').then(({default:View})=>{
  createApp(View,{patientId:Number(patientId),currentId:currentId?Number(currentId):undefined}).use(ui).mount('#app')
 })
}else{
 createApp(App).use(createPinia()).use(router).use(ui).mount('#app')
}
