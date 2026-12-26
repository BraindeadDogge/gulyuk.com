<script setup lang="ts">
import { forceCollide, forceLink, forceSimulation, type Simulation } from 'd3-force'
import type { GraphNode, LaidOutGraph } from '~~/shared/graph/types'

const props = defineProps<{
  graph: LaidOutGraph
  activeId: string | null
  paused: boolean
  alwaysLabel: string[]
}>()
const emit = defineEmits<{ hover: [id: string | null]; fail: [error: unknown] }>()

const nodeById = new Map(props.graph.nodes.map(n => [n.id, n]))

const edges = computed(() =>
  props.graph.edges
    .map(e => ({ ...e, key: `${e.source}|${e.target}`, a: nodeById.get(e.source)!, b: nodeById.get(e.target)! }))
    .filter(e => e.a && e.b),
)

const adjacency = computed(() => {
  const map = new Map<string, Set<string>>()
  for (const e of props.graph.edges) {
    if (!map.has(e.source)) map.set(e.source, new Set())
    if (!map.has(e.target)) map.set(e.target, new Set())
    map.get(e.source)!.add(e.target)
    map.get(e.target)!.add(e.source)
  }
  return map
})

/** Hop distance from the hovered node: dimming spreads outward as a short wave. */
const hops = computed(() => {
  const out = new Map<string, number>()
  if (!props.activeId) return out
  out.set(props.activeId, 0)
  const queue = [props.activeId]
  while (queue.length) {
    const id = queue.shift()!
    for (const next of adjacency.value.get(id) ?? []) {
      if (!out.has(next)) {
        out.set(next, out.get(id)! + 1)
        queue.push(next)
      }
    }
  }
  return out
})

function isNear(id: string) {
  return !!props.activeId && (id === props.activeId || adjacency.value.get(props.activeId)?.has(id) === true)
}
function nodeClass(n: GraphNode) {
  return [
    `node--${n.kind}`,
    { 'is-active': n.id === props.activeId, 'is-near': isNear(n.id), 'is-dim': !!props.activeId && !isNear(n.id) },
  ]
}
function edgeClass(e: { type: string; source: string; target: string }) {
  const lit = !!props.activeId && (e.source === props.activeId || e.target === props.activeId)
  return [`edge--${e.type}`, { 'is-lit': lit, 'is-dim': !!props.activeId && !lit }]
}
function showLabel(n: GraphNode) {
  // The active idea's preview card carries its title, so the label would only repeat it.
  if (n.id === preview.value?.n.id) return false
  return n.kind === 'topic' || n.kind === 'cv' || props.alwaysLabel.includes(n.id) || isNear(n.id)
}
const hubOf = new Map(props.graph.edges.filter(e => e.type === 'topic').map(e => [e.source, nodeById.get(e.target)]))
/**
 * An idea's label points away from its own hub, so it never lies on its spoke or on the hub's label; near the map's
 * left or right edge it points inward, where there is room. This is the server's guess; settleLabels corrects it.
 */
function preferredSide(n: GraphNode) {
  const w = props.graph.width
  if (n.kind === 'idea' && n.x < w / 4) return 1
  if (n.kind === 'idea' && n.x > (w * 3) / 4) return -1
  return n.x < (hubOf.get(n.id)?.x ?? w / 2) ? -1 : 1
}
/** Labels moved to their node's other side, or under it, because the preferred side had no room (see settleLabels). */
type Spot = 'side' | 'other' | 'below'
const BELOW = 21 // from beside the node to under it, clear of a hub label level with the node
const moved = ref(new Map<string, Spot>())
function labelAttrs(n: GraphNode) {
  const spot = moved.value.get(n.id)
  if (n.kind === 'topic') return { x: 0, y: n.r + 18, 'text-anchor': 'middle' }
  if (spot === 'below') return { x: 0, y: 4 + n.r + BELOW, 'text-anchor': 'middle' }
  const side = spot === 'other' ? -preferredSide(n) : preferredSide(n)
  return { x: side * (n.r + 10), y: 4, 'text-anchor': side < 0 ? 'end' : 'start' }
}

