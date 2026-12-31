<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  ArrowDown,
  AudioLines,
  ChevronDown,
  ChevronUp,
  Eye,
  MessageCircle,
  Play,
  Send,
  Swords,
  VolumeX,
  X,
} from '@lucide/vue'
import { cleanText, isVoiceId, messageLimit, type VoiceId } from '../game/chat'
import type { ChatVoices } from '../chatVoices'
import VoicePicker from './VoicePicker.vue'
import { useOnline } from '../stores/online'

const { mobile, voices } = defineProps<{ mobile: boolean; voices: ChatVoices }>()
const net = useOnline()
const chat = net.chat
const emoji = ['👍', '👏', '🔥', '😄', '😮', '❤️']
const clock = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit' })
const open = ref(!mobile && innerHeight >= 720)
const unread = ref(0)
const log = ref<HTMLElement>()
const panel = ref<HTMLElement>()
const launch = ref<HTMLButtonElement>()
const voiceButton = ref<HTMLButtonElement>()
const choosingVoice = ref(false)
const voiceWait = computed(() => Math.max(0, Math.ceil((chat.nextVoiceAt - net.now) / 1000)))
const pinned = ref(true)
const disabled = computed(() => !net.connected || !chat.ready || chat.sending)
const title = computed(() => 'Chat · Bàn ' + (net.tableIndex + 1))

function closeVoices(focus = true) {
  if (!choosingVoice.value) return
  choosingVoice.value = false
  voices.stop()
  if (focus) nextTick(() => voiceButton.value?.focus({ preventScroll: true }))
}
function sendVoice(voice: VoiceId) {
  if (disabled.value || voiceWait.value) return
  closeVoices()
  chat.send({ voice })
}
watch(
  () => chat.liveVoice,
  (line) => {
    if (line && isVoiceId(line.voice)) voices.receive(line.voice, line.seq)
  },
  { flush: 'sync' },
)
watch(
  () => net.connected,
  () => voices.stop(),
)
watch(open, (shown) => {
  if (!shown) closeVoices(false)
})

