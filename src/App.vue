<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import {
  Trophy,
  Volume2,
  VolumeX,
  ArrowRight,
  Bot,
  Users,
  RotateCcw,
  Undo2,
  House,
  Box,
  Grid2x2,
  Scan,
  ZoomIn,
  ZoomOut,
  CircleHelp,
  Settings2,
  X,
  MousePointer2,
  Eye,
} from '@lucide/vue'
import { useOnline } from './stores/online'
import Tournament from './components/Tournament.vue'
import { useGame } from './stores/game'
import Mascot from './components/Mascot.vue'
import FlatBoard from './components/FlatBoard.vue'
import Board3D from './components/Board3D.vue'
import HandSign from './components/HandSign.vue'
import SoloToss from './components/SoloToss.vue'
import OnlineToss from './components/OnlineToss.vue'
import SeriesScore from './components/SeriesScore.vue'
import MatchChat from './components/MatchChat.vue'
import { hands } from './game/toss'
import { empty, levels, valid, type Side } from './game/engine'
import './style.css'
import './mascots.css'
import { useSound } from './sound'
const g = useGame(),
  draft = reactive({ ...g.config })
const net = useOnline()
const match = reactive({
  get active() {
    return net.active || g.active
  },
  get history() {
    return net.active ? net.history : g.history
  },
  get position() {
    return net.active ? net.position : g.position
  },
  get phase() {
    return net.active ? net.phase : g.phase
  },
  put(i: number) {
    if (net.active) net.put(i)
    else g.put(i)
  },
})
const { enabled, unlock, toggle, voices } = useSound(match)
const narrow = matchMedia('(max-width: 760px)')
const mobile = ref(narrow.matches)
function updateLayout() {
  mobile.value = narrow.matches
}
narrow.addEventListener('change', updateLayout)
onBeforeUnmount(() => narrow.removeEventListener('change', updateLayout))
const touch = matchMedia('(pointer:coarse)').matches
const flat = ref(false),
  top = ref(touch || innerWidth < 700),
  reset = ref(0),
  zoom = ref(false),
  failed = ref(false)
const dialog = ref<HTMLDialogElement>(),
  help = ref(false)
const selected = ref<number>()
const solo = ref(false)
const sample = empty()
;[95, 96, 97, 98, 110, 125, 81, 128, 143, 65, 112, 127, 142, 113, 99, 84, 114].forEach(
  (i, n) => (sample.board[i] = n % 2 ? 'O' : 'X'),
)
const p = computed(() => (match.active ? match.position : sample))
const locked = computed(() => match.phase !== 'playing')
const last = computed(() => match.history.at(-1))
const winner = computed(() =>
  net.active
    ? (net.game?.result ?? net.between?.result)
    : p.value.lines.length
      ? last.value?.side
      : undefined,
)