/**
 * Labels are written in full, so on a smaller map one can run into another or out of the plate. Measure them as
 * drawn and move each idea or CV label that does to the other side of its node, or else under it. Hub labels stay put.
 */
function settleLabels() {
  if (!svg.value) return
  const plate = svg.value.getBoundingClientRect()
  if (!plate.width) return
  type Box = { left: number; right: number; top: number; bottom: number }
  const placed: Box[] = []
  const fits = (b: Box) => b.left >= plate.left && b.right <= plate.right && !placed.some(p => b.left < p.right && p.left < b.right && b.top < p.bottom && p.top < b.bottom)
  const next = new Map<string, Spot>()
  const movable = (el: Element) => !el.classList.contains('glabel--topic')
  const labels = [...svg.value.querySelectorAll<SVGTextElement>('text.glabel')].sort((a, b) => Number(movable(a)) - Number(movable(b)))
  for (const el of labels) {
    const n = nodeById.get(el.dataset.id!)!
    const now = moved.value.get(n.id) ?? 'side'
    const drawn = el.getBoundingClientRect()
    let box: Box = drawn
    if (movable(el) && !fits(box)) {
      // The same label at the node's other spots, on the scale the map is drawn at.
      const body = el.parentElement!.querySelector('.shape')!.getBoundingClientRect()
      const cx = body.left + body.width / 2
      const k = svg.value.getScreenCTM()?.a ?? 1
      const at = (spot: Spot): Box => {
        const top = drawn.top + (Number(spot === 'below') - Number(now === 'below')) * (n.r + BELOW) * k
        const side = spot === 'other' ? -preferredSide(n) : preferredSide(n)
        const left = spot === 'below' ? cx - drawn.width / 2 : side > 0 ? cx + (n.r + 10) * k : cx - (n.r + 10) * k - drawn.width
        return { left, right: left + drawn.width, top, bottom: top + drawn.height }
      }
      const spot = (['side', 'other', 'below'] as const).find(s => s !== now && fits(at(s)))
      if (spot) {
        box = at(spot)
        next.set(n.id, spot)
      }
      else next.set(n.id, now)
    }
    else next.set(n.id, now)
    placed.push(box)
  }
  moved.value = next
}

/** Greedy word wrap for the preview's tagline: SVG text does not wrap by itself. */
function wrap(text: string, max = 40) {
  const lines: string[] = []
  for (const word of text.split(' ')) {
    const last = lines.length - 1
    if (last >= 0 && lines[last]!.length + 1 + word.length <= max) lines[last] += ` ${word}`
    else lines.push(word)
  }
  return lines
}

// ---------- the hover preview: a card that grows out of the active idea ----------
const preview = computed(() => {
  const n = props.activeId ? nodeById.get(props.activeId) : undefined
  if (n?.kind !== 'idea') return null
  return {
    n,
    // Toward the middle of the map, where there is room for it.
    side: n.x < props.graph.width / 2 ? 1 : -1,
    caption: n.id === props.alwaysLabel[0] ? `${n.caption} · newest` : n.caption,
    lines: wrap(n.blurb ?? ''),
  }
})
const previewEl = ref<SVGGElement>()
const previewText = ref<SVGGElement>()
// The card is sized to its text once the text is drawn (before the browser paints it).
const box = ref({ x: 0, y: 0, w: 0, h: 0 })
watch(preview, () => {
  const b = previewText.value?.getBBox()
  if (b) box.value = { x: b.x, y: b.y, w: b.width + 28, h: b.height + 24 }
}, { flush: 'post' })
/** The point the card grows from: just outside the node, on the card's side. */
const anchorOf = (n: { x: number; y: number }, side: number, r: number) => `translate(${n.x + side * (r * 1.25 + 6)} ${n.y})`

// ---------- client-only physics ----------
const svg = ref<SVGSVGElement>()
const nodeEls = new Map<string, SVGAElement>()
const lineEls: (SVGLineElement | null)[] = []
const pulse = ref<{ x: number; y: number; r: number; key: number } | null>(null)

