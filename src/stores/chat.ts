import { onScopeDispose, reactive, ref, shallowRef, watch, type Ref } from 'vue'
import {
  cleanText,
  historyLimit,
  isVoiceId,
  voiceCooldown,
  type ChatAction,
  type ChatEvent,
  type ChatLine,
  type VoiceId,
} from '../game/chat'

// The match clock, board and in-flight moves are independent of the chat connection.
export function useMatchChat(
  channel: Ref<string>,
  connected: Ref<boolean>,
  me: Ref<string>,
  post: (action: ChatAction) => void,
) {
  const lines = shallowRef<ChatLine[]>([])
  const liveVoice = shallowRef<ChatLine>()
  const nextVoiceAt = ref(0)
  const historyEnd = ref(0)
  const ready = ref(false)
  const sending = ref(false)
  const error = ref('')
  const draft = ref('')
  let submitted: string | undefined
  let timer: number | undefined
  function resetRequest() {
    window.clearTimeout(timer)
    sending.value = false
    submitted = undefined
  }
  function waitForReply() {
    window.clearTimeout(timer)
    timer = window.setTimeout(() => {
      error.value = sending.value ? 'Chưa xác nhận được tin nhắn.' : 'Chưa kết nối được chat.'
      resetRequest()
    }, 9000)
  }
  function subscribe() {
    if (!channel.value || !connected.value) return
    error.value = ''
    waitForReply()
    post({ type: 'chat', channel: channel.value })
  }
  watch([channel, connected], ([key], [prior]) => {
    resetRequest()
    ready.value = false
    error.value = ''
    if (key !== prior) {
      lines.value = []
      liveVoice.value = undefined
      historyEnd.value = 0
      draft.value = ''
    }
    subscribe()
  })
  onScopeDispose(resetRequest)
  function receive(event: ChatEvent) {
    if (!channel.value || channel.value !== event.channel || !connected.value) return
    if (event.kind === 'error') {
      resetRequest()
      error.value = event.message
    } else if (event.kind === 'history') {
      resetRequest()
      ready.value = true
      error.value = ''
      historyEnd.value = event.lines.at(-1)?.seq ?? 0
      lines.value = event.lines
      const lastVoice = event.lines.findLast((l) => l.author === me.value && isVoiceId(l.voice))
      if (lastVoice) nextVoiceAt.value = Math.max(nextVoiceAt.value, lastVoice.at + voiceCooldown)
    } else {
      const line = event.line
      if (line.seq <= (lines.value.at(-1)?.seq ?? 0)) return
      lines.value = [...lines.value, line].slice(-historyLimit)
      // Only a fresh server echo triggers playback, even for the sender.
      if (isVoiceId(line.voice)) {
        liveVoice.value = line
        if (line.author === me.value) nextVoiceAt.value = line.at + voiceCooldown
      }
      if (line.author === me.value) {
        if (submitted === draft.value) draft.value = ''
        resetRequest()
        error.value = ''
      }
    }
  }
  function send(quick?: string | { voice: VoiceId }) {
    if (!channel.value || !connected.value || !ready.value || sending.value) return
    const content = typeof quick === 'object' ? quick : { text: cleanText(quick ?? draft.value) }
    if ('text' in content && !content.text) return
    submitted = quick === undefined ? draft.value : undefined
    sending.value = true
    error.value = ''
    waitForReply()
    post({ type: 'chat', channel: channel.value, ...content })
  }
  return reactive({
    channel,
    ready,
    sending,
    draft,
    error,
    lines,
    liveVoice,
    nextVoiceAt,
    historyEnd,
    send,
    subscribe,
    receive,
  })
}
