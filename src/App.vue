<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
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
} from '@lucide/vue'
import { useOnline } from './stores/online'
import Tournament from './components/Tournament.vue'
import { useGame } from './stores/game'
import Mascot from './components/Mascot.vue'
import { useDelivery } from './rendering/delivery'
import FlatBoard from './components/FlatBoard.vue'
import Board3D from './components/Board3D.vue'
import { empty, valid } from './game/engine'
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
const { enabled, unlock, toggle } = useSound(match)
const touch = matchMedia('(pointer:coarse)').matches || innerWidth < 700
const flat = ref(false),
  top = ref(touch),
  reset = ref(0),
  zoom = ref(false),
  failed = ref(false)
const dialog = ref<HTMLDialogElement>(),
  help = ref(false)
const selected = ref<number>()
const sample = empty()
;[95, 96, 97, 98, 110, 125, 81, 128, 143, 65, 112, 127, 142, 113, 99, 84, 114].forEach(
  (i, n) => (sample.board[i] = n % 2 ? 'O' : 'X'),
)
const p = computed(() => (match.active ? match.position : sample))
const { flying, clear } = useDelivery(match)
const hidden = computed(() => flying.value.map((m) => m.i))
const held = ref(false),
  quick = ref(false)
try {
  quick.value = localStorage.getItem('caroQuick') === 'on'
} catch {
  /* session only */
}
const locked = computed(() => match.phase !== 'playing' || (!quick.value && !held.value))
function release() {
  held.value = false
  selected.value = undefined
}
function toggleQuick() {
  quick.value = !quick.value
  release()
  try {
    localStorage.setItem('caroQuick', quick.value ? 'on' : 'off')
  } catch {
    /* session only */
  }
}
function take() {
  if (match.phase !== 'playing') return
  if (held.value) release()
  else held.value = true
}
watch(
  [
    () => g.revision,
    () => match.active,
    () => net.round,
    () => net.history.length,
    () => net.connected,
    () => net.game?.result,
  ],
  release,
)
watch(
  () => [net.active, net.round],
  () => {
    clear()
    zoom.value = false
  },
)
watch(() => [flat.value, top.value, reset.value, zoom.value], clear)
const levels = { easy: 'Dễ', medium: 'Vừa', hard: 'Khó' }
const rule = computed(() => net.room?.rule ?? (g.active ? g.config.rule : draft.rule))
const last = computed(() => match.history.at(-1))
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
  if (m.result)
    return m.result === 'draw'
      ? 'Hòa'
      : (net.side === m.result ? 'Bạn thắng' : 'Bạn thua') +
          (m.reason === 'time' ? ' · hết giờ' : m.reason === 'resign' ? ' · đầu hàng' : '')
  if (!net.connected) return 'Đang kết nối lại…'
  return (p.value.turn === net.side ? 'Lượt bạn' : 'Lượt đối thủ') + ' · ' + net.duration + 's'
})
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
watch(
  () => [g.revision, match.active, flat.value, top.value, zoom.value, reset.value],
  () => (selected.value = undefined),
)
function open(info: boolean) {
  help.value = info
  dialog.value?.showModal()
}
function start() {
  if (match.history.length && !match.position.done && !confirm('Bỏ ván đang chơi và bắt đầu lại?'))
    return
  g.start(draft)
  zoom.value = false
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
  g.menu()
  zoom.value = false
  dialog.value?.close()
}
</script>
<template>
  <div @keydown.esc="release" @pointerdown.capture="unlock" @keydown.capture="unlock">
    <header>
      <div class="brand">
        <span class="logo"><b>×</b><i></i><i></i><b>×</b></span
        >Caro <em>3D</em>
      </div>
      <nav>
        <button :aria-label="enabled ? 'Tắt âm thanh' : 'Bật âm thanh'" @click="toggle">
          <Volume2 v-if="enabled" /><VolumeX v-else /></button
        ><button aria-label="Hướng dẫn" @click="open(true)">
          <CircleHelp /><span>Hướng dẫn</span>
        </button>
        <button aria-label="Cài đặt" @click="open(false)"><Settings2 /></button>
      </nav>
    </header>
    <Tournament v-if="net.open && !net.active" />
    <main v-else :class="{ playing: match.active }">
      <section class="arena">
        <div v-if="match.active" class="mini">{{ status }} · {{ match.history.length }} nước</div>
        <div class="viewport" :class="{ zoom }">
          <div ref="surface" class="surface" :class="{ carrying: held, coral: p.turn === 'O' }">
            <FlatBoard
              v-if="flat"
              :hidden="hidden"
              @keyboard="match.put"
              :p="p"
              :selected="selected"
              :locked="locked"
              :last="match.active ? last?.i : undefined"
              @pick="pick"
            />
            <Board3D
              v-else
              ref="board3d"
              :hidden="hidden"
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
          <button v-if="!flat" aria-label="Khôi phục camera" title="Khôi phục camera" @click="home">
            <RotateCcw />
          </button>
          <button :aria-label="zoom ? 'Thu nhỏ' : 'Phóng to'" @click="zoom = !zoom">
            <ZoomOut v-if="zoom" /><ZoomIn v-else />
          </button>
        </div>
        <p v-if="failed">Đã chuyển sang 2D vì WebGL không khả dụng.</p>
        <p v-else-if="!flat && !top && !zoom" class="tip"><MousePointer2 />Kéo để xoay bàn cờ</p>
      </section>
      <aside>
        <template v-if="!match.active">
          <div class="eyebrow"><span></span> BÀN CỜ 15 × 15</div>
          <h1>Thiết lập ván</h1>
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
            <h3>Chọn quân <small> X đi trước</small></h3>
            <div class="row choose">
              <button
                v-for="s in ['X', 'O'] as const"
                :key="s"
                :class="{ on: draft.human === s }"
                @click="draft.human = s"
              >
                <Mascot :side="s" :active="draft.human === s" /><strong :class="s">{{ s }}</strong>
              </button>
            </div>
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
          <h1 aria-live="polite">{{ status }}</h1>
          <p v-if="net.active" class="identity">
            {{ net.owner ? 'Chủ phòng · ' : '' }}Bạn cầm {{ net.side }} · Phòng
            {{ net.room?.code }} · Vòng {{ net.round }}/{{ net.room?.limit }}
          </p>
          <div ref="hands" class="row players">
            <button
              v-for="s in ['X', 'O'] as const"
              :key="s"
              :class="[s, { on: !p.done && !net.game?.result && p.turn === s }]"
              :disabled="match.phase !== 'playing' || p.turn !== s"
              :aria-pressed="held && p.turn === s"
              :aria-label="(held && p.turn === s ? 'Trả quân ' : 'Bốc quân ') + s"
              @click="take"
            >
              <Mascot
                :side="s"
                :active="!p.done && !net.game?.result && p.turn === s"
                :held="held && p.turn === s"
                :throwing="flying.some((m) => m.side === s)"
                :won="
                  net.active
                    ? net.game?.result === s
                    : p.done && !!p.lines.length && last?.side === s
                "
              />
              <span
                ><b :class="s">{{ s }}</b>
                {{
                  net.active
                    ? net.label(s)
                    : g.config.mode === 'local'
                      ? 'Người ' + (s === 'X' ? 1 : 2)
                      : g.config.human === s
                        ? 'Bạn'
                        : 'Máy · ' + levels[g.config.level]
                }}</span
              >
              <small>{{
                net.active && net.game?.result
                  ? net.game.result === s
                    ? 'Thắng!'
                    : ''
                  : net.game && s !== net.side
                    ? net.snap?.online.includes(net.game[s])
                      ? 'Đối thủ'
                      : 'Mất mạng'
                    : p.done
                      ? p.lines.length && last?.side === s
                        ? 'Thắng!'
                        : ''
                      : p.turn !== s
                        ? 'Chờ lượt'
                        : match.phase === 'thinking'
                          ? 'Đang nghĩ…'
                          : held
                            ? 'Trả quân'
                            : quick
                              ? 'Sẵn sàng'
                              : 'Bốc quân'
              }}</small>
            </button>
          </div>
          <p v-if="net.active && net.message" role="alert">{{ net.message }}</p>
          <p
            v-else-if="!p.done && !quick && (!net.active || net.phase === 'playing')"
            class="prompt"
            role="status"
          >
            {{
              match.phase === 'thinking'
                ? 'Máy đang chọn ô…'
                : held
                  ? 'Chọn ô trống để đặt ' + p.turn
                  : 'Bốc quân ' + p.turn + ' từ tay ' + (p.turn === 'X' ? 'Mèo' : 'Thỏ')
            }}
          </p>
          <button
            v-if="touch && !p.done && (!net.active || net.phase === 'playing')"
            class="primary"
            :disabled="selected === undefined"
            @click="selected !== undefined && match.put(selected)"
          >
            Đặt quân {{ p.turn }}
          </button>
          <template v-if="net.active">
            <p v-if="net.room?.nextAt" class="prompt">Vòng tiếp theo sau {{ net.duration }} giây</p>
            <p v-else-if="net.game?.result && !net.room?.finished" class="prompt">
              Đang chờ các bàn khác…
            </p>
            <div class="row actions">
              <button v-if="!net.game?.result" :disabled="!net.connected" @click="net.resign">
                Đầu hàng
              </button>
              <button class="tournament" @click="net.show = false">
                <Trophy />{{ net.room?.finished ? 'Kết quả giải' : 'Xếp hạng' }}
              </button>
            </div>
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
        <p>X đi trước. Đặt quân vào ô trống để nối hàng ngang, dọc hoặc chéo.</p>
        <p>
          Caro 5 quân cần đúng 5 quân, không bị đối thủ chặn cả hai đầu. Mép bàn không tính là chặn.
          Luật Tự do cho phép từ 5 quân, kể cả bị chặn hai đầu.
        </p>
        <p>
          Bấm vào Mèo X hoặc Thỏ O để bốc quân rồi chọn ô trống. Bấm lại nhân vật để trả quân. Bật
          Đánh nhanh trong Cài đặt để bỏ qua bước bốc. Kéo để xoay khi nhìn nghiêng. Trên điện
          thoại, chạm chọn ô rồi nhấn Đặt quân. Ở bàn 2D, dùng phím mũi tên và Enter hoặc phím cách.
        </p></template
      >
      <template v-else
        ><h2>Cài đặt</h2>
        <button class="wide" :aria-pressed="quick" @click="toggleQuick">
          Đánh nhanh {{ quick ? 'đang bật' : 'đang tắt' }}
        </button>
        <button class="wide" @click="toggle">
          Âm thanh {{ enabled ? 'đang bật' : 'đang tắt' }}</button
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
