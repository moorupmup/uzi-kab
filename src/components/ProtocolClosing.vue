<script setup lang="ts">
import {computed} from 'vue'
import type {FormSnapshot} from '../types'
import {protocolClosingSections} from '../formSnapshots'
const props=defineProps<{snapshot?:FormSnapshot;conclusion:string;addition:string}>()
const sections=computed(()=>protocolClosingSections(props.snapshot).filter(section=>section.key==='conclusion'||props.addition))
</script>
<template>
  <section v-for="section in sections" :key="section.key" class="document-section" :data-document-section="section.key">
    <h3>{{section.label}}</h3>
    <p class="preserve-lines">{{section.key==='conclusion'?conclusion||'Не заполнено':addition}}</p>
  </section>
</template>
