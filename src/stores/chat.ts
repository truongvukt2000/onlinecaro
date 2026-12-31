import { onScopeDispose, reactive, ref, shallowRef, watch, type Ref } from 'vue'
import {
  cleanText,
  historyLimit,
  type ChatAction,
  type ChatEvent,
  type ChatLine,
} from '../game/chat'

// The match clock, board and in-flight moves are independent of the chat connection.
export function useMatchChat(
  channel: Ref<string>,
  connected: Ref<boolean>,
  me: Ref<string>,
  post: (action: ChatAction) => void,
) {
  const lines = shallowRef<ChatLine[]>([])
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
    } else {
      const line = event.line
      if (line.seq <= (lines.value.at(-1)?.seq ?? 0)) return
      lines.value = [...lines.value, line].slice(-historyLimit)
      if (line.author === me.value) {
        if (submitted === draft.value) draft.value = ''
        resetRequest()
        error.value = ''
      }
    }
  }
  function send(emoji?: string) {
    const text = cleanText(emoji ?? draft.value)
    if (!text || !channel.value || !connected.value || !ready.value || sending.value) return
    submitted = emoji === undefined ? draft.value : undefined
    sending.value = true
    error.value = ''
    waitForReply()
    post({ type: 'chat', channel: channel.value, text })
  }
  return reactive({
    channel,
    ready,
    sending,
    draft,
    error,
    lines,
    historyEnd,
    send,
    subscribe,
    receive,
  })
}
