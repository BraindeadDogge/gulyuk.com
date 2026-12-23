<script lang="ts">
// Built from essays/spectral-bias. It works as FunctionApproximationEssay.vue does; the comments there say why.
import { defineComponent, h, onBeforeUnmount, onMounted } from 'vue'
import chaptersHtml from '~~/essays/spectral-bias/dist/chapters.html?raw'
import '~/assets/css/essay.css'
import '~/assets/css/spectral-bias.css'

type EssayApi = { boot: () => void; teardown: () => void }
const api = () => (globalThis as unknown as { SB?: EssayApi }).SB

export default defineComponent({
  name: 'SpectralBiasEssay',
  setup() {
    let alive = true

    onMounted(async () => {
      await import('~~/essays/spectral-bias/dist/essay.js')
      if (alive) api()?.boot()
    })

    onBeforeUnmount(() => {
      alive = false
      api()?.teardown()
    })

    return () => h('div', { class: 'essay-root spectral-bias breakout', innerHTML: chaptersHtml })
  },
})
</script>
