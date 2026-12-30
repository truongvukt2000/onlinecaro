<script setup lang="ts">
import { handNames, hands, type Hand } from '../game/toss'
import HandSign from './HandSign.vue'
// One player's side of the table. "hidden" means chosen, but not shown yet.
type Shown = { name: string; hand?: Hand | 'hidden'; won?: boolean }
defineProps<{ players: [Shown, Shown]; text: string; choosing: boolean }>()
defineEmits<{ pick: [hand: Hand] }>()
</script>
<template>
  <section class="toss" aria-label="Oẳn tù tì">
    <div class="duel">
      <template v-for="(p, i) in players" :key="i">
        <span v-if="i" class="versus">VS</span>
        <figure :class="{ won: p.won, lost: players[1 - i]!.won }">
          <div class="card" :class="{ filled: p.hand }">
            <HandSign v-if="p.hand && p.hand !== 'hidden'" :key="p.hand" :hand="p.hand" />
            <b v-else>{{ p.hand ? '?' : '…' }}</b>
          </div>
          <figcaption>
            {{ p.name }}
            <small>{{ p.hand === 'hidden' ? 'Đã chọn' : p.hand ? handNames[p.hand] : '' }}</small>
          </figcaption>
        </figure>
      </template>
    </div>
    <p class="say" role="status">{{ text }}</p>
    <div v-if="choosing" class="row picks">
      <button v-for="h in hands" :key="h" @click="$emit('pick', h)">
        <HandSign :hand="h" />{{ handNames[h] }}
      </button>
    </div>
    <slot />
  </section>
</template>
<style scoped>
.toss {
  width: min(94%, 560px);
  margin: auto;
}
.duel {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 14px;
}
figure {
  margin: 0;
  min-width: 0;
  color: var(--accent);
}
figure:last-child {
  color: #ff8075;
}
.card {
  aspect-ratio: 1;
  max-height: 32svh;
  margin: auto;
  display: grid;
  place-items: center;
  border: 2px dashed #46607f;
  border-radius: 26px;
  background: #0e1b30;
  transition:
    opacity 0.2s,
    border-color 0.2s;
}
.card.filled {
  border-style: solid;
  background: radial-gradient(ellipse at 50% 38%, #2a4661, #152238 75%);
}
.card b {
  font-size: 64px;
  line-height: 1;
}
.card .hand {
  width: 74%;
  height: auto;
  animation: pop 0.3s cubic-bezier(0.3, 1.6, 0.6, 1);
}
.won .card {
  border-color: #ffd174;
  box-shadow: 0 0 34px #ffd17440;
}
.lost .card {
  opacity: 0.5;
}
figcaption {
  margin-top: 10px;
  font-weight: 700;
  overflow-wrap: anywhere;
}
figcaption small {
  display: block;
  float: none;
  min-height: 1.4em;
}
.versus {
  font-weight: 700;
  color: var(--muted);
}
.say {
  font-size: 17px;
  font-weight: 600;
  color: #f4faff;
  min-height: 3.3em;
  margin: 14px 0 8px;
}
.picks button {
  flex-direction: column;
  gap: 4px;
  padding: 12px 6px;
  font-size: 16px;
  color: #f4faff;
}
.picks .hand {
  width: 76px;
  height: auto;
  color: var(--accent);
  transition: transform 0.16s;
}
.picks button:hover .hand {
  transform: translateY(-4px) rotate(-4deg);
}
@keyframes pop {
  from {
    transform: scale(0.4) rotate(-16deg);
  }
}
@media (max-width: 760px) {
  .card {
    max-height: 21svh;
    border-radius: 18px;
  }
  .card b {
    font-size: 46px;
  }
  .say {
    font-size: 15px;
    margin: 8px 0;
  }
  .picks .hand {
    width: 62px;
  }
}
</style>