function bottom() {
  pinned.value = true
  unread.value = 0
  if (log.value) log.value.scrollTop = log.value.scrollHeight
}
function scrolled() {
  const box = log.value
  if (!box?.clientHeight) return
  pinned.value = box.scrollHeight - box.clientHeight - box.scrollTop < 18
  if (pinned.value) unread.value = 0
}
function toggle() {
  open.value = !open.value
  if (open.value) nextTick(bottom)
  else if (mobile) launch.value?.focus({ preventScroll: true })
}
watch(
  () => chat.lines,
  (lines, old) => {
    const last = lines.at(-1)
    if (!last) return bottom()
    if (open.value && (pinned.value || last.author === net.me)) nextTick(bottom)
    else {
      const prior = Math.max(chat.historyEnd, old.at(-1)?.seq ?? 0)
      unread.value += lines.filter((line) => line.seq > prior && line.author !== net.me).length
    }
  },
)
watch(
  () => net.between,
  (between) => {
    if (mobile && between && net.choosing === net.me && open.value) toggle()
  },
)
watch(
  () => mobile,
  () => {
    open.value = !mobile
    resize()
    if (open.value) nextTick(bottom)
  },
)
function resize() {
  // Mobile keyboards can shrink the visual viewport without resizing the page.
  const v = window.visualViewport
  if (v && mobile) {
    panel.value?.style.setProperty(
      '--keyboard',
      Math.max(0, innerHeight - v.height - v.offsetTop) + 'px',
    )
    panel.value?.style.setProperty('--available', v.height + 'px')
  }
}
function outside(e: PointerEvent) {
  if (!open.value || !(e.target instanceof Node)) return
  if (
    choosingVoice.value &&
    !voiceButton.value?.contains(e.target) &&
    !panel.value?.querySelector('#voice-picker')?.contains(e.target)
  )
    closeVoices(false)
  if (!mobile) return
  if (!panel.value?.contains(e.target) && !launch.value?.contains(e.target)) open.value = false
}
// The log also changes height when a turn chooser or a table switcher appears.
const logSize = new ResizeObserver(() => {
  if (!open.value || !log.value?.clientHeight) return
  if (pinned.value) bottom()
  else scrolled()
})
onMounted(() => {
  resize()
  if (open.value) nextTick(bottom)
  if (log.value) logSize.observe(log.value)
  window.visualViewport?.addEventListener('resize', resize)
  window.visualViewport?.addEventListener('scroll', resize)
  document.addEventListener('pointerdown', outside)
})
onBeforeUnmount(() => {
  voices.stop()
  logSize.disconnect()
  window.visualViewport?.removeEventListener('resize', resize)
  window.visualViewport?.removeEventListener('scroll', resize)
  document.removeEventListener('pointerdown', outside)
})
</script>
<template>
  <Teleport to="#chat-launch">
    <button
      v-if="mobile"
      class="chat-launch"
      ref="launch"
      aria-label="Chat trong trận"
      aria-controls="table-chat"
      :aria-expanded="open"
      @click="toggle"
    >
      <MessageCircle />
      <b v-if="unread && !open" class="badge">{{ unread > 9 ? '9+' : unread }}</b>
    </button>
  </Teleport>
  <section
    ref="panel"
    v-show="!mobile || open"
    class="match-chat"
    :class="{ expanded: open }"
    :aria-label="title"
    @keydown.esc.stop="choosingVoice ? closeVoices() : open && toggle()"
  >
    <button
      class="chat-head"
      aria-controls="table-chat"
      :aria-expanded="open"
      :aria-label="mobile ? 'Đóng chat' : 'Chat trong trận'"
      @click="toggle"
    >
      <MessageCircle />{{ title }}
      <b v-if="unread && !open" class="badge">{{ unread }}</b>
      <span class="spacer"></span>
      <span v-if="mobile && !net.watching && !net.game?.result" class="timer">
        {{ net.phase === 'playing' ? 'Lượt bạn · ' : '' }}{{ net.duration }}s
      </span>
      <X v-if="mobile" />
      <ChevronUp v-else-if="!open" />
      <ChevronDown v-else />
    </button>
    <div v-show="open" id="table-chat" :class="{ choosing: choosingVoice }">
      <div
        ref="log"
        :inert="choosingVoice"
        class="chat-log"
        :class="{ pinned }"
        role="log"
        aria-label="Tin nhắn trong trận"
        tabindex="0"
        @scroll="scrolled"
      >
        <p v-if="!chat.lines.length" class="empty">
          {{
            !net.connected
              ? 'Đang kết nối lại…'
              : !chat.ready
                ? 'Đang kết nối chat…'
                : 'Chào nhau hoặc gửi một emoji để cổ vũ!'
          }}
        </p>
        <div
          v-for="line in chat.lines"
          :key="line.seq"
          class="chat-line"
          :class="{ mine: line.author === net.me }"
        >
          <div class="sender" :class="line.role">
            <Eye v-if="line.role === 'viewer' || line.role === 'watching'" aria-label="Đang xem" />
            <Swords v-else-if="line.role === 'player'" aria-label="Đang thi đấu" />
            <b v-else>{{ line.role }}</b>
            <bdi>{{ line.name }}</bdi>
            <span v-if="line.author === net.me">(bạn)</span>
            <time>{{ clock.format(line.at) }}</time>
          </div>
          <button
            v-if="isVoiceId(line.voice)"
            class="voice-line chat-text"
            :class="{ playing: voices.playing === line.seq }"
            :aria-label="'Nghe lại ' + line.text"
            :disabled="!voices.audible"
            @click="voices.play(line.voice, line.seq)"
          >
            <VolumeX v-if="!voices.audible" />
            <AudioLines v-else-if="voices.playing === line.seq" />
            <Play v-else />{{ line.text }}
          </button>
          <div v-else class="chat-text" :class="{ reaction: emoji.includes(line.text) }" dir="auto">
            {{ line.text }}
          </div>
        </div>
      </div>
      <button v-if="!pinned && unread && !choosingVoice" class="latest" @click="bottom">
        <ArrowDown />{{ unread }} tin mới
      </button>
      <VoicePicker
        v-if="choosingVoice"
        :voices="voices"
        :disabled="disabled"
        :wait="voiceWait"
        @send="sendVoice"
        @close="closeVoices"
      />
      <div class="reactions" role="group" aria-label="Gửi emoji hoặc câu thoại">
        <button
          v-for="symbol in emoji"
          :key="symbol"
          :aria-label="'Gửi ' + symbol"
          :disabled="disabled"
          @mousedown.prevent
          @click="chat.send(symbol)"
        >
          {{ symbol }}
        </button>
        <button
          ref="voiceButton"
          class="voice-launch"
          title="Chọn câu thoại"
          aria-label="Chọn câu thoại"
          :aria-expanded="choosingVoice"
          :aria-controls="choosingVoice ? 'voice-picker' : undefined"
          @click="choosingVoice ? closeVoices() : (choosingVoice = true)"
        >
          <AudioLines v-if="voices.audible" /><VolumeX v-else />
        </button>
      </div>
      <form @submit.prevent="chat.send()">
        <input
          v-model="chat.draft"
          :maxlength="messageLimit"
          :placeholder="
            net.connected ? 'Nhắn vào bàn ' + (net.tableIndex + 1) + '…' : 'Đang kết nối lại…'
          "
          aria-label="Nhắn tin trong trận"
          autocomplete="off"
          enterkeyhint="send"
          dir="auto"
        />
        <button
          type="submit"
          :disabled="disabled || !cleanText(chat.draft)"
          aria-label="Gửi tin nhắn"
          @mousedown.prevent
        >
          <Send />
        </button>
      </form>
      <p v-if="chat.error" role="status" class="chat-error">
        {{ chat.error }}
        <button v-if="!chat.ready && net.connected" @click="chat.subscribe">Kết nối lại</button>
      </p>
      <p v-else-if="voices.error && !choosingVoice" role="status" class="chat-error">
        {{ voices.error }}
      </p>
    </div>
  </section>