function playerStatus(side: Side) {
  if (match.phase === 'ended') return winner.value === side ? 'Thắng!' : ''
  if (net.game && side !== net.side && !net.snap?.online.includes(net.game[side])) return 'Mất mạng'
  if (p.value.turn !== side) return 'Chờ lượt'
  return match.phase === 'thinking' ? 'Đang nghĩ…' : 'Đến lượt'
}
function clearSelection() {
  selected.value = undefined
}
// An idle player can be far down a list of tables on a phone when their own
// match starts. Bring the toss and its countdown into view immediately.
watch([() => net.round, () => net.active], () => {
  if (net.active) window.scrollTo(0, 0)
})
watch(
  [() => net.active, () => net.round, () => net.watchIndex, () => net.game?.series?.game],
  () => {
    zoom.value = false
  },
)
watch(
  [
    () => g.revision,
    () => match.active,
    () => net.round,
    () => net.watchIndex,
    () => net.game?.series?.game,
    () => net.history.length,
    () => net.connected,
    locked,
    flat,
    top,
    zoom,
    reset,
  ],
  clearSelection,
)
const rule = computed(() => net.room?.rule ?? (g.active ? g.config.rule : draft.rule))
function result() {
  const s = last.value?.side
  if (!p.value.lines.length) return 'Hòa'
  return g.config.mode === 'local'
    ? s + ' thắng'
    : (s === g.config.human ? 'Bạn' : 'Máy') + ' thắng (' + s + ')'
}
const onlineStatus = computed(() => {
  const m = net.game
  if (!m) return ''
  const end = net.between ?? m
  if (end.result)
    return end.result === 'draw'
      ? 'Hòa'
      : (net.watching
          ? net.label(end.result) + ' thắng'
          : net.side === end.result
            ? 'Bạn thắng'
            : 'Bạn thua') + (m.series ? (m.result ? ' trận' : ' ván ' + m.series.game) : '')
  if (!net.connected) return 'Đang kết nối lại…'
  if (net.toss) return 'Oẳn tù tì'
  if (net.watching) return 'Lượt ' + net.label(p.value.turn)
  return p.value.turn === net.side ? 'Lượt bạn' : 'Lượt đối thủ'
})
const turnTimer = computed(() =>
  net.active && net.connected && net.phase !== 'ended' && !net.toss?.until
    ? ' · ' + net.duration + 's'
    : '',
)
const endReason = computed(() => {
  const end = net.between ?? net.game
  if (!end?.result || end.result === 'draw' || (end.reason !== 'time' && end.reason !== 'resign'))
    return ''
  const loser = end.result === 'X' ? 'O' : 'X'
  return (
    (net.side === loser ? 'Bạn' : net.label(loser)) +
    (end.reason === 'time' ? ' đã hết giờ.' : ' đã đầu hàng.')
  )
})
const deciding = computed(() => net.active && !!net.toss && !net.toss.until)
const status = computed(() =>
  net.active
    ? onlineStatus.value
    : match.phase === 'thinking'
      ? 'Máy đang suy nghĩ…'
      : p.value.done
        ? result()
        : 'Lượt ' + p.value.turn,
)
function fail() {
  flat.value = true
  failed.value = true
}
function pick(i: number) {
  if (locked.value || !valid(p.value.board, i)) return
  if (touch) selected.value = i
  else match.put(i)
}
function open(info: boolean) {
  help.value = info
  dialog.value?.showModal()
}
function start() {
  if (match.history.length && !match.position.done && !confirm('Bỏ ván đang chơi và bắt đầu lại?'))
    return
  zoom.value = false
  if (draft.toss) {
    // The previous game stays saved until the toss is decided.
    g.menu()
    solo.value = true
  } else begin(draft.mode === 'local' ? 'X' : draft.human)
}
function begin(human: Side) {
  solo.value = false
  g.start({ ...draft, human })
}
function choose(toss: boolean, human: Side = 'X') {
  draft.toss = toss
  draft.human = human
}
function view(above: boolean) {
  flat.value = false
  top.value = above
  home()
}
function home() {
  reset.value++
  zoom.value = false
}
function resume() {
  Object.assign(draft, g.config)
  g.resume()
}
function menu() {
  solo.value = false
  g.menu()
  zoom.value = false
  dialog.value?.close()
}
function goHome() {
  if (net.open) net.leave()
  else menu()
}
</script>
<template>
  <div
    @keydown.esc="clearSelection"
    @pointerdown.capture="unlock"
    @keydown.capture="unlock"
    @click.capture="unlock"
  >
    <header :class="{ 'in-match': net.active }">
      <button
        class="brand"
        aria-label="Caro 3D · Về trang chủ"
        title="Về trang chủ"
        @click="goHome"
      >
        <span class="logo"><b>×</b><i></i><i></i><b>×</b></span
        >Caro <em>3D</em>
      </button>
      <div v-if="net.active" class="match-bar">
        <div id="match-score"></div>
        <div id="match-ranking"></div>
      </div>
      <nav>
        <span id="chat-launch"></span>
        <button :aria-label="enabled ? 'Tắt âm thanh' : 'Bật âm thanh'" @click="toggle">
          <Volume2 v-if="enabled" /><VolumeX v-else /></button
        ><button aria-label="Hướng dẫn" title="Hướng dẫn" @click="open(true)">
          <CircleHelp /><span>Hướng dẫn</span>
        </button>
        <button aria-label="Cài đặt" @click="open(false)"><Settings2 /></button>
      </nav>
    </header>
    <Tournament v-if="net.open && !net.active" />
    <main v-else :class="{ playing: match.active || solo, online: net.active }">
      <section class="arena">
        <div v-if="match.active" class="mini">
          {{ status }}{{ turnTimer }}{{ net.toss ? '' : ' · ' + match.history.length + ' nước' }}
        </div>
        <SoloToss v-if="solo" :mode="draft.mode" @done="begin" />
        <OnlineToss v-else-if="net.active && net.toss" />
        <template v-else>
          <div class="viewport" :class="{ zoom }">
            <div class="surface">
              <FlatBoard
                v-if="flat"
                @keyboard="match.put"
                :p="p"
                :selected="selected"
                :locked="locked"
                :last="match.active ? last?.i : undefined"
                @pick="pick"
              />
              <Board3D
                v-else
                :p="p"
                :top="top"
                :pan="zoom && touch"
                :reset="reset"
                :selected="selected"
                :locked="locked"
                :last="match.active ? last?.i : undefined"
                @pick="pick"
                @fail="fail"
              />
            </div>
          </div>
          <div class="tools">
            <button v-if="!failed" :class="{ on: !flat && !top }" @click="view(false)">
              <Box />Nghiêng
            </button>
            <button v-if="!failed" :class="{ on: !flat && top }" @click="view(true)">
              <Scan />Trên cao
            </button>
            <button :class="{ on: flat }" @click="flat = true"><Grid2x2 />2D</button>
            <button
              v-if="!flat"
              aria-label="Khôi phục camera"
              title="Khôi phục camera"
              @click="home"
            >
              <RotateCcw />
            </button>
            <button :aria-label="zoom ? 'Thu nhỏ' : 'Phóng to'" @click="zoom = !zoom">
              <ZoomOut v-if="zoom" /><ZoomIn v-else />
            </button>
          </div>
          <p v-if="failed">Đã chuyển sang 2D vì WebGL không khả dụng.</p>
          <p v-else-if="!flat && !top && !zoom" class="tip"><MousePointer2 />Kéo để xoay bàn cờ</p>
        </template>
      </section>
      <aside>
        <template v-if="solo">
          <div class="eyebrow">{{ rule === 'five' ? 'CARO 5 QUÂN' : 'TỰ DO' }}</div>
          <h1>Oẳn tù tì</h1>
          <p>Kéo thắng Bao, Bao thắng Búa, Búa thắng Kéo. Người thắng cầm X và đi trước.</p>
          <button class="wide" @click="solo = false"><House />Về menu</button>
        </template>
        <template v-else-if="!match.active">
          <div class="eyebrow"><span></span> BÀN CỜ 15 × 15</div>
          <h1>Thiết lập ván</h1>
          <button v-if="net.returnCode" class="wide on" @click="net.join('', net.returnCode)">
            Vào lại phòng {{ net.returnCode }}<ArrowRight />
          </button>
          <button class="wide tournament" @click="net.open = true">
            <Trophy />Giải Thụy Sĩ online<ArrowRight />
          </button>
          <h3>Chế độ chơi</h3>
          <div class="row modes">
            <button :class="{ on: draft.mode === 'bot' }" @click="draft.mode = 'bot'">
              <Bot />Đấu với máy</button
            ><button :class="{ on: draft.mode === 'local' }" @click="draft.mode = 'local'">
              <Users />Hai người
            </button>
          </div>
          <template v-if="draft.mode === 'bot'">
            <h3>Độ khó</h3>
            <div class="row">
              <button
                v-for="(name, k) in levels"
                :key="k"
                :class="{ on: draft.level === k }"
                @click="draft.level = k"
              >
                {{ name }}
              </button>
            </div></template
          >
          <h3>
            Ai đi trước
            <small>{{
              draft.toss
                ? 'Thắng thì cầm X, đi trước'
                : draft.mode === 'local'
                  ? 'Người 1 cầm X'
                  : draft.human === 'X'
                    ? 'Bạn cầm X, đi trước'
                    : 'Máy cầm X, đi trước'
            }}</small>
          </h3>
          <div class="row choose">
            <button class="draw" :class="{ on: draft.toss }" @click="choose(true)">
              <span><HandSign v-for="h in hands" :key="h" :hand="h" /></span>Oẳn tù tì
            </button>
            <template v-if="draft.mode === 'bot'">
              <button
                v-for="s in ['X', 'O'] as const"
                :key="s"
                :class="{ on: !draft.toss && draft.human === s }"
                @click="choose(false, s)"
              >
                <Mascot :side="s" :active="!draft.toss && draft.human === s" /><strong :class="s">{{
                  s
                }}</strong>
              </button>
            </template>
            <button v-else :class="{ on: !draft.toss }" @click="choose(false)">
              <Mascot side="X" :active="!draft.toss" />Người 1
            </button>
          </div>
          <h3>Luật chơi</h3>
          <div class="row">
            <button :class="{ on: rule === 'five' }" @click="draft.rule = 'five'">
              Caro 5 quân</button
            ><button :class="{ on: rule === 'free' }" @click="draft.rule = 'free'">Tự do</button>
          </div>
          <p>
            {{
              rule === 'five'
                ? 'Đúng 5 quân liên tiếp, không bị chặn cả hai đầu. Mép bàn không tính là chặn.'
                : 'Từ 5 quân liên tiếp trở lên, kể cả khi bị chặn cả hai đầu.'
            }}
          </p>
          <button class="primary" @click="start">Bắt đầu chơi <ArrowRight /></button>
          <button v-if="g.saved" class="wide" @click="resume">Tiếp tục ván</button>
        </template>
        <template v-else>
          <div class="eyebrow">
            {{ rule === 'five' ? 'CARO 5 QUÂN' : 'TỰ DO' }} · {{ match.history.length }} NƯỚC
          </div>
          <div id="turn-line">
            <h1 aria-live="polite" :class="{ 'watch-turn': net.watching && turnTimer }">
              <span :title="net.watching ? status : undefined">{{ status }}</span>{{ turnTimer }}
            </h1>
          </div>
          <p v-if="net.active && endReason" class="end-reason">{{ endReason }}</p>
          <p v-if="net.active" class="identity">
            {{
              net.viewer
                ? 'Khán giả · '
                : net.watching
                  ? 'Đang xem · '
                  : net.host
                    ? 'Chủ phòng · '
                    : ''
            }}{{ deciding || net.watching ? '' : 'Bạn cầm ' + net.side + ' · ' }}Phòng
            {{ net.room?.code }}
            <span v-if="net.snap?.viewers"> · {{ net.snap.viewers }} khán giả</span>
            <span v-if="!net.game?.series"> · Vòng {{ net.round }}/{{ net.room?.limit }}</span>
          </p>
          <SeriesScore v-if="net.active && net.game?.series" :mobile="mobile" />
          <button
            v-if="net.active && net.game?.result && net.liveTable >= 0"
            class="primary watch-live"
            @click="net.showGame(net.liveTable)"
          >
            <Eye />Xem trận khác
          </button>
          <p
            v-if="net.watching && !net.viewer && !net.final && !net.room?.nextAt"
            class="prompt watch-note"
          >
            {{ net.resting ? 'Bạn nghỉ vòng này (+1 điểm).' : 'Bạn đã đấu xong.' }}
            {{ net.round === net.room?.limit ? 'Chung kết sẽ tự mở.' : 'Vòng mới sẽ tự mở.' }}
          </p>
          <p v-if="deciding">
            {{
              net.watching
                ? 'Lựa chọn chỉ hiện khi hai người đã ra tay hoặc hết giờ.'
                : 'Kéo thắng Bao, Bao thắng Búa, Búa thắng Kéo. Hết giờ mà chưa chọn thì đối thủ đi trước.'
            }}
          </p>
          <div v-else class="row players">
            <div
              v-for="s in ['X', 'O'] as const"
              :key="s"
              :class="[s, { on: match.phase !== 'ended' && p.turn === s }]"
              :aria-current="match.phase !== 'ended' && p.turn === s ? 'true' : undefined"
            >
              <Mascot
                :side="s"
                :active="match.phase !== 'ended' && p.turn === s"
                :won="winner === s"
              />
              <span :title="net.active ? net.label(s) : undefined"
                ><b :class="s">{{ s }}</b>
                {{
                  net.active
                    ? net.label(s)
                    : g.config.mode === 'local'
                      ? 'Người ' + (s === g.config.human ? 1 : 2)
                      : g.config.human === s
                        ? 'Bạn'
                        : 'Máy · ' + levels[g.config.level]
                }}</span
              >
              <small v-if="playerStatus(s)">{{ playerStatus(s) }}</small>
            </div>
          </div>
          <p v-if="net.active && net.message" role="alert">{{ net.message }}</p>
          <button
            v-if="touch && !p.done && (!net.active || net.phase === 'playing')"
            class="primary"
            :disabled="locked || selected === undefined"
            @click="selected !== undefined && match.put(selected)"
          >
            Đặt quân {{ p.turn }}
          </button>
          <template v-if="net.active">
            <p v-if="net.room?.nextAt" class="prompt">
              {{ net.nextFinal ? 'Chung kết BO' + net.format.final : 'Vòng tiếp theo' }} sau
              {{ net.duration }} giây
            </p>
            <div class="row actions">
              <Teleport defer to="#turn-line" :disabled="mobile">
                <button
                  v-if="!net.watching && !net.game?.result && !net.between"
                  :disabled="!net.connected || net.pending"
                  @click="net.resign"
                >
                  Đầu hàng
                </button>
                <button v-if="net.viewer" @click="net.leave"><House />Rời phòng</button>
                <button v-if="net.watching && net.mine" @click="net.showGame()">
                  <Undo2 />Về bàn của tôi
                </button>
              </Teleport>
              <Teleport to="#match-ranking" :disabled="mobile">
                <button class="tournament" @click="net.show = false">
                  <Trophy />{{ net.room?.finished ? 'Kết quả giải' : 'Xếp hạng' }}
                </button>
              </Teleport>
            </div>
            <MatchChat :key="net.chat.channel" :mobile="mobile" :voices="voices" />
          </template>
          <template v-else>
            <button v-if="p.done" class="primary" @click="start">Chơi lại <RotateCcw /></button>
            <div class="row actions">
              <button :disabled="g.back < 0" @click="g.undo"><Undo2 />Hoàn tác</button
              ><button v-if="!p.done" @click="start"><RotateCcw />Ván mới</button>
            </div>
            <button class="wide" @click="menu"><House />Về menu</button></template
          >
        </template>
        <p v-if="!net.open && g.warning" role="alert">{{ g.warning }}</p>
        <p v-if="g.active && g.botWarning" role="status">{{ g.botWarning }}</p>
      </aside>
    </main>
    <dialog ref="dialog">
      <button class="close" aria-label="Đóng" @click="dialog?.close()"><X /></button>
      <template v-if="help"
        ><h2>Hướng dẫn</h2>
        <p>
          Oẳn tù tì để chọn người đi trước: Kéo thắng Bao, Bao thắng Búa, Búa thắng Kéo. Người thắng
          cầm X và đi trước.
        </p>
        <p>Đặt quân vào ô trống để nối hàng ngang, dọc hoặc chéo.</p>
        <p>
          Giải online mặc định đấu BO3 ở vòng Thụy Sĩ và BO5 ở chung kết. Chủ phòng có thể chọn BO1
          hoặc BO3 cho cả giải. Hai người dẫn đầu vào chung kết. Phòng có hai người đấu thẳng chung
          kết.
        </p>
        <p>
          BO1, BO3 và BO5 lần lượt cần thắng 1, 2 và 3 ván. Oẳn tù tì ở ván đầu mỗi trận. Nếu còn
          ván tiếp theo, bên thua chọn đi trước hoặc đi sau. Ván hòa thì đổi bên và đánh lại. Bấm
          Xem để theo dõi trực tiếp.
        </p>
        <p>
          Người chơi và khán giả cùng chat ở bàn đang mở. Chọn emoji để gửi ngay hoặc nhập tin nhắn
          rồi bấm Gửi. Bấm biểu tượng sóng âm cạnh emoji, chọn một câu để nghe thử rồi bấm Gửi để cả
          bàn cùng nghe. Trên điện thoại, chạm biểu tượng trò chuyện ở đầu trang. Đồng hồ vẫn chạy
          khi chat.
        </p>
        <p>
          Caro 5 quân cần đúng 5 quân, không bị đối thủ chặn cả hai đầu. Mép bàn không tính là chặn.
          Luật Tự do cho phép từ 5 quân, kể cả bị chặn hai đầu.
        </p>
        <p>
          Nhấp vào ô trống để đặt quân. Kéo để xoay khi nhìn nghiêng. Trên điện thoại, chạm chọn ô
          rồi nhấn Đặt quân. Ở bàn 2D, dùng phím mũi tên và Enter hoặc phím cách.
        </p></template
      >
      <template v-else
        ><h2>Cài đặt</h2>
        <button class="wide" @click="toggle">
          Âm thanh {{ enabled ? 'đang bật' : 'đang tắt' }}</button
        ><button class="wide" @click="voices.toggle">
          Giọng chat {{ voices.enabled ? 'đang bật' : 'đang tắt' }}</button
        ><button class="wide" :disabled="failed" @click="flat = !flat">
          Chuyển sang {{ flat ? '3D' : '2D' }}
        </button>
        <button v-if="g.active" class="wide" @click="menu">
          Đổi chế độ và luật tại menu
        </button></template
      >
    </dialog>
  </div>
</template>