interface SimNode {
  id: string
  x: number
  y: number
  vx: number
  vy: number
  hx: number
  hy: number
  fx: number | null
  fy: number | null
  r: number
}

let sim: Simulation<SimNode, undefined> | undefined
let simNodes: SimNode[] = []
let raf = 0
let pulseTimer: ReturnType<typeof setInterval> | undefined
let visible = true
let clock = 0
const pointer = { x: 0, y: 0, inside: false }
let drag: { node: SimNode; startX: number; startY: number; moved: boolean } | null = null
let suppressClick = false
let observers: (() => void)[] = []

function running() {
  return !!sim && !props.paused && visible && !document.hidden
}

function paint() {
  for (const n of simNodes) nodeEls.get(n.id)?.setAttribute('transform', `translate(${n.x.toFixed(2)} ${n.y.toFixed(2)})`)
  const index = new Map(simNodes.map(n => [n.id, n]))
  edges.value.forEach((e, i) => {
    const a = index.get(e.source)
    const b = index.get(e.target)
    const line = lineEls[i]
    if (!a || !b || !line) return
    line.setAttribute('x1', a.x.toFixed(2))
    line.setAttribute('y1', a.y.toFixed(2))
    line.setAttribute('x2', b.x.toFixed(2))
    line.setAttribute('y2', b.y.toFixed(2))
  })
  // The preview card follows its node as it drifts.
  const p = preview.value
  const s = p && index.get(p.n.id)
  if (s) previewEl.value?.setAttribute('transform', anchorOf(s, p.side, p.n.r))
}

function frame() {
  raf = 0
  if (!running()) return
  clock += 0.016
  sim!.tick()
  paint()
  raf = requestAnimationFrame(frame)
}

function syncLoop() {
  if (running() && !raf) raf = requestAnimationFrame(frame)
  if (!running() && raf) {
    cancelAnimationFrame(raf)
    raf = 0
  }
  clearInterval(pulseTimer)
  if (running()) pulseTimer = setInterval(firePulse, 6000)
}

function snapHome() {
  for (const n of simNodes) {
    n.x = n.hx
    n.y = n.hy
    n.vx = n.vy = 0
    n.fx = n.fy = null
  }
  paint()
}

let pulseClear: ReturnType<typeof setTimeout> | undefined
/** The ring always fires on the newest idea: the one place the accent sits at rest. */
function firePulse() {
  const target = simNodes.find(n => n.id === props.alwaysLabel[0]) ?? simNodes.find(n => n.id.startsWith('topic:'))
  if (!target) return
  pulse.value = { x: target.hx, y: target.hy, r: target.r, key: Date.now() }
  clearTimeout(pulseClear)
  pulseClear = setTimeout(() => (pulse.value = null), 1800)
}

function toSvgPoint(clientX: number, clientY: number) {
  const el = svg.value!
  const ctm = el.getScreenCTM()
  if (!ctm) return { x: 0, y: 0 }
  const p = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse())
  return { x: p.x, y: p.y }
}

function onMove(e: PointerEvent) {
  const p = toSvgPoint(e.clientX, e.clientY)
  pointer.x = p.x
  pointer.y = p.y
  pointer.inside = e.pointerType === 'mouse'
}
function onLeave() {
  pointer.inside = false
}

function onDown(e: PointerEvent, n: GraphNode) {
  suppressClick = false
  if (props.paused || e.pointerType !== 'mouse' || e.button !== 0) return
  const node = simNodes.find(s => s.id === n.id)
  if (!node) return
  drag = { node, startX: e.clientX, startY: e.clientY, moved: false }
  window.addEventListener('pointermove', onDragMove)
  window.addEventListener('pointerup', onDragEnd)
  window.addEventListener('pointercancel', onDragEnd)
}
function onDragMove(e: PointerEvent) {
  if (!drag) return
  if (!drag.moved && Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 4) drag.moved = true
  if (drag.moved) {
    const p = toSvgPoint(e.clientX, e.clientY)
    drag.node.fx = p.x
    drag.node.fy = p.y
  }
}
function onDragEnd() {
  if (drag) {
    suppressClick = drag.moved
    drag.node.fx = drag.node.fy = null
    drag = null
    // If the pointer was released off the node, no click follows: don't swallow the next real one.
    setTimeout(() => (suppressClick = false), 0)
  }
  window.removeEventListener('pointermove', onDragMove)
  window.removeEventListener('pointerup', onDragEnd)
  window.removeEventListener('pointercancel', onDragEnd)
}
function onClick(e: MouseEvent, n: GraphNode) {
  if (suppressClick) {
    e.preventDefault()
    suppressClick = false
    return
  }
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
  e.preventDefault()
  navigateTo(n.href)
}

