<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import type { Side } from '../game/engine'
import { beats, handNames, hands, type Hand } from '../game/toss'
import TossTable from './TossTable.vue'
// Two people sharing a device choose in turn: the first hand is hidden, and the device
// is handed over on a separate step so the pointer does not give the choice away.
const props = defineProps<{ mode: 'bot' | 'local' }>()
const emit = defineEmits<{ done: [human: Side] }>()
const shared = props.mode === 'local'
const names = shared ? ['Người 1', 'Người 2'] : ['Bạn', 'Máy']
const first = ref<Hand>(),
  second = ref<Hand>(),
  tied = ref<Hand>(),
  handed = ref(false)
const won = computed(() =>
  first.value && second.value ? (beats(first.value, second.value) ? 0 : 1) : undefined,
)
const passing = computed(() => shared && !!first.value && !handed.value)
let timer: number | undefined
function pick(hand: Hand) {
  if (won.value !== undefined) return
  if (shared && !first.value) {
    first.value = hand
    return
  }
  first.value ??= hand
  second.value = shared ? hand : hands[Math.floor(Math.random() * hands.length)]
  handed.value = false
  tied.value = undefined
  if (first.value === second.value) {
    tied.value = hand
    first.value = second.value = undefined
  } else timer = window.setTimeout(() => emit('done', won.value ? 'O' : 'X'), 2200)
}
onBeforeUnmount(() => window.clearTimeout(timer))
const players = computed<InstanceType<typeof TossTable>['$props']['players']>(() => {
  const open = won.value !== undefined
  return [
    {
      name: names[0]!,
      hand: open ? first.value : first.value ? 'hidden' : tied.value,
      won: won.value === 0,
    },
    {
      name: names[1]!,
      hand: open ? second.value : first.value ? undefined : tied.value,
      won: won.value === 1,
    },
  ]
})
const text = computed(() => {
  if (won.value !== undefined) {
    const [a, b] = won.value ? [second.value!, first.value!] : [first.value!, second.value!]
    return `${handNames[a]} thắng ${handNames[b]}. ${names[won.value]} cầm X, đi trước!`
  }
  if (passing.value) return 'Người 1 đã chọn. Đưa máy cho Người 2.'
  if (first.value) return 'Người 2 chọn kéo, búa hoặc bao.'
  const lead = tied.value ? `Cùng ra ${handNames[tied.value]}, hòa! ` : ''
  if (shared) return lead + 'Người 1 chọn, Người 2 nhìn chỗ khác nhé.'
  return lead ? lead + 'Ra lại nhé.' : 'Chọn kéo, búa hoặc bao. Ai thắng cầm X và đi trước.'
})
</script>
<template>
  <TossTable :players="players" :text="text" :choosing="won === undefined && !passing" @pick="pick">
    <button v-if="passing" class="primary" @click="handed = true">Người 2 đã sẵn sàng</button>
  </TossTable>
</template>
