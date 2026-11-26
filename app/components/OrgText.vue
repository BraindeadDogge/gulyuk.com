<script setup lang="ts">
import { linkOrgs } from '~~/shared/orgs'

// Plain text with every organisation that shared/orgs.ts links automatically turned into a link.
defineProps<{ text: string }>()
</script>

<template>
  <template v-for="(part, i) in linkOrgs(text)" :key="i">
    <OrgLink v-if="part.href" :name="part.text" />
    <template v-else>{{ part.text }}</template>
  </template>
</template>