function setup() {
  const graph = props.graph
  simNodes = graph.nodes.map(n => ({ id: n.id, x: n.x, y: n.y, vx: 0, vy: 0, hx: n.x, hy: n.y, fx: null, fy: null, r: n.r }))
  const byId = new Map(simNodes.map(n => [n.id, n]))
  const links = graph.edges
    .filter(e => byId.has(e.source) && byId.has(e.target))
    .map(e => ({ source: e.source, target: e.target }))
  // Link distances equal the laid-out distances, so the layout is the rest state.
  const rest = (l: { source: string | SimNode; target: string | SimNode }) => {
    const a = byId.get(typeof l.source === 'string' ? l.source : l.source.id)!
    const b = byId.get(typeof l.target === 'string' ? l.target : l.target.id)!
    return Math.hypot(a.hx - b.hx, a.hy - b.hy)
  }

  sim = forceSimulation<SimNode>(simNodes)
    .alpha(1)
    .alphaDecay(0)
    .alphaTarget(1)
    .velocityDecay(0.3)
    .force('link', forceLink<SimNode, { source: string; target: string }>(links).id(d => d.id).distance(rest).strength(0.08))
    .force('collide', forceCollide<SimNode>().radius(d => d.r + 8).strength(0.6))
    .force('home-and-life', () => {
      simNodes.forEach((n, i) => {
        // Spring back to the laid-out position (this is the release after a drag).
        n.vx += (n.hx - n.x) * 0.05
        n.vy += (n.hy - n.y) * 0.05
        // Breathing: a slow, tiny, per-node wobble.
        n.vx += Math.sin(clock * 0.7 + i * 1.7) * 0.07
        n.vy += Math.cos(clock * 0.5 + i * 2.3) * 0.07
        // The cursor leans nearby nodes toward itself.
        if (pointer.inside && !drag) {
          const dx = pointer.x - n.x
          const dy = pointer.y - n.y
          const d = Math.hypot(dx, dy)
          if (d > 1 && d < 190) {
            const pull = 0.22 * (1 - d / 190)
            n.vx += (dx / d) * pull
            n.vy += (dy / d) * pull
          }
        }
      })
    })
    .stop()
}

onMounted(() => {
  try {
    setup()

    const io = new IntersectionObserver((entries) => {
      visible = !!entries.at(-1)?.isIntersecting
      syncLoop()
    })
    io.observe(svg.value!)
    const ro = new ResizeObserver(([entry]) => {
      const w = entry?.contentRect.width ?? props.graph.width
      const h = entry?.contentRect.height ?? props.graph.height
      // The viewBox is letterboxed, so the drawn scale is the smaller of the two ratios.
      const k = Math.min(w / props.graph.width, h / props.graph.height)
      svg.value?.style.setProperty('--k', String(Math.max(0.2, k)))
      // Labels keep their screen size while the map scales, so check their room again once they are redrawn.
      requestAnimationFrame(settleLabels)
    })
    ro.observe(svg.value!)
    const onVisibility = () => syncLoop()
    document.addEventListener('visibilitychange', onVisibility)
    observers = [() => io.disconnect(), () => ro.disconnect(), () => document.removeEventListener('visibilitychange', onVisibility)]

    watch(() => props.paused, (paused) => {
      if (paused) snapHome()
      syncLoop()
    })
    syncLoop()
    document.fonts.ready.then(() => requestAnimationFrame(settleLabels))
  } catch (error) {
    emit('fail', error)
  }
})

onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  clearInterval(pulseTimer)
  clearTimeout(pulseClear)
  observers.forEach(off => off())
  sim?.stop()
  onDragEnd()
})
</script>

<template>
  <svg
    ref="svg"
    class="graph"
    :viewBox="`0 0 ${graph.width} ${graph.height}`"
    aria-hidden="true"
    focusable="false"
    @pointermove="onMove"
    @pointerleave="onLeave"
  >
    <g class="edges">
      <line
        v-for="(e, i) in edges"
        :key="e.key"
        :ref="(el) => (lineEls[i] = el as SVGLineElement | null)"
        class="edge"
        :class="edgeClass(e)"
        :x1="e.a.x"
        :y1="e.a.y"
        :x2="e.b.x"
        :y2="e.b.y"
      />
    </g>

    <circle v-if="pulse" :key="pulse.key" class="pulse" :cx="pulse.x" :cy="pulse.y" :r="pulse.r + 4" />

    <g class="nodes">
      <a
        v-for="n in graph.nodes"
        :key="n.id"
        :ref="(el) => { if (el) nodeEls.set(n.id, el as SVGAElement); else nodeEls.delete(n.id) }"
        :href="n.href"
        tabindex="-1"
        draggable="false"
        class="node"
        :class="nodeClass(n)"
        :style="{ '--hop': hops.get(n.id) ?? 0 }"
        :transform="`translate(${n.x} ${n.y})`"
        @pointerenter="emit('hover', n.id)"
        @pointerleave="emit('hover', null)"
        @pointerdown="onDown($event, n)"
        @click="onClick($event, n)"
      >
        <circle class="hit" :r="Math.max(n.r + 10, 20)" />
        <g class="body">
          <circle v-if="n.kind === 'topic'" class="shape shape--hub" :r="n.r" />
          <circle v-else-if="n.kind === 'idea'" class="shape shape--idea" :r="n.r" />
          <rect v-else class="shape shape--cv" :x="-n.r" :y="-n.r" :width="n.r * 2" :height="n.r * 2" />
          <circle v-if="n.id === alwaysLabel[0]" class="fresh" :cx="n.r * 0.85" :cy="-n.r * 0.85" r="3.2" />
        </g>
        <text v-if="showLabel(n)" class="glabel" :data-id="n.id" :class="`glabel--${n.kind}`" v-bind="labelAttrs(n)">{{ n.label }}<tspan v-if="n.kind === 'cv'" class="gcaption" :x="labelAttrs(n).x" dy="1.4em">{{ n.caption }}</tspan></text>
      </a>
    </g>

    <!-- Drawn last so it sits above every node. Units inside .preview-scale are screen pixels. -->
    <g v-if="preview" ref="previewEl" class="preview-anchor" :transform="anchorOf(preview.n, preview.side, preview.n.r)">
      <g class="preview-scale">
        <g :key="preview.n.id" class="preview">
          <g :transform="`translate(${preview.side < 0 ? -box.w : 0} ${-box.h / 2})`">
            <rect class="preview-box" :width="box.w" :height="box.h" />
            <g ref="previewText" :transform="`translate(${14 - box.x} ${12 - box.y})`">
              <text class="pv-caption">{{ preview.caption }}</text>
              <text class="pv-title" y="24">{{ preview.n.label }}</text>
              <text class="pv-blurb" y="46">
                <tspan v-for="(line, i) in preview.lines" :key="i" x="0" :dy="i ? '1.3em' : 0">{{ line }}</tspan>
              </text>
            </g>
          </g>
        </g>
      </g>
    </g>
  </svg>
</template>

<style scoped>
.graph {
  display: block;
  width: 100%;
  /* Fit the first screen: the name, the graph and its caption bar are all visible at once. */
  height: clamp(22rem, calc(100svh - 17.5rem), 46rem);
  overflow: visible;
  --k: 1;
}

