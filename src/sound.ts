import { ref, watch } from 'vue'
import type { useGame } from './stores/game'
import { useChatVoices } from './chatVoices'

export function useSound(game: Pick<ReturnType<typeof useGame>, 'history' | 'position'>) {
  const enabled = ref(true)
  try {
    enabled.value = localStorage.getItem('caroSound') !== 'off'
  } catch {
    /* preferences are optional */
  }
  let audio: AudioContext | undefined
  function unlock() {
    if (!enabled.value || !window.AudioContext) return
    try {
      audio ??= new AudioContext()
      if (audio.state === 'suspended') void audio.resume().catch(() => {})
    } catch {
      /* Audio is optional */
    }
  }
  function toggle() {
    enabled.value = !enabled.value
    unlock()
    try {
      localStorage.setItem('caroSound', enabled.value ? 'on' : 'off')
    } catch {
      /* session only */
    }
  }
  watch(
    () => game.history.length,
    (count, old) => {
      if (!enabled.value || !audio || count !== old + 1) return
      let t = audio.currentTime
      for (const frequency of game.position.done ? [523, 659, 784] : [count % 2 ? 440 : 330]) {
        const oscillator = audio.createOscillator(),
          volume = audio.createGain()
        oscillator.frequency.value = frequency
        volume.gain.setValueAtTime(0.06, t)
        volume.gain.exponentialRampToValueAtTime(0.0001, t + 0.17)
        oscillator.connect(volume).connect(audio.destination)
        oscillator.start(t)
        oscillator.stop(t + 0.18)
        t += 0.12
      }
    },
  )
  const voices = useChatVoices(enabled, () => audio)
  return { enabled, unlock, toggle, voices }
}
