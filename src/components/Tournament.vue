<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Trophy, Copy, ArrowLeft, Users, Radio, LogIn, Plus, Play } from '@lucide/vue'
import { useOnline, directMode } from '../stores/online'
import { table, maxRounds, suggested, tossing, type Match } from '../game/swiss'
import type { Rule } from '../game/engine'
const net = useOnline()
const localHost = location.hostname
const name = ref(''),
  joining = ref(!!net.code),
  code = ref(net.code),
  rule = ref<Rule>('five'),
  seconds = ref(60),
  limit = ref(1)
const rows = computed(() => (net.room ? table(net.room) : []))
const n = computed(() => rows.value.length)
const viewed = ref(net.round)
const page = computed(() => net.room?.rounds[viewed.value - 1])
const invite = computed(() => location.origin + location.pathname + '#' + net.room?.code)
const copied = ref('')
watch(n, () => (limit.value = suggested(n.value)), { immediate: true })
watch(
  () => net.round,
  (v) => (viewed.value = v),
)
function enter() {
  if (joining.value) net.join(name.value, code.value)
  else net.enter({ name: name.value, rule: rule.value, seconds: seconds.value })
}
async function copy() {
  try {
    await navigator.clipboard.writeText(invite.value)
    copied.value = 'Đã chép liên kết'
  } catch {
    copied.value = 'Chọn và sao chép liên kết bên dưới'
  }
}
function outcome(m: Match) {
  if (tossing(m)) return 'Đang oẳn tù tì'
  if (!m.result) return m.moves.length + ' nước'
  if (m.result === 'draw') return 'Hòa'
  return (
    m.result +
    ' thắng' +
    (m.reason === 'time' ? ' · hết giờ' : m.reason === 'resign' ? ' · đầu hàng' : '')
  )
}
</script>
<template>
  <section class="league">
    <aside v-if="!net.room" class="enter">
      <div class="eyebrow"><Trophy /> CARO 3D · ONLINE</div>
      <h1>Giải Thụy Sĩ</h1>
      <p>Mời 2–16 người chơi trên thiết bị riêng. Mọi người đều được đi tiếp sau mỗi vòng.</p>
      <div class="row">
        <button :class="{ on: !joining }" @click="joining = false"><Plus />Tạo phòng</button>
        <button :class="{ on: joining }" @click="joining = true"><LogIn />Vào phòng</button>
      </div>
      <p v-if="directMode">
        Chơi trực tiếp qua WebRTC với người bạn tin tưởng. Chủ phòng cần giữ tab mở. PeerJS hỗ trợ
        kết nối, các bên có thể thấy địa chỉ IP của nhau.
      </p>
      <form @submit.prevent="enter">
        <label
          >Tên của bạn<input
            v-model.trim="name"
            required
            maxlength="20"
            placeholder="Nhập tên hiển thị"
            autocomplete="nickname"
        /></label>
        <label v-if="joining"
          >Mã phòng<input
            v-model.trim="code"
            maxlength="6"
            minlength="6"
            required
            placeholder="6 ký tự"
            style="text-transform: uppercase"
        /></label>
        <template v-else>
          <label
            >Luật chơi<select v-model="rule">
              <option value="five">Caro 5 quân</option>
              <option value="free">Tự do</option>
            </select></label
          >
          <label
            >Thời gian mỗi nước<select v-model="seconds">
              <option v-for="t in [30, 60, 90]" :key="t" :value="t">{{ t }} giây</option>
            </select></label
          >
        </template>
        <button class="primary" :disabled="net.pending">
          {{ net.pending ? 'Đang kết nối…' : joining ? 'Tham gia' : 'Mở phòng' }}
        </button>
      </form>
      <p role="alert" v-if="net.message">{{ net.message }}</p>
      <button class="wide" @click="net.leave"><ArrowLeft />Về menu</button>
    </aside>
    <template v-else>
      <div class="league-head">
        <div>
          <div class="eyebrow"><Radio /> THỤY SĨ · {{ net.room.code }}</div>
          <h1>
            {{
              net.room.finished
                ? 'Kết quả chung cuộc'
                : net.round
                  ? 'Vòng ' + net.round + ' / ' + net.room.limit
                  : 'Phòng chờ'
            }}
          </h1>
          <p>
            {{ net.room.rule === 'five' ? 'Caro 5 quân' : 'Tự do' }} · {{ net.room.seconds }} giây
            mỗi nước · {{ n }} người
          </p>
        </div>
        <button @click="net.leave">
          <ArrowLeft />{{ net.room.finished ? 'Về menu' : 'Rời phòng' }}
        </button>
      </div>
      <p role="alert" v-if="net.message">{{ net.message }}</p>
      <p v-if="net.owner && !net.room.finished">
        Bạn đang làm chủ phòng. Giữ tab mở để mọi người tiếp tục chơi.
      </p>
      <div class="league-grid">
        <aside v-if="!net.round">
          <div class="eyebrow">MÃ MỜI</div>
          <div class="invite">{{ net.room.code }}</div>
          <button class="wide" @click="copy"><Copy />Sao chép liên kết</button>
          <p v-if="copied" role="status">{{ copied }}</p>
          <input
            aria-label="Liên kết mời"
            readonly
            :value="invite"
            @focus="($event.target as HTMLInputElement).select()"
          />
          <p v-if="/^(127\.0\.0\.1|localhost)$/.test(localHost)">
            Liên kết này chỉ dùng trên máy hiện tại. Để mời thiết bị khác, hãy mở game qua địa chỉ
            mạng của máy chủ.
          </p>
          <template v-if="net.host">
            <label v-if="n >= 2"
              >Số vòng<select v-model="limit">
                <option v-for="i in maxRounds(n)" :key="i" :value="i">{{ i }} vòng</option>
              </select></label
            >
            <button
              class="primary"
              :disabled="!net.connected || n < 2 || net.snap?.online.length !== n"
              @click="net.send({ type: 'start', limit })"
            >
              <Play />Bắt đầu giải
            </button>
            <p v-if="n < 2">Cần thêm ít nhất một người chơi.</p>
            <p v-else-if="net.snap?.online.length !== n">
              Đợi người chơi kết nối lại hoặc loại khỏi phòng.
            </p>
          </template>
          <p v-else>Chờ chủ phòng bắt đầu giải.</p>
        </aside>
        <aside v-else>
          <div v-if="net.room.finished" class="champ">
            <Trophy /> Vô địch <strong>{{ rows[0]?.name }}</strong>
          </div>
          <template v-else>
            <p v-if="!net.game">Vòng này bạn nghỉ và được cộng 1 điểm.</p>
            <p v-if="net.room.nextAt">Vòng tiếp theo sau {{ net.duration }} giây</p>
            <p v-else-if="net.game?.result">Đang chờ các bàn khác kết thúc.</p>
          </template>
          <button v-if="net.game" class="primary" @click="net.show = true">
            {{ net.game.result ? 'Xem lại bàn cờ' : 'Trở lại bàn · ' + net.duration + ' giây' }}
          </button>
          <label
            >Lịch đấu<select v-model="viewed">
              <option v-for="i in net.round" :key="i" :value="i">Vòng {{ i }}</option>
            </select></label
          >
          <div class="pair" v-for="(m, i) in page?.games" :key="i">
            <template v-if="tossing(m)">{{ net.player(m.X) }} – {{ net.player(m.O) }}</template>
            <template v-else
              ><b class="X">X</b> {{ net.player(m.X) }} · <b class="O">O</b>
              {{ net.player(m.O) }}</template
            >
            <p>{{ outcome(m) }}</p>
          </div>
          <p v-if="page?.bye">{{ net.player(page.bye) }} nghỉ · +1 điểm</p>
        </aside>
        <aside>
          <h2><Users /> {{ net.round ? 'Bảng xếp hạng' : 'Người chơi' }}</h2>
          <div v-if="!net.round">
            <div v-for="(r, i) in rows" :key="r.id" class="person">
              <i :class="{ live: net.snap?.online.includes(r.id) }"></i>
              <span
                >{{ r.name }}{{ r.id === net.me ? ' (bạn)' : '' }}
                {{ !i ? '· Chủ phòng' : '' }}</span
              >
              <button
                v-if="net.host && i"
                :aria-label="'Loại ' + r.name"
                @click="net.send({ type: 'remove', id: r.id })"
              >
                Loại
              </button>
            </div>
          </div>
          <table v-else>
            <thead>
              <tr>
                <th>#</th>
                <th>Tên</th>
                <th>T/H/B</th>
                <th>BH</th>
                <th>Điểm</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(r, i) in rows" :key="r.id" :class="{ mine: r.id === net.me }">
                <td>{{ i + 1 }}</td>
                <td>{{ r.name }}</td>
                <td>{{ r.w }}/{{ r.d }}/{{ r.l }}</td>
                <td>{{ r.bh }}</td>
                <td>{{ r.points }}</td>
              </tr>
            </tbody>
          </table>
          <p>
            Oẳn tù tì trước mỗi ván, người thắng cầm X và đi trước. Thắng 1 điểm, hòa 0,5 điểm, bại
            0 điểm. Lẻ người thì một người nghỉ và nhận 1 điểm. Hết giờ mỗi nước sẽ thua ván đó.
          </p>
          <p>
            Ưu tiên ghép người gần điểm, tránh gặp lại. Khi bằng điểm, xét tổng điểm đối thủ (BH),
            số trận thắng rồi thứ tự bốc thăm.
          </p>
        </aside>
      </div>
    </template>
  </section>