.edge {
  stroke: var(--edge);
  stroke-width: 1;
  vector-effect: non-scaling-stroke;
  transition: stroke var(--t-mid) var(--ease-out), opacity var(--t-mid) var(--ease-out);
}
.edge--related { stroke-dasharray: 2 4; }
/* CV-to-area links are secondary: always there, but quieter than the ideas' own links. */
.edge--cv-topic { stroke: var(--line); stroke-width: 1.5; }
.edge.is-lit { stroke: var(--accent); }
.edge.is-dim { opacity: 0.25; }

.node {
  cursor: pointer;
  outline: none;
  text-decoration: none; /* labels are not links to underline: the shapes are the affordance */
  transition: opacity var(--t-mid) var(--ease-out);
}
.node.is-dim {
  opacity: 0.5;
  transition-delay: calc(var(--hop, 1) * 30ms);
}
.hit { fill: transparent; }

.body {
  transform-box: fill-box;
  transform-origin: center;
  transition: transform var(--t-mid) var(--ease-out);
}
.node.is-active .body { transform: scale(1.25); }

.shape { transition: fill var(--t-fast) var(--ease-out), stroke var(--t-fast) var(--ease-out); }
.shape--hub { fill: var(--ink); }
.shape--idea { fill: var(--bg); stroke: var(--ink); stroke-width: 1.5; vector-effect: non-scaling-stroke; }
.shape--cv { fill: var(--muted); }
.node.is-active .shape--hub,
.node.is-active .shape--cv { fill: var(--accent); }
.node.is-active .shape--idea { stroke: var(--accent); }

/* The reduced-motion rule in main.css would let the new font size in one frame late, and settleLabels would measure the old one. */
.glabel, .gcaption { transition-property: none; }
.glabel {
  font: 500 calc(14px / var(--k)) var(--font-ui);
  fill: var(--ink);
  paint-order: stroke;
  stroke: var(--bg);
  stroke-width: calc(5px / var(--k));
  stroke-linejoin: round;
  pointer-events: none;
}
.glabel--topic { font-weight: 600; letter-spacing: -0.005em; }
.glabel--cv { fill: var(--muted); }
.node.is-active .glabel { fill: var(--accent); }
.node.is-dim .glabel { opacity: 0.4; }
.gcaption { font: 400 calc(12px / var(--k)) var(--font-mono); fill: var(--muted); }
/* The newest idea carries the only mark of accent at rest. */
.fresh { fill: var(--accent); }

/* The preview card: drawn at screen size whatever the graph's scale, and grown out of its node. */
.preview-anchor { pointer-events: none; }
.preview-scale { transform: scale(calc(1 / var(--k))); }
.preview { animation: card-in var(--t-mid) var(--ease-out) both; }
@keyframes card-in {
  from { opacity: 0; transform: scale(0.96); }
  to { opacity: 1; transform: none; }
}
.preview-box { fill: var(--bg); stroke: var(--ink); stroke-width: 1; }
.pv-caption { font: 400 11px var(--font-mono); fill: var(--muted); }
.pv-title { font: 600 15px var(--font-ui); fill: var(--ink); }
.pv-blurb { font: italic 400 14px var(--font-body); fill: var(--muted); }
@media (prefers-reduced-motion: reduce) {
  .preview { animation: none; }
}

.pulse {
  fill: none;
  stroke: var(--accent);
  stroke-width: 1;
  vector-effect: non-scaling-stroke;
  transform-box: fill-box;
  transform-origin: center;
  animation: pulse 1.6s var(--ease-out) forwards;
  pointer-events: none;
}
@keyframes pulse {
  from { transform: scale(1); opacity: 0.7; }
  to { transform: scale(2.4); opacity: 0; }
}

@media (forced-colors: active) {
  .shape--hub, .shape--cv { fill: CanvasText; }
  .shape--idea { fill: Canvas; stroke: CanvasText; }
  .edge { stroke: GrayText; }
  .glabel { fill: CanvasText; stroke: Canvas; }
  .preview-box { fill: Canvas; stroke: CanvasText; }
  .gcaption, .pv-caption, .pv-title, .pv-blurb { fill: CanvasText; }
}
</style>