</template>
<style scoped>
.match-chat {
  margin-top: 14px;
  min-width: 0;
  border-top: 1px solid var(--line);
}
.chat-head {
  width: 100%;
  min-height: 40px;
  background: transparent;
  border: 0;
  font-size: 14px;
  color: #f2f8ff;
  padding: 0 3px;
  gap: 8px;
}
.chat-head svg:first-child,
.chat-launch {
  color: var(--accent);
}
.spacer {
  flex: 1;
}
.chat-head svg:last-child,
.timer {
  color: var(--muted);
}
.timer {
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.badge {
  color: #062131;
  background: var(--accent);
  border-radius: 50px;
  padding: 2px 6px;
  font-size: 11px;
  line-height: 15px;
}
#table-chat {
  position: relative;
}
.chat-log {
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: #496584 transparent;
  padding: 6px;
  border-radius: 12px;
  background: #09162b;
  border: 1px solid #293d59;
}
/* Let the log follow its bottom edge instead of the browser's scroll anchor. */
.chat-log.pinned {
  overflow-anchor: none;
}
.empty {
  text-align: center;
  display: grid;
  place-content: center;
  height: 100%;
  max-width: 240px;
  margin: auto;
  font-size: 13px;
}
.chat-line {
  padding: 6px 8px;
  overflow-wrap: anywhere;
  border-radius: 8px;
  font-size: 14px;
}
.chat-line + .chat-line {
  margin-top: 3px;
}
.mine {
  background: #112c41;
}
.sender {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  font-weight: 700;
}
.sender svg {
  width: 15px;
  height: 15px;
}
.watching,
.viewer {
  color: #ffda82;
}
.sender span,
time {
  font-size: 11px;
  font-weight: 400;
  color: var(--muted);
  white-space: nowrap;
}
time {
  margin-left: auto;
}
.chat-text {
  margin-top: 2px;
  line-height: 1.42;
  color: #f0f5ff;
  white-space: pre-wrap;
}
.reaction {
  font-size: 25px;
  line-height: 1.16;
}
.voice-line {
  margin-top: 5px;
  min-height: 34px;
  color: #e4faff;
  background: #163448;
  border: 1px solid #295574;
  font-size: 13px;
  padding: 3px 11px;
  gap: 7px;
}
.voice-line svg {
  width: 15px;
  color: var(--accent);
}
.voice-line.playing {
  color: var(--accent);
  border-color: currentColor;
}
.voice-line:disabled {
  opacity: 0.8;
}
.latest {
  position: absolute;
  bottom: 92px;
  left: 50%;
  transform: translateX(-50%);
  font-size: 12px;
  min-height: 32px;
  background: #16415b;
  border: 1px solid #4699b8;
  padding: 0 10px;
  white-space: nowrap;
}
.latest svg {
  width: 14px;
}
.reactions {
  display: flex;
  justify-content: space-between;
  gap: 2px;
  margin: 3px 0;
}
.reactions button {
  min-width: 0;
  padding: 0;
  flex: 1;
  border: 0;
  min-height: 39px;
  background: transparent;
  font-size: 21px;
  font-family: 'Apple Color Emoji', 'Segoe UI Emoji', sans-serif;
}
.reactions button:enabled:hover {
  background: #263b56;
}
.reactions .voice-launch {
  color: var(--accent);
  background: #123545;
  border: 1px solid #237b90;
}
.voice-launch svg {
  width: 22px;
  height: 22px;
}
form {
  display: flex;
  gap: 7px;
}
form input {
  min-width: 0;
  flex: 1;
  height: 42px;
  border: 1px solid #3a506f;
  background: #0b192e;
  color: #fff;
  border-radius: 11px;
  padding: 0 12px;
  font: inherit;
  font-size: 14px;
}
form input::placeholder {
  color: #9daec7;
}
form input:focus {
  outline: 2px solid var(--accent);
  outline-offset: -2px;
}
form button {
  background: var(--accent);
  color: #052438;
  min-width: 44px;
  min-height: 42px;
  padding: 0;
}
form button:hover:not(:disabled) {
  background: #adf8ff;
}
.chat-error {
  font-size: 12px;
  color: #ffbaad;
  margin: 5px 0 0;
}
.chat-error button {
  display: inline-flex;
  font-size: 12px;
  min-height: 32px;
}
.chat-launch {
  position: relative;
  background: #123545;
  border-color: #237b90;
}
.chat-launch .badge {
  position: absolute;
  right: -5px;
  top: -6px;
}
@media (width > 760px) {
  .match-chat.expanded,
  #table-chat {
    display: flex;
    flex-direction: column;
    flex-grow: 1;
  }
  .chat-log {
    height: 110px;
    flex-grow: 1;
  }
}
@media (max-width: 760px) {
  #table-chat.choosing > :is(.chat-log, .reactions, form) {
    display: none;
  }
  .voice-line {
    min-height: 40px;
  }
  .match-chat {
    position: fixed;
    z-index: 8;
    left: 50%;
    transform: translateX(-50%);
    bottom: var(--keyboard, 0px);
    width: min(100%, 480px);
    max-height: var(--available, 100dvh);
    overflow-y: auto;
    margin: 0;
    border: 1px solid #406080;
    border-radius: 20px 20px 0 0;
    padding: 2px 12px calc(12px + env(safe-area-inset-bottom));
    background: linear-gradient(135deg, #162c49, #0e1e36);
    box-shadow: 0 -10px 42px #02081977;
  }
  .chat-log {
    height: clamp(66px, calc(var(--available, 100dvh) - 186px), min(24svh, 210px));
  }
  .chat-head,
  .reactions button {
    min-height: 44px;
  }
  form input {
    font-size: 16px;
  }
  .latest {
    bottom: 104px;
  }
}
</style>
