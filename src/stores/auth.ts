import {defineStore} from 'pinia'
import {computed,ref} from 'vue'
import {command,message} from '../api'
export interface User{id:number;username:string;name:string;role:'admin'|'doctor'|'viewer';doctorId:number|null}
export const useAuth=defineStore('auth',()=>{
  const user=ref<User|null>(null),ready=ref(false),error=ref('')
  const canWrite=computed(()=>Boolean(user.value&&user.value.role!=='viewer')),admin=computed(()=>user.value?.role==='admin')
  async function init(){ready.value=false;error.value='';try{const state=await command<{user:User}>('auth_status');if(!state.user)throw Error('Не удалось открыть локальный профиль');user.value=state.user}catch(e){user.value=null;error.value=message(e)}finally{ready.value=true}}
  return {user,ready,error,canWrite,admin,init}
})
