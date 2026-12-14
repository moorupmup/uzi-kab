<script setup lang="ts">
import {computed} from 'vue'
import type {FormSnapshot} from '../types'
import {protocolClosingSections} from '../formSnapshots'
const props=defineProps<{snapshot?:FormSnapshot;notice?:boolean;conclusion:string;addition:string}>()
const sections=computed(()=>protocolClosingSections(props.snapshot).filter(section=>section.key==='conclusion'||props.addition))
</script>
<template>
  <section v-for="section in sections" :key="section.key" class="document-section" :data-document-section="section.key">
    <h3>{{section.label}}</h3>
    <p class="preserve-lines">{{section.key==='conclusion'?conclusion||'Не заполнено':addition}}</p>
    <p v-if="section.key==='conclusion'&&notice&&conclusion.trim()" class="conclusion-notice mt-3 text-sm break-inside-avoid break-before-avoid">Ультразвуковое заключение не является диагнозом! Интерпретация исследования и назначение лечения проводятся Вашим лечащим врачом!</p>
  </section>
</template>
<style scoped>
@media print{
 [data-document-section] h3{break-after:avoid}
 [data-document-section] .preserve-lines{orphans:2;widows:2}
}
</style>
