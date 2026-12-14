<script setup lang="ts">
import {computed} from 'vue'
import type {FieldDefinition} from '../types'
import {selectedParts,selectGroupValue} from '../groupedSelect'

const props=defineProps<{field:FieldDefinition;modelValue:string}>()
const emit=defineEmits<{'update:modelValue':[value:string]}>()
const parts=computed(()=>selectedParts(props.field,props.modelValue))
const empty={label:'Не указано',value:'__empty'}
const items=(values:string[])=>[empty,...(props.field.options||[]).filter(option=>values.includes(option.value)&&(!option.hidden||parts.value.includes(option.value))).map(option=>({label:option.inputLabel||option.label,value:option.value}))]
const otherItems=computed(()=>[empty,...(props.field.options||[]).filter(option=>!option.parts&&!props.field.selectGroups?.some(group=>group.values.includes(option.value))&&(!option.hidden||option.value===props.modelValue)).map(option=>({label:option.inputLabel||option.label,value:option.value}))])
function change(index:number,value:string){emit('update:modelValue',selectGroupValue(props.field,props.modelValue,index,value==='__empty'?'':value))}
</script>

<template>
  <div class="grouped-select">
    <UFormField v-for="(group,index) in field.selectGroups" :key="group.label" :label="group.label">
      <USelect :aria-label="`${field.label}: ${group.label}`" :model-value="parts.find(part=>group.values.includes(part))||'__empty'" :items="items(group.values)" class="w-full" @update:model-value="change(index,$event)"/>
    </UFormField>
    <UFormField v-if="otherItems.length>1" label="Другой вариант">
      <USelect :aria-label="`${field.label}: другой вариант`" :model-value="parts.length?'__empty':modelValue||'__empty'" :items="otherItems" class="w-full" @update:model-value="emit('update:modelValue',$event==='__empty'?'':$event)"/>
    </UFormField>
  </div>
</template>

<style scoped>
.grouped-select { display:flex; flex-wrap:wrap; gap:12px; }
.grouped-select>* { flex:1 1 140px; min-width:0; }
@media(max-width:1100px){
 .grouped-select :deep(button[role=combobox]){display:flex;min-height:54px}
 .grouped-select :deep([data-slot=value]){white-space:normal;text-align:left;overflow-wrap:anywhere}
}
</style>
