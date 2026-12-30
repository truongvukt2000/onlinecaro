import { defineStore } from 'pinia'
import { computed, ref, onScopeDispose } from 'vue'
import { play, replay, undoIndex, valid, type Config, type Move } from '../game/engine'
import { decode, key, type Save } from '../persistence/save'
import type { Reply, Request } from '../ai/search'

export const useGame = defineStore('game', () => {
  const config = ref<Config>({
    mode: 'bot',
    rule: 'five',
    human: 'X',
    level: 'medium',
    toss: true,
  })
  const history = ref<Move[]>([])
  const position = computed(() => replay(history.value, config.value.rule))
  const active = ref(false),
    saved = ref(false),
    warning = ref(''),
    botWarning = ref('')
  const revision = ref(0)
  const back = computed(() => undoIndex(history.value, config.value))
  const phase = computed(() =>
    !active.value
      ? 'menu'
      : position.value.done
        ? 'ended'
        : config.value.mode === 'bot' && config.value.human !== position.value.turn
          ? 'thinking'
          : 'playing',
  )
  let gameId = 0,
    requestId = 0,
    worker: Worker | undefined,
    timer: number | undefined
  function cancel() {
    requestId++
    if (worker) {
      worker.onmessage = worker.onerror = worker.onmessageerror = null
      worker.terminate()
      worker = undefined
    }
    clearTimeout(timer)
    timer = undefined
  }
  onScopeDispose(cancel)
  function request() {
    if (phase.value !== 'thinking') return
    const { turn, board } = position.value
    const { level, rule } = config.value
    const job: Request = {
      gameId,
      revision: revision.value,
      requestId: ++requestId,
      board: board.slice(),
      turn,
      level,
      rule,
    }
    function finish(reply?: Reply) {
      if (
        job.gameId !== gameId ||
        job.revision !== revision.value ||
        job.requestId !== requestId ||
        phase.value !== 'thinking' ||
        position.value.turn !== turn
      )
        return
      if (
        reply &&
        (reply.gameId !== gameId ||
          reply.revision !== revision.value ||
          reply.requestId !== requestId)
      )
        return
      let i = reply?.i ?? -1
      if (!valid(position.value.board, i)) {
        i = valid(board, 112) ? 112 : board.indexOf(null)
        botWarning.value = 'Máy đã dùng nước dự phòng.'
      }
      commit(i)
    }
    try {
      worker = new Worker(new URL('../ai/bot.worker.ts', import.meta.url), { type: 'module' })
      worker.onmessage = (e) => finish(e.data)
      worker.onerror = (e) => {
        e.preventDefault()
        finish()
      }
      worker.onmessageerror = () => finish()
      timer = window.setTimeout(() => finish(), 2000)
      worker.postMessage(job)
    } catch {
      finish()
    }
  }
  function change(h: Move[]) {
    cancel()
    history.value = h
    revision.value++
    saved.value = true
    try {
      localStorage.setItem(
        key,
        JSON.stringify({ version: 1, history: h, config: config.value } satisfies Save),
      )
      warning.value = ''
    } catch {
      warning.value = 'Không thể lưu ván. Bạn vẫn có thể chơi trong phiên này.'
    }
    request()
  }
  function restore() {
    const storageError = 'Không thể đọc bộ nhớ. Bạn vẫn có thể chơi trong phiên này.'
    let raw
    try {
      raw = localStorage.getItem(key)
    } catch {
      warning.value = storageError
      return
    }
    if (!raw) return
    try {
      const data = decode(raw)
      cancel()
      gameId++
      revision.value++
      config.value = data.config
      history.value = data.history
      saved.value = true
      warning.value = ''
      botWarning.value = ''
      request()
    } catch {
      warning.value = 'Bản lưu bị hỏng. Hãy bắt đầu ván mới.'
    }
  }
  restore()
  function start(c: Config) {
    cancel()
    gameId++
    config.value = { ...c }
    active.value = true
    botWarning.value = ''
    change([])
  }
  function commit(i: number) {
    const m = { i, side: position.value.turn }
    if (play(position.value, m, config.value.rule) !== position.value) change([...history.value, m])
  }
  function put(i: number) {
    if (phase.value === 'playing') {
      botWarning.value = ''
      commit(i)
    }
  }
  function undo() {
    if (active.value && back.value >= 0) {
      botWarning.value = ''
      change(history.value.slice(0, back.value))
    }
  }
  function menu() {
    cancel()
    active.value = false
  }
  function resume() {
    if (!active.value && saved.value) {
      active.value = true
      request()
    }
  }
  return {
    config,
    active,
    saved,
    warning,
    botWarning,
    phase,
    position,
    history,
    back,
    revision,
    start,
    put,
    undo,
    menu,
    resume,
    restore,
  }
})
