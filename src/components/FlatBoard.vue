<script setup lang="ts">
import type { Position } from '../game/engine'
defineProps<{ p: Position; hidden: number[]; last?: number; selected?: number; locked: boolean }>()
defineEmits<{ pick: [i: number]; keyboard: [i: number] }>()
function key(e: KeyboardEvent, i: number) {
  const d: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -15, ArrowDown: 15 }
  const n = d[e.key]
  if (!n) return
  e.preventDefault()
  if ((n === 1 && i % 15 === 14) || (n === -1 && i % 15 === 0)) return
  const el = e.target as HTMLElement
  ;(el.parentElement?.children[i + n] as HTMLElement)?.focus()
}
</script>
<template>
  <div class="flat" :class="{ locked }">
    <button
      v-for="(s, i) in p.board"
      :key="i"
      :aria-label="
        'Hàng ' + (1 + Math.floor(i / 15)) + ', cột ' + ((i % 15) + 1) + (s ? ' ' + s : '')
      "
      :aria-disabled="locked || !!s"
      :class="[{ last: i === last, selected: selected === i, win: p.lines.flat().includes(i) }, s]"
      @keydown="key($event, i)"
      @click="!locked && !s && ($event.detail === 0 ? $emit('keyboard', i) : $emit('pick', i))"
    >
      <span v-if="s" :style="{ visibility: hidden.includes(i) ? 'hidden' : 'visible' }">{{
        s
      }}</span><span v-else-if="selected === i" :class="p.turn">{{ p.turn }}</span>
    </button>
  </div>
</template>
<style scoped>
.flat {
  width: 94%;
  aspect-ratio: 1;
  display: grid;
  grid-template: repeat(15, 1fr) / repeat(15, 1fr);
  background: #c6baa5;
  gap: 1px;
  border: 6px solid #f5e8d0;
  border-radius: 12px;
  box-shadow: 0 6px #ae977b;
  container-type: inline-size;
}
.flat button {
  background: #fff4de;
  border: 0;
  padding: 0;
  color: #01cdea;
  border-radius: 0;
  font-size: 5cqw;
  line-height: 1;
  -webkit-text-stroke: 0.22cqw #005978;
  font-weight: 800;
}
.flat .O {
  color: #ff735f;
  -webkit-text-stroke-color: #8a332a;
}
.flat button:focus-visible {
  outline: 3px solid #0068b8;
  z-index: 1;
}
.flat:not(.locked) button[aria-disabled='false']:hover,
.flat .selected {
  background: #8ceafa;
}
.flat .last {
  box-shadow: inset 0 0 0 2px #33435b;
}
.flat .win {
  background: #ffd463;
}
span {
  display: block;
  animation: place 0.2s;
}
@keyframes place {
  from {
    transform: scale(0.55);
    opacity: 0.4;
  }
}
</style>
