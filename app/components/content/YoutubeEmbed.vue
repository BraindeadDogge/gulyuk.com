<script setup lang="ts">
// A film from YouTube, loaded only on request, as LinkedinEmbed.vue does for posts. Until the visitor presses the button
// they see a picture from this site. With no `id` (the film is not out yet) nothing is shown.
const props = defineProps<{ id?: string; title: string; poster: string; length: string }>()
const playing = ref(false)
const player = ref<HTMLIFrameElement>()

// Only a real video id is accepted, so a typo in markdown can't change the address of the frame.
const videoId = computed(() => (/^[\w-]{11}$/.test(props.id ?? '') ? props.id : null))

async function play() {
  playing.value = true
  await nextTick()
  player.value?.focus()
}
</script>

<template>
  <figure v-if="videoId" class="film">
    <div class="screen">
      <button v-if="!playing" type="button" @click="play">
        <img :src="props.poster" alt="" width="1280" height="720" decoding="async">
        <span class="play">Play the film <span class="length">{{ props.length }}</span></span>
      </button>
      <!-- YouTube refuses to play without a referrer, so this frame sends the site's name (not the page's address). -->
      <iframe
        v-else
        ref="player"
        :src="`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0`"
        :title="props.title"
        allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
        referrerpolicy="strict-origin"
        allowfullscreen
      />
    </div>
    <figcaption class="mono muted">
      Playing it contacts YouTube, which may set cookies.
      <a :href="`https://www.youtube.com/watch?v=${videoId}`" target="_blank" rel="noopener noreferrer">Open on YouTube ↗</a>
    </figcaption>
  </figure>
</template>

<style scoped>
.film { margin: 2rem 0; }
.screen { aspect-ratio: 16 / 9; background: #100f0d; border-radius: 3px; overflow: hidden; }
button, iframe { display: block; width: 100%; height: 100%; padding: 0; border: 0; }
button { position: relative; cursor: pointer; background: none; }
button:focus-visible { outline: 3px solid var(--accent); outline-offset: -3px; }
img { display: block; width: 100%; height: 100%; margin: 0; object-fit: cover; }
.play {
  position: absolute; left: 1rem; bottom: 1rem;
  padding: 0.6rem 1rem; border-radius: 2px;
  font: 500 0.95rem var(--font-mono); color: #100f0d; background: #f2efe6;
  transition: background-color var(--t-fast) var(--ease-out), transform 100ms var(--ease-out);
}
.length { margin-left: 0.6rem; opacity: 0.7; }
@media (hover: hover) { button:hover .play { background: #6fc3dd; } }
button:active .play { transform: scale(0.97); }
figcaption { margin-top: 0.6rem; }
</style>
