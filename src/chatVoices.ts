import { computed, reactive, ref, watch, type Ref } from 'vue'
import { isVoiceId, type VoiceId } from './game/chat'

// Reuse the board's audio context, including its user gesture and master switch.
export function useChatVoices(master: Ref<boolean>, context: () => AudioContext | undefined) {
  const enabled = ref(true)
  try {
    enabled.value = localStorage.getItem('caroChatVoice') !== 'off'
  } catch {
    // Preferences are optional in private browsing.
  }
  const audible = computed(() => master.value && enabled.value)
  const playing = ref<number | VoiceId>()
  const error = ref('')
  const buffers = new Map<VoiceId, Promise<AudioBuffer>>()
  let source: AudioBufferSourceNode | undefined
  let request = 0
  let busy = false
  let waiting: { id: VoiceId; seq: number } | undefined

  function load(audio: AudioContext, id: VoiceId) {
    const cached = buffers.get(id)
    if (cached) return cached
    const url = new URL(`./assets/voices/${id}.mp3`, import.meta.url)
    const pending = fetch(url, { signal: AbortSignal.timeout(5000) })
      .then((response) => {
        if (!response.ok) throw Error('Voice unavailable')
        return response.arrayBuffer()
      })
      .then((bytes) => audio.decodeAudioData(bytes))
      .catch((cause) => {
        buffers.delete(id)
        throw cause
      })
    buffers.set(id, pending)
    return pending
  }

  function stop() {
    request++
    busy = false
    waiting = undefined
    source?.stop()
    source = undefined
    playing.value = undefined
    error.value = ''
  }

  // Finish the current line when two players send at once. Keep only the latest
  // waiting line, so a burst from the crowd can't back up for the whole turn.
  function receive(id: VoiceId, seq: number) {
    if (busy) waiting = { id, seq }
    else void play(id, seq)
  }

  // A manual preview or replay supersedes the queue, including pending downloads.
  async function play(id: VoiceId, seq?: number) {
    if (!isVoiceId(id) || !audible.value) return
    const audio = context()
    if (!audio) return
    stop()
    busy = true
    const attempt = request
    function finish() {
      if (attempt !== request) return
      busy = false
      playing.value = undefined
      source = undefined
      if (waiting) void play(waiting.id, waiting.seq)
    }
    try {
      const buffer = await load(audio, id)
      if (attempt !== request || audio.state !== 'running') return finish()
      const clip = audio.createBufferSource()
      clip.buffer = buffer
      clip.connect(audio.destination)
      clip.onended = () => {
        clip.disconnect()
        finish()
      }
      clip.start()
      source = clip
      playing.value = seq ?? id
    } catch {
      if (attempt === request) error.value = 'Chưa phát được câu thoại. Bấm để nghe lại.'
      finish()
    }
  }
  function toggle() {
    enabled.value = !enabled.value
    try {
      localStorage.setItem('caroChatVoice', enabled.value ? 'on' : 'off')
    } catch {
      // Keep the preference for this session.
    }
  }
  watch(audible, stop, { flush: 'sync' })
  return reactive({ master, enabled, audible, playing, error, play, receive, stop, toggle })
}

export type ChatVoices = ReturnType<typeof useChatVoices>
