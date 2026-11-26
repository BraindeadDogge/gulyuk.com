<script setup lang="ts">
const data = await useHomeData()
// The role and the one-line description come from content/cv.yml, so a job change edits only that file.
const { data: cv } = await useCv()

useHead({ titleTemplate: '%s' })
useSeoMeta({
  title: () => cv.value ? `${cv.value.profile.name} — ${cv.value.profile.headline}` : 'Grigory Gulyuk',
  description: () => cv.value?.profile.description,
  ogTitle: 'Grigory Gulyuk',
  ogDescription: 'Notes, interactive experiments and a CV.',
  ogType: 'website',
})
</script>

<template>
  <HomeExplorer v-bind="data" />
</template>
