<script setup lang="ts">
import { orgHref } from '~~/shared/orgs'

// A link to an organisation in shared/orgs.ts, opening in a new tab. A name that is not in the table fails the build.
defineProps<{ name: string }>()
</script>

<template>
  <a :href="orgHref(name)" target="_blank" rel="noopener noreferrer">{{ name }}</a>
</template>
