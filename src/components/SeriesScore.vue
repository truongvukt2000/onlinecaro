<script setup lang="ts">
import { computed, ref, watchPostEffect } from 'vue'
import { Eye, Trophy } from '@lucide/vue'
import { useOnline } from '../stores/online'
import { seat } from '../game/swiss'
defineProps<{ mobile: boolean }>()
const net = useOnline()
const series = computed(() => net.game!.series!)
const choices = ref<HTMLElement>()
watchPostEffect(() => choices.value?.scrollIntoView({ block: 'nearest' }))
// The score stays on the same side even if the loser chooses to change colours.
const players = computed(() => {
  const m = net.game!
  return net
    .room!.players.filter((p) => seat(m, p.id))
    .map((p) => {
      const side = seat(m, p.id)!
      return { id: p.id, name: p.name, side, wins: series.value.wins[side] }
    })
})
</script>
<template>
  <Teleport to="#match-score" :disabled="mobile">
    <section class="series" aria-label="Tỉ số trận đấu">
      <div class="series-head">
        <span :class="{ gold: net.final }"
          ><Trophy v-if="net.final" />{{
            net.final ? 'Chung kết' : 'Vòng ' + net.round + '/' + net.room?.limit
          }}
          · BO{{ series.bestOf }}</span
        >
        <span>Ván {{ series.game }}</span>
      </div>
      <div class="score" aria-live="polite">
        <div v-for="p in players" :key="p.id" class="competitor">
          <div class="name">
            <b :title="p.name"
              ><span v-if="!net.toss || net.toss.until" :class="p.side">{{ p.side }} </span
              >{{ p.name }}</b
            >
            <div class="pips" aria-hidden="true">
              <i v-for="i in (series.bestOf + 1) / 2" :key="i" :class="{ filled: i <= p.wins }" />
            </div>
          </div>
          <strong>{{ p.wins }}</strong>
        </div>
      </div>
    </section>
  </Teleport>
  <div v-if="net.between" class="choice" role="status">
    <template v-if="net.choosing === net.me">
      <p>
        Bạn chọn lượt cho ván {{ series.game + 1 }}. Sau {{ net.duration }} giây, bạn sẽ đi trước.
      </p>
      <div ref="choices" class="row">
        <button
          aria-label="Đi trước"
          class="on"
          :disabled="!net.connected || net.pending"
          @click="net.choose('X')"
        >
          <b class="X">X</b>Đi trước
        </button>
        <button
          aria-label="Đi sau"
          :disabled="!net.connected || net.pending"
          @click="net.choose('O')"
        >
          <b class="O">O</b>Đi sau
        </button>
      </div>
    </template>
    <p v-else-if="net.choosing">
      Chờ {{ net.player(net.choosing) }} chọn lượt cho ván {{ series.game + 1 }} ·
      {{ net.duration }}s
    </p>
    <p v-else>Hòa, giữ nguyên tỉ số. Đổi bên sau {{ net.duration }} giây.</p>
  </div>
  <label v-if="net.watching && net.games.length > 1" class="switch">
    <Eye />
    <select
      aria-label="Chọn bàn để xem"
      :value="net.watchIndex"
      @change="net.showGame(Number(($event.target as HTMLSelectElement).value))"
    >
      <option v-for="(m, i) in net.games" :key="i" :value="i">
        Bàn {{ i + 1 }} · {{ net.player(m.X) }} – {{ net.player(m.O)
        }}{{ m.result ? ' (đã xong)' : '' }}
      </option>
    </select>
  </label>
</template>
<style scoped>
.series,
.choice {
  padding: 10px 14px;
  margin: 4px 0 12px;
  border-radius: 14px;
  background: #0a172b;
  border: 1px solid var(--line);
  font-variant-numeric: tabular-nums;
}
.series-head,
.series-head span,
.switch,
.competitor,
.pips {
  display: flex;
  align-items: center;
  gap: 7px;
}
.series-head {
  justify-content: space-between;
  color: var(--muted);
  font-size: 13px;
  font-weight: 600;
}
.series-head span:first-child,
.switch {
  color: var(--accent);
}
.series-head span.gold {
  color: #ffdc83;
}
.series-head svg {
  width: 15px;
}
.score {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 24px;
  margin-top: 8px;
  position: relative;
}
.score::after {
  content: '–';
  color: #788da9;
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
}
.competitor {
  justify-content: space-between;
}
.competitor:last-child {
  flex-direction: row-reverse;
  text-align: right;
}
.name {
  font-size: 13px;
  overflow-wrap: anywhere;
  min-width: 0;
}
.name span {
  margin-right: 4px;
}
.pips {
  gap: 4px;
  margin-top: 5px;
}
.competitor:last-child .pips {
  flex-direction: row-reverse;
}
.pips i {
  width: 15px;
  height: 4px;
  border-radius: 4px;
  background: #314560;
}
.pips .filled {
  background: #ffcf70;
}
.choice p {
  color: #eef7ff;
  margin: 0;
  font-size: 13px;
  overflow-wrap: anywhere;
}
.choice .row {
  margin-top: 10px;
  scroll-margin-bottom: 12px;
}
.switch {
  margin: 10px 0;
}
.switch select {
  flex: 1;
  min-width: 0;
  padding: 10px;
  background: #132237;
  border: 1px solid var(--line);
  border-radius: 10px;
  font: inherit;
  font-size: 13px;
}
@media (width > 760px) {
  .series {
    margin: 0;
    padding: 6px 16px;
  }
  .score {
    margin-top: 3px;
  }
  .name b {
    display: block;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
}
@media (max-width: 760px) {
  .series,
  .choice {
    padding: 8px 12px;
    margin: 6px 0;
  }
  .score {
    margin-top: 4px;
  }
  .competitor strong {
    font-size: 21px;
  }
}
</style>