</template>
<style scoped>
.league {
  width: min(1000px, 94%);
  margin: 0 auto;
  padding: 5vh 0;
  overflow-wrap: anywhere;
}
.enter {
  max-width: 470px;
  margin: auto;
}
.league-head,
.person,
.league h2,
.champ {
  display: flex;
  align-items: center;
  gap: 12px;
}
.league-head {
  justify-content: space-between;
  margin-bottom: 16px;
}
.league-head button {
  flex-shrink: 0;
}
.league h1,
.league h2 {
  margin: 9px 0;
}
.league-grid {
  display: grid;
  grid-template-columns: 2fr 3fr;
  gap: 20px;
  align-items: start;
}
.league-grid aside {
  min-width: 0;
}
.league label {
  font-weight: 600;
  font-size: 14px;
  margin: 18px 0 5px;
  display: block;
}
input,
select {
  display: block;
  width: 100%;
  margin-top: 8px;
  font: inherit;
  color: white;
  border-radius: 10px;
  padding: 12px;
  background: #0a172b;
  border: 1px solid #39506e;
}
input[readonly] {
  font-size: 13px;
  color: #c6d6ff;
}
.invite {
  font-size: 34px;
  font-weight: 700;
  letter-spacing: 6px;
  margin-top: 10px;
}
.person,
.pair {
  border-bottom: 1px solid var(--line);
  padding: 12px 0;
  min-height: 52px;
}
.person span {
  flex: 1;
}
.person button {
  font-size: 12px;
  min-height: 32px;
}
.person i {
  width: 9px;
  height: 9px;
  background: #75849a;
  border-radius: 50%;
}
.person .live {
  background: #54f7b8;
}
.champ {
  color: #ffd174;
  flex-wrap: wrap;
}
.champ strong {
  width: 100%;
}
.pair p {
  margin: 4px 0;
}
table {
  width: 100%;
  font-size: 14px;
  border-collapse: collapse;
}
td,
th {
  text-align: right;
  padding: 11px 4px;
  border-bottom: 1px solid var(--line);
  white-space: nowrap;
}
td:nth-child(2),
th:nth-child(2) {
  text-align: left;
  white-space: normal;
}
.mine {
  color: var(--accent);
  background: #123246;
}
[role='alert'] {
  color: #ffac98;
}
@media (max-width: 740px) {
  .league-grid {
    grid-template-columns: 1fr;
    gap: 12px;
  }
  .league {
    padding: 16px 0;
  }
  .league h1 {
    font-size: 20px;
  }
  table {
    font-size: 12px;
  }
  .league-head {
    gap: 4px;
  }
}
</style>
