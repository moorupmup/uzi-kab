<script setup lang="ts">
import organization from '../organization.json'
</script>
<template>
  <header class="organization-header" aria-label="Сведения о медицинской организации">
    <p class="organization-name">{{organization.name}}</p>
    <p>{{organization.license}}</p>
    <p>{{organization.address}} · Телефон: {{organization.phone}}</p>
    <p v-if="organization.website">Сайт: {{organization.website}}</p>
    <p v-if="organization.email">Электронная почта: {{organization.email}}</p>
  </header>
</template>
<style scoped>
.organization-header { text-align:center; font-size:14px; line-height:1.55; margin-bottom:22px; color:#344453; overflow-wrap:anywhere; break-inside:avoid; }
.organization-header p { margin:0; }
.organization-header .organization-name { font-weight:650; color:#1c2e42; margin-bottom:3px; }
@media print {
  .organization-header { font-size:9pt; line-height:1.4; margin-bottom:12pt; color:#222; }
  .organization-header .organization-name { font-size:11pt; color:#111; }
}
</style>
