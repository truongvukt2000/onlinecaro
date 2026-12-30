<script setup lang="ts">
import { computed } from 'vue'
import { other } from '../game/engine'
import { maxTosses } from '../game/swiss'
import { handNames } from '../game/toss'
import { useOnline } from '../stores/online'
import TossTable from './TossTable.vue'
const net = useOnline()
const toss = computed(() => net.toss!)
const me = computed(() => net.side ?? 'X')
const foe = computed(() => net.label(other(me.value)))
const mine = computed(() => toss.value.picks[me.value])
const theirs = computed(() => toss.value.picks[other(me.value)])
const decided = computed(() => !!toss.value.until)
const players = computed<InstanceType<typeof TossTable>['$props']['players']>(() => {
  // After a draw both hands stay up until either player chooses again.
  const tied = mine.value || toss.value.ready ? undefined : toss.value.tied
  return [
    {
      name: net.watching ? net.label('X') : 'Bạn',
      hand: mine.value ?? tied,
      won: decided.value && me.value === 'X',
    },
    {
      name: foe.value,
      hand: theirs.value ?? (toss.value.ready ? 'hidden' : tied),
      won: decided.value && me.value === 'O',
    },
  ]
})
const text = computed(() => {
  if (!net.connected) return 'Đang kết nối lại…'
  if (net.watching)
    return decided.value ? net.label('X') + ' cầm X, đi trước.' : 'Đang chờ hai người ra tay…'
  const { picks, tied } = toss.value
  if (decided.value) {
    const { X, O } = picks
    const first = me.value === 'X' ? 'Bạn cầm X, đi trước!' : foe.value + ' cầm X, đi trước.'
    if (!X) return 'Không ai ra tay, giữ theo bốc thăm. ' + first
    if (!O) return (me.value === 'O' ? 'Bạn' : foe.value) + ' chưa kịp ra tay. ' + first
    if (X === O) return `Hòa ${maxTosses} lần, giữ theo bốc thăm. ` + first
    return `${handNames[X]} thắng ${handNames[O]}. ` + first
  }
  if (mine.value) return 'Bạn đã ra tay. Chờ ' + foe.value + '…'
  if (tied) return `Cùng ra ${handNames[tied]}, hòa! Ra lại nhé.`
  return 'Chọn kéo, búa hoặc bao. Ai thắng cầm X và đi trước.'
})
</script>
<template>
  <TossTable
    :players="players"
    :text="text"
    :choosing="!net.watching && net.connected && !net.pending && !decided && !mine"
    @pick="net.hand"
  />
</template>
