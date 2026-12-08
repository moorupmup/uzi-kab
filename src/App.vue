<script setup lang="ts">
import { onMounted,computed,watch } from 'vue'
import { useRoute } from 'vue-router'
import { useDatabase } from './stores/database'
import {useAuth} from './stores/auth'
import AppUpdate from './components/AppUpdate.vue'
const db=useDatabase(),route=useRoute(),auth=useAuth()
watch(()=>auth.user,user=>{if(user)void db.load()})
onMounted(()=>{void auth.init()})
const navigation=computed(()=>[{to:'/',label:'Пациенты',icon:'i-lucide-users-round'},{to:'/studies',label:'Исследования',icon:'i-lucide-files'},{to:'/templates',label:'Справочник шаблонов',icon:'i-lucide-book-open'},{to:'/statistics',label:'Статистика',icon:'i-lucide-chart-no-axes-combined'},...(auth.admin?[{to:'/database',label:'Настройки',icon:'i-lucide-settings'},{to:'/doctors',label:'Врачи',icon:'i-lucide-stethoscope'}]:[])])
</script>
<template>
  <UApp>
    <div v-if="!auth.ready||auth.error" class="startup-screen"><section class="startup-panel"><span class="startup-mark"><UIcon name="i-lucide-activity"/></span><h1>Кабинет УЗИ</h1><p v-if="!auth.ready" role="status">Открываем программу…</p><template v-else><UAlert color="error" title="Не удалось открыть программу" :description="auth.error"/><UButton class="mt-5" @click="auth.init">Повторить</UButton></template></section></div><div v-else-if="auth.user" class="app-shell">
      <aside class="sidebar no-print">
        <RouterLink to="/" class="brand"><span class="brand-mark"><UIcon name="i-lucide-activity" /></span><span>Кабинет УЗИ<small>Пациенты и исследования</small></span></RouterLink>
        <nav aria-label="Главное меню">
          <RouterLink v-for="item in navigation" :key="item.to" :to="item.to" class="nav-item" :class="{active:item.to==='/'?route.path==='/'||route.path.startsWith('/patients'):route.path.startsWith(item.to)}"><UIcon :name="item.icon"/><span>{{item.label}}</span><span v-if="item.to==='/'&&db.info" class="nav-count">{{db.info.patients.toLocaleString('ru-RU')}}</span></RouterLink>
        </nav>
        <div class="sidebar-bottom">
          <AppUpdate />
        </div>
      </aside>
      <main class="workspace">
        <div v-if="db.error" class="p-6"><UAlert color="error" title="Не удалось открыть базу" :description="db.error"/><UButton class="mt-4" @click="db.load">Повторить</UButton></div>
        <RouterView v-else />
      </main>
    </div>
  </UApp>
</template>
