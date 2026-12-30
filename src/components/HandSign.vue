<script setup lang="ts">
import type { Hand } from '../game/toss'
defineProps<{ hand: Hand }>()
// Fingers are thick round strokes over a palm. Drawing everything once in ink and once
// in fur gives a single outline without tracing it.
const fingers: Record<Hand, string> = {
  rock: 'M37 64V46M53 64V41M69 64V41M85 64V46',
  paper: 'M37 66V30M53 62V18M69 62V20M85 66V32M36 84L15 62',
  scissors: 'M52 62L39 17M68 62L83 17M84 68V60',
}
const creases: Record<Hand, string> = {
  rock: 'M45 48V66M61 46V66M77 48V66M31 67Q61 74 91 67',
  paper: 'M46 74Q58 84 76 78',
  scissors: 'M60 62V68M76 60V70M62 70Q78 76 91 70',
}
const thumb: Partial<Record<Hand, string>> = { rock: 'M42 84L70 79', scissors: 'M42 85L66 77' }
</script>
<template>
  <svg class="hand" viewBox="0 0 122 122" aria-hidden="true">
    <g fill="none" stroke-linecap="round" stroke-linejoin="round">
      <rect x="37" y="92" width="48" height="24" rx="7" fill="currentColor" />
      <rect x="37" y="92" width="48" height="24" rx="7" stroke="#101c36" stroke-width="4" />
      <g stroke="#101c36">
        <path :d="fingers[hand]" stroke-width="21" />
        <rect x="30" y="54" width="62" height="45" rx="16" fill="#101c36" stroke-width="8" />
      </g>
      <g stroke="#fff3dc">
        <path :d="fingers[hand]" stroke-width="13" />
        <rect x="30" y="54" width="62" height="45" rx="16" fill="#fff3dc" stroke="none" />
      </g>
      <path :d="creases[hand]" stroke="#101c36" stroke-width="3.5" />
      <template v-if="thumb[hand]">
        <path :d="thumb[hand]" stroke="#101c36" stroke-width="21" />
        <path :d="thumb[hand]" stroke="#fff3dc" stroke-width="13" />
      </template>
    </g>
  </svg>
</template>
