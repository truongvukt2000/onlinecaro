<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import {
  Trophy,
  Copy,
  ArrowLeft,
  Users,
  Radio,
  LogIn,
  Plus,
  Play,
  Bot,
  Eye,
  RotateCcw,
} from '@lucide/vue'
import { useOnline, directMode, ticket } from '../stores/online'
import {
  capacity,
  standings,
  maxRounds,
  suggested,
  tossing,
  formatOf,
  type Format,
  type Match,
} from '../game/swiss'
import { headcount } from '../game/lobby'
import { levels, type Rule } from '../game/engine'
import RoomList from './RoomList.vue'
import FormatPicker from './FormatPicker.vue'
const net = useOnline()
const localHost = location.hostname
const invited = !!net.code
const name = ref(savedName()),
  joining = ref(!!net.code),
  code = ref(net.code),
  rule = ref<Rule>('five'),
  format = ref<Format>('standard'),
  seconds = ref(60),
  open = ref(true),
  limit = ref(1)
const rows = computed(() => (net.room ? standings(net.room) : []))
const n = computed(() => rows.value.length)
const people = computed(() => rows.value.filter((r) => !r.bot).length)
const nameInput = ref<HTMLInputElement>()
const hint = ref('')
const viewed = ref(net.round)
const page = computed(() => net.room?.rounds[viewed.value - 1])
const invite = computed(() => location.origin + location.pathname + '#' + net.room?.code)
const watchLink = computed(() => location.origin + location.pathname + '#watch/' + net.room?.code)
const copied = ref('')
const manual = ref('')
function formatSummary(key: Format = 'standard', seats = 0, rounds?: number) {
  const { swiss, final } = formatOf(key)
  if (seats === 2) return 'Vào thẳng chung kết BO' + final
  if (swiss === final) return 'BO' + swiss + ' cho cả giải, kể cả chung kết'
  return (rounds ? rounds + ' vòng' : 'Vòng Thụy Sĩ') + ' BO' + swiss + ' · Chung kết BO' + final
}
function changeFormat(value: Format) {
  if (net.host && net.room && !net.round)
    net.send({ type: 'format', format: value, edition: net.room.edition ?? 0 })
}
watch(
  n,
  () => {
    const prior = net.room?.limit
    limit.value = prior && prior <= maxRounds(n.value) ? prior : suggested(n.value)
  },
  { immediate: true },
)
watch(
  () => net.round,
  (v) => {
    viewed.value = v
    copied.value = ''
    manual.value = ''
  },
)
function savedName() {
  try {
    return localStorage.getItem('caro-name') || ''
  } catch {
    return ''
  }
}
function enter() {
  hint.value = ''
  try {
    if (name.value) localStorage.setItem('caro-name', name.value)
  } catch {
    /* asked again next time */
  }
  if (joining.value) net.join(name.value, code.value)
  else
    net.enter({
      name: name.value,
      rule: rule.value,
      format: format.value,
      seconds: seconds.value,
      open: open.value && !directMode,
    })
}
async function quick(room: string) {
  joining.value = true
  code.value = room
  if (name.value || ticket(room)) return enter()
  hint.value = 'Nhập tên của bạn rồi nhấn Tham gia để vào phòng ' + room + '.'
  await nextTick()
  nameInput.value?.focus()
}
async function copy(watch = false) {
  manual.value = ''
  const link = watch ? watchLink.value : invite.value
  try {
    await navigator.clipboard.writeText(link)
    copied.value = watch ? 'Đã chép liên kết cho khán giả' : 'Đã chép liên kết mời'
  } catch {
    copied.value = 'Chọn và sao chép liên kết bên dưới'
    manual.value = link
  }
}
function outcome(m: Match) {
  if (tossing(m)) return 'Đang oẳn tù tì'
  if (m.series?.between)
    return m.series.between.result === 'draw' ? 'Hòa · đổi bên' : 'Đang chọn lượt'
  if (!m.result) return (m.plies ?? m.moves.length) + ' nước'
  if (m.result === 'draw') return 'Hòa'
  return (
    net.player(m[m.result]) +
    ' thắng' +
    (m.reason === 'time'
      ? ' · đối thủ hết giờ'
      : m.reason === 'resign'
        ? ' · đối thủ đầu hàng'
        : '')
  )
}
</script>
<template>
  <section class="league">
    <div v-if="!net.room" class="entry" :class="{ alone: directMode, invited }">
      <aside class="enter">
        <div class="eyebrow"><Trophy /> CARO 3D · ONLINE</div>
        <h1>Giải Thụy Sĩ</h1>
        <p>
          Tối đa 16 người và máy. Hai người dẫn đầu sau các vòng Thụy Sĩ vào chung kết. Phòng 2
          người vào thẳng chung kết.
        </p>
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
              ref="nameInput"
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
            <FormatPicker v-model="format" :disabled="net.pending" />
            <p class="format" aria-live="polite"><Trophy />{{ formatSummary(format) }}</p>
            <label v-if="!directMode" class="check"
              ><input type="checkbox" v-model="open" />Hiện phòng trong danh sách để ai cũng vào
              được</label
            >
          </template>
          <button class="primary" :disabled="net.pending">
            {{ net.pending ? 'Đang kết nối…' : joining ? 'Tham gia' : 'Mở phòng' }}
          </button>
          <button
            v-if="joining"
            type="button"
            class="wide"
            :disabled="net.pending"
            @click="net.join('', code, true)"
          >
            <Eye />Xem với tư cách khán giả
          </button>
        </form>
        <p v-if="hint && !net.message" role="status">{{ hint }}</p>
        <p role="alert" v-if="net.message">{{ net.message }}</p>
        <button class="wide" @click="net.leave"><ArrowLeft />Về menu</button>
      </aside>
      <RoomList
        v-if="!directMode"
        :busy="net.pending"
        @join="quick"
        @watch="net.join('', $event, true)"
      />
    </div>
    <template v-else>
      <div class="league-head">
        <div>
          <div class="eyebrow">
            <Radio /> {{ net.viewer ? 'KHÁN GIẢ' : 'THỤY SĨ' }} · {{ net.room.code }}
          </div>
          <h1>
            {{
              net.room.finished
                ? 'Kết quả chung cuộc'
                : net.final
                  ? 'Chung kết · BO' + net.format.final
                  : net.round
                    ? 'Vòng ' + net.round + ' / ' + net.room.limit
                    : 'Phòng chờ'
            }}
          </h1>
          <p>
            {{ net.room.rule === 'five' ? 'Caro 5 quân' : 'Tự do' }} · {{ net.room.seconds }} giây
            mỗi nước · {{ headcount(people, n - people) }}
            <span v-if="net.snap?.viewers"> · {{ net.snap.viewers }} khán giả</span>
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
          <button v-if="!net.viewer" class="wide" @click="copy()"><Copy />Sao chép liên kết</button>
          <button class="copy-watch" @click="copy(true)"><Eye />Sao chép link xem</button>
          <p v-if="copied" role="status">{{ copied }}</p>
          <input
            aria-label="Liên kết mời"
            readonly
            :value="manual || (net.viewer ? watchLink : invite)"
            @focus="($event.target as HTMLInputElement).select()"
          />
          <p v-if="/^(127\.0\.0\.1|localhost)$/.test(localHost)">
            Liên kết này chỉ dùng trên máy hiện tại. Để mời thiết bị khác, hãy mở game qua địa chỉ
            mạng của máy chủ.
          </p>
          <template v-if="net.host">
            <label v-if="n > 2"
              >Số vòng Thụy Sĩ<select v-model="limit">
                <option v-for="i in maxRounds(n)" :key="i" :value="i">{{ i }} vòng</option>
              </select></label
            >
            <FormatPicker
              :model-value="net.room.format ?? 'standard'"
              :disabled="!net.connected || net.pending"
              @update:model-value="changeFormat"
            />
          </template>
          <p class="format" aria-live="polite">
            <Trophy />{{ formatSummary(net.room.format, n, net.host && n > 2 ? limit : undefined) }}
          </p>
          <template v-if="net.host">
            <button
              class="primary"
              :disabled="!net.connected || net.pending || n < 2 || net.snap?.online.length !== n"
              @click="net.send({ type: 'start', limit })"
            >
              <Play />Bắt đầu giải
            </button>
            <p v-if="n < 2">Mời thêm người hoặc thêm máy để bắt đầu.</p>
            <p v-else-if="net.snap?.online.length !== n">
              Đợi người chơi kết nối lại hoặc loại khỏi phòng.
            </p>
          </template>
          <p v-else>{{ net.viewer ? 'Bạn là khán giả. ' : '' }}Chờ chủ phòng bắt đầu giải.</p>
        </aside>
        <aside v-else>
          <template v-if="net.room.finished">
            <div class="champ">
              <Trophy /> Vô địch <strong>{{ rows[0]?.name }}</strong>
            </div>
            <template v-if="net.host">
              <button
                class="primary"
                :disabled="!net.connected || net.pending"
                @click="net.restart"
              >
                <RotateCcw />Bắt đầu lại
              </button>
              <p>Trở về phòng chờ, giữ mã phòng, người chơi và máy. Điểm sẽ được đặt lại.</p>
            </template>
            <p v-else>Chủ phòng có thể mở lại giải với cùng người chơi.</p>
          </template>
          <template v-else>
            <p v-if="net.viewer || (net.final && !net.mine)"><Eye /> Bạn đang theo dõi giải.</p>
            <p v-else-if="net.resting" class="rest">Vòng này bạn nghỉ và được cộng 1 điểm.</p>
            <p v-if="net.room.nextAt">
              {{ net.nextFinal ? 'Chung kết BO' + net.format.final : 'Vòng tiếp theo' }} sau
              {{ net.duration }} giây
            </p>
            <p v-else-if="net.mine?.result">Bạn đã đấu xong trận của mình.</p>
            <template v-if="net.waitingPlayer">
              <button class="primary" @click="net.showGame(net.liveTable)">
                <Eye />Xem trận khác
              </button>
              <p>
                Chọn bàn bên dưới hoặc chuyển bàn khi đang xem.
                {{ net.round === net.room.limit ? 'Chung kết sẽ tự mở.' : 'Vòng mới sẽ tự mở.' }}
              </p>
            </template>
          </template>
          <button
            v-if="net.mine"
            :class="net.room.finished || net.waitingPlayer ? 'wide' : 'primary'"
            @click="net.showGame()"
          >
            {{
              net.mine.result
                ? 'Xem lại bàn cờ'
                : (net.choosing === net.me ? 'Chọn lượt' : 'Trở lại bàn') +
                  ' · ' +
                  net.duration +
                  ' giây'
            }}
          </button>
          <label
            >Lịch đấu<select v-model="viewed">
              <option v-for="i in net.round" :key="i" :value="i">
                {{
                  net.room.rounds[i - 1]?.final
                    ? 'Chung kết BO' + net.format.final
                    : 'Vòng ' + i + (net.room.edition ? ' · BO' + net.format.swiss : '')
                }}
              </option>
            </select></label
          >
          <div class="pair" v-for="(m, i) in page?.games" :key="i">
            <div class="pair-score">
              <span>{{ net.player(m.X) }}</span>
              <b>{{ m.series ? m.series.wins.X + ' – ' + m.series.wins.O : '·' }}</b>
              <span>{{ net.player(m.O) }}</span>
            </div>
            <p>{{ m.series && !m.result ? 'Ván ' + m.series.game + ' · ' : '' }}{{ outcome(m) }}</p>
            <button
              class="watch"
              v-if="net.canWatch && viewed === net.round && net.mine !== m"
              @click="net.showGame(i)"
            >
              <Eye />Xem bàn {{ i + 1 }}
            </button>
          </div>
          <p v-if="page?.bye">{{ net.player(page.bye) }} nghỉ · +1 điểm</p>
          <button v-if="!net.room.finished" class="copy-watch" @click="copy(true)">
            <Eye />Sao chép link xem
          </button>
          <p v-if="copied" role="status">{{ copied }}</p>
          <input
            v-if="manual"
            aria-label="Liên kết xem"
            readonly
            :value="manual"
            @focus="($event.target as HTMLInputElement).select()"
          />
        </aside>
        <aside>
          <h2><Users /> {{ net.round ? 'Bảng xếp hạng' : 'Người chơi' }}</h2>
          <div v-if="!net.round">
            <div v-for="(r, i) in rows" :key="r.id" class="person">
              <Bot v-if="r.bot" />
              <i v-else :class="{ live: net.snap?.online.includes(r.id) }"></i>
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
            <template v-if="net.host">
              <h3 id="add-bot">Thêm máy</h3>
              <div class="row" role="group" aria-labelledby="add-bot">
                <button
                  v-for="(label, level) in levels"
                  :key="level"
                  :disabled="!net.connected || n >= capacity"
                  @click="net.send({ type: 'bot', level })"
                >
                  <Bot />{{ label }}
                </button>
              </div>
            </template>
          </div>
          <table v-else-if="net.final && n === 2">
            <thead>
              <tr>
                <th>#</th>
                <th>Chung kết</th>
                <th>Ván thắng</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(r, i) in rows" :key="r.id" :class="{ mine: r.id === net.me }">
                <td>{{ net.room.finished ? i + 1 : '–' }}</td>
                <td>{{ r.name }}</td>
                <td>{{ net.games[0]?.series?.wins[net.games[0].X === r.id ? 'X' : 'O'] }}</td>
              </tr>
            </tbody>
          </table>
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
                <td>{{ r.name }} <Bot v-if="r.bot" aria-label="Máy" /></td>
                <td>{{ r.w }}/{{ r.d }}/{{ r.l }}</td>
                <td>{{ r.bh }}</td>
                <td>{{ r.points }}</td>
              </tr>
            </tbody>
          </table>
          <p v-if="net.final && n > 2">
            Điểm và BH chỉ tính các vòng Thụy Sĩ. Trận chung kết quyết định hạng nhất và nhì.
          </p>
          <p v-else-if="n !== 2">
            Thắng trận BO{{ net.format.swiss }} hoặc nghỉ được 1 điểm. Khi bằng điểm, xét tổng điểm
            đối thủ (BH), số trận thắng rồi thứ tự bốc thăm. Hai người đứng đầu đấu chung kết BO{{
              net.format.final
            }}.
          </p>
          <p>
            <template v-if="net.format.final === 1">BO1 chỉ cần thắng 1 ván.</template>
            <template v-else-if="net.format.final === 3">BO3 cần thắng 2 ván.</template>
            <template v-else>{{
              n === 2 ? 'BO5 cần thắng 3 ván.' : 'BO3 cần thắng 2 ván, BO5 cần thắng 3 ván.'
            }}</template>
            Oẳn tù tì ở ván đầu.
            <template v-if="net.format.final !== 1"
              >Bên thua chọn đi trước hoặc sau nếu còn ván tiếp theo.</template
            >
            Hòa thì đổi bên và đánh lại.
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
.entry {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 20px;
  align-items: start;
}
.entry.alone {
  grid-template-columns: minmax(0, 470px);
  justify-content: center;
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
.league .check {
  display: flex;
  align-items: center;
  gap: 10px;
}
.check input {
  width: 20px;
  height: 20px;
  flex-shrink: 0;
  margin: 0;
  accent-color: var(--accent);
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
.copy-watch {
  width: fit-content;
  max-width: 100%;
  min-height: 36px;
  margin: 10px auto 0;
  padding: 0 12px;
  gap: 6px;
  border-radius: 9px;
  font-size: 13px;
}
.copy-watch svg {
  width: 16px;
  height: 16px;
}
@media (pointer: coarse) {
  .copy-watch {
    min-height: 40px;
  }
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
.person > svg {
  width: 17px;
  color: var(--accent);
  margin: 0 -4px;
}
td svg {
  width: 15px;
  height: 15px;
  vertical-align: -2px;
  color: var(--accent);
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
.format,
.pair-score {
  display: flex;
  align-items: center;
  gap: 8px;
}
.format {
  color: #ffdc83;
  font-size: 13px;
  margin: 10px 0 0;
}
.format svg {
  flex: none;
  width: 16px;
  height: 16px;
}
.rest {
  font-weight: 600;
  font-size: 16px;
  margin: 0;
  color: #ffdc83;
}
.pair-score span {
  min-width: 0;
  flex: 1;
}
.pair-score span:last-child {
  text-align: right;
}
.pair-score b {
  color: var(--accent);
  font-variant-numeric: tabular-nums;
}
.watch {
  width: 100%;
  color: var(--accent);
  margin-top: 8px;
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
  .entry,
  .entry.alone,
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
  .league h2 {
    font-size: 18px;
  }
  .league aside {
    width: 100%;
  }
  /* Quick entry comes first, except for someone who followed an invitation. */
  .entry:not(.invited) .rooms {
    order: -1;
  }
  table {
    font-size: 12px;
  }
  .league-head {
    gap: 4px;
  }
}
</style>
