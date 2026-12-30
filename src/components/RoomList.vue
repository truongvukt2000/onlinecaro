<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { DoorOpen, Eye, RefreshCw } from '@lucide/vue'
import { openRooms, ticket } from '../stores/online'
import { headcount, type Listing } from '../game/lobby'
import { capacity, formatOf } from '../game/swiss'
defineProps<{ busy: boolean }>()
defineEmits<{ join: [code: string]; watch: [code: string] }>()
const rooms = ref<Listing[]>()
const failed = ref(false)
const loading = ref(false)
const seats = (r: Listing) => r.people + r.bots
function formatLabel(r: Listing) {
  const { swiss, final } = formatOf(r.format)
  if (r.final) return 'Chung kết BO' + final
  if (r.round) return 'Vòng ' + r.round + '/' + r.limit + ' · BO' + swiss
  return r.code + ' · BO' + swiss + (swiss === final ? '' : ' / BO' + final)
}
// Rooms that can be entered now come first, the fullest on top.
const rank = (r: Listing) => (ticket(r.code) ? 0 : r.round ? 3 : seats(r) >= capacity ? 2 : 1)
const sorted = computed(() =>
  [...(rooms.value ?? [])].sort((a, b) => rank(a) - rank(b) || seats(b) - seats(a)),
)
async function load() {
  if (loading.value || document.hidden) return
  loading.value = true
  try {
    rooms.value = await openRooms()
    failed.value = false
  } catch {
    failed.value = true
  }
  loading.value = false
}
let timer: number | undefined
onMounted(() => {
  load()
  timer = window.setInterval(load, 10000)
  document.addEventListener('visibilitychange', load)
})
onBeforeUnmount(() => {
  window.clearInterval(timer)
  document.removeEventListener('visibilitychange', load)
})
</script>
<template>
  <aside class="rooms" aria-labelledby="rooms-title">
    <div class="head">
      <h2 id="rooms-title"><DoorOpen />Phòng đang mở</h2>
      <button aria-label="Tải lại danh sách" :disabled="loading" @click="load">
        <RefreshCw />
      </button>
    </div>
    <p v-if="failed" role="status">Chưa tải được danh sách phòng. Sẽ tự thử lại.</p>
    <p v-else-if="!rooms">Đang tìm phòng…</p>
    <p v-else-if="!rooms.length">Chưa có phòng nào. Hãy mở một phòng để mọi người cùng vào.</p>
    <ul v-if="sorted.length">
      <li v-for="r in sorted" :key="r.code">
        <div>
          <strong>{{ r.host ? 'Phòng của ' + r.host : 'Phòng ' + r.code }}</strong>
          <span
            >{{ formatLabel(r) }} · {{ headcount(r.people, r.bots) }} ·
            {{ r.rule === 'five' ? 'Caro 5 quân' : 'Tự do' }} · {{ r.seconds }} giây</span
          >
        </div>
        <div class="room-actions">
          <button v-if="rank(r) < 2" class="on" :disabled="busy" @click="$emit('join', r.code)">
            {{ rank(r) ? 'Vào' : 'Vào lại' }}
          </button>
          <em v-else>{{ r.round ? 'Đang chơi' : 'Đủ chỗ' }}</em>
          <button v-if="rank(r) !== 0" :disabled="busy" @click="$emit('watch', r.code)">
            <Eye />Xem
          </button>
        </div>
      </li>
    </ul>
  </aside>
</template>
<style scoped>
.head,
h2,
li {
  display: flex;
  align-items: center;
  gap: 12px;
}
.head {
  justify-content: space-between;
}
.head button {
  padding: 0 12px;
}
ul {
  list-style: none;
  margin: 8px 0 0;
  padding: 0;
  max-height: 60svh;
  overflow-y: auto;
}
li {
  padding: 12px 0;
  border-bottom: 1px solid var(--line);
}
li:last-child {
  border: 0;
}
li div {
  flex: 1;
  min-width: 0;
}
li .room-actions {
  flex: none;
  display: flex;
  align-items: center;
  gap: 6px;
}
li .room-actions button {
  padding: 0 10px;
  gap: 5px;
}
li strong {
  display: block;
  font-size: 15px;
}
li span {
  font-size: 13px;
  color: var(--muted);
}
li em {
  font-size: 13px;
  color: var(--muted);
}
li button,
li em {
  flex-shrink: 0;
}
@media (max-width: 740px) {
  li .room-actions {
    flex-direction: column;
  }
  li .room-actions button {
    width: 100%;
    min-height: 38px;
  }
  ul {
    max-height: 36svh;
  }
  li {
    padding: 8px 0;
  }
}
</style>
