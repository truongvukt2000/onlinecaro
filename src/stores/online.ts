import { computed, ref, shallowRef, onScopeDispose } from 'vue'
import { defineStore } from 'pinia'
import { io } from 'socket.io-client'
import {
  beforeFinal,
  chooser,
  current,
  formatOf,
  seat,
  spectator,
  turnKey,
  type Action,
  type Entry,
  type Snapshot,
} from '../game/swiss'
import type { Hand } from '../game/toss'
import { hostId, type Listing } from '../game/lobby'
import { replay, type Side } from '../game/engine'
import { cloud } from '../network/cloud'
import type { Link, Sink } from '../network/protocol'
import { channelFor } from '../game/chat'
import { useMatchChat } from './chat'

// A static host has no server of its own: use the Cloudflare rooms when the build
// names them, otherwise let the host's browser run the room over WebRTC.
const roomsUrl: string = import.meta.env.VITE_ROOMS_URL || ''
export const directMode =
  !roomsUrl && (location.hostname.endsWith('.github.io') || import.meta.env.VITE_DIRECT === '1')
// The private ticket that lets this browser return to its seat in a room.
export function ticket(code: string) {
  try {
    return localStorage.getItem('caro-room-' + code) || ''
  } catch {
    return ''
  }
}
export async function openRooms(): Promise<Listing[]> {
  const base = roomsUrl.replace(/^ws/, 'http').replace(/\/+$/, '')
  const res = await fetch(base + '/rooms', { signal: AbortSignal.timeout(8000) })
  if (!res.ok) throw Error('Rooms: ' + res.status)
  return res.json()
}
export const useOnline = defineStore('online', () => {
  const socket = io({ autoConnect: false, transports: ['websocket'], timeout: 5000 })
  let peer: Link | undefined
  let attempt = 0
  const owner = ref(false)
  const watchInvite = location.hash.startsWith('#watch/')
  const code = ref(location.hash.slice(watchInvite ? 7 : 1).toUpperCase())
  const returnCode = ref('')
  const open = ref(!!code.value),
    snap = shallowRef<Snapshot>(),
    message = ref(''),
    connected = ref(false)
  const pending = ref(false),
    show = ref(true),
    now = ref(Date.now())
  let offset = 0,
    entry: Entry | undefined
  let interval: number | undefined
  const room = computed(() => snap.value?.room)
  const format = computed(() => formatOf(room.value?.format))
  const me = computed(() => snap.value?.me || '')
  const round = computed(() => room.value?.rounds.length || 0)
  const last = computed(() => room.value && current(room.value))
  const games = computed(() => last.value?.games ?? [])
  const final = computed(() => !!last.value?.final)
  const nextFinal = computed(() => !!room.value && beforeFinal(room.value))
  const viewer = computed(() => spectator(me.value))
  const mine = computed(() => games.value.find((m) => seat(m, me.value)))
  const resting = computed(() => last.value?.bye === me.value)
  const watchIndex = ref<number>()
  const game = computed(() =>
    watchIndex.value === undefined ? mine.value : games.value[watchIndex.value],
  )
  const side = computed(() => game.value && seat(game.value, me.value))
  const watching = computed(() => !!game.value && !side.value)
  const between = computed(() => game.value?.series?.between)
  const choosing = computed(() => game.value && chooser(game.value))
  const key = computed(() => turnKey(room.value!, game.value!))
  const canWatch = computed(() => !mine.value || !!mine.value.result)
  const liveTable = computed(() => (canWatch.value ? games.value.findIndex((m) => !m.result) : -1))
  const waitingPlayer = computed(
    () => (resting.value || !!mine.value?.result) && liveTable.value >= 0,
  )
  function showGame(index?: number) {
    if (index !== undefined && (!canWatch.value || !games.value[index])) return
    watchIndex.value = index !== undefined && games.value[index] !== mine.value ? index : undefined
    show.value = true
  }
  const active = computed(() => !!game.value && show.value)
  const tableIndex = computed(() => (game.value ? games.value.indexOf(game.value) : -1))
  const chat = useMatchChat(
    computed(() =>
      active.value && room.value && tableIndex.value >= 0
        ? channelFor(room.value, tableIndex.value)
        : '',
    ),
    connected,
    me,
    post,
  )
  const history = computed(() => game.value?.moves ?? [])
  const position = computed(() => replay(history.value, room.value?.rule ?? 'five'))
  // Decided hands stay on show for a moment before the board appears.
  const toss = computed(() => {
    const m = game.value
    if (!m?.toss || m.result || m.moves.length) return
    return !m.toss.until || now.value < m.toss.until ? m.toss : undefined
  })
  const phase = computed(() =>
    game.value?.result || between.value
      ? 'ended'
      : watching.value ||
          toss.value ||
          !connected.value ||
          pending.value ||
          side.value !== position.value.turn
        ? 'waiting'
        : 'playing',
  )
  const host = computed(() => !!room.value && hostId(room.value, snap.value!.online) === me.value)
  const duration = computed(() =>
    Math.max(0, Math.ceil(((room.value?.nextAt ?? game.value?.deadline ?? 0) - now.value) / 1000)),
  )
  function player(id: string) {
    return room.value?.players.find((p) => p.id === id)?.name ?? ''
  }
  function label(s: Side) {
    return game.value ? player(game.value[s]) : ''
  }
  function setCode(value: string, watch = false) {
    code.value = value
    window.history.replaceState(
      null,
      '',
      location.pathname + location.search + (value ? (watch ? '#watch/' : '#') + value : ''),
    )
  }
  function close() {
    attempt++
    peer?.stop()
    peer = undefined
    owner.value = false
    socket.disconnect()
    window.clearInterval(interval)
    interval = undefined
    snap.value = undefined
    watchIndex.value = undefined
    connected.value = false
    pending.value = false
    entry = undefined
    setCode('')
    message.value = ''
    open.value = false
  }
  async function enter(data: Entry) {
    entry = data
    pending.value = true
    message.value = ''
    if (roomsUrl || directMode) {
      const seq = ++attempt
      peer?.stop()
      try {
        const receive: Sink = (r) => {
          if (seq !== attempt) return
          if (r.type === 'state') stateReceived(r.snapshot)
          else if (r.type === 'chat') chat.receive(r.event)
          else if (r.type === 'ticket') ticketReceived(r)
          else if (r.type === 'notice') notice(r.message)
          else if (r.type === 'left') left()
        }
        const interrupted = (text: string) => {
          if (seq !== attempt) return
          message.value = text
          pending.value = false
          connected.value = false
        }
        if (roomsUrl) peer = cloud(roomsUrl, data, receive, interrupted)
        else {
          const { direct } = await import('../network/direct')
          if (seq !== attempt) return
          peer = direct(data, receive, interrupted)
        }
        owner.value = peer.owner
      } catch (err) {
        pending.value = false
        message.value = err instanceof Error ? err.message : 'Không mở được phòng.'
      }
      return
    }
    if (socket.connected) socket.emit('enter', entry)
    else socket.connect()
  }
  function post(a: Action) {
    if (roomsUrl || directMode) peer?.send(a)
    else socket.emit('action', a)
  }
  function send(a: Action) {
    if (!connected.value || (pending.value && a.type !== 'leave') || viewer.value) return
    message.value = ''
    if (['move', 'hand', 'choose', 'resign', 'restart', 'start', 'format'].includes(a.type))
      pending.value = true
    post(a)
  }
  function put(i: number) {
    if (phase.value === 'playing')
      send({ type: 'move', ...key.value, ply: history.value.length, i })
  }
  function hand(hand: Hand) {
    if (toss.value && side.value) send({ type: 'hand', ...key.value, n: toss.value.n, hand })
  }
  function choose(side: Side) {
    if (choosing.value === me.value) send({ type: 'choose', ...key.value, side })
  }
  function restart() {
    if (host.value && room.value?.finished)
      send({ type: 'restart', edition: room.value.edition ?? 0 })
  }
  function resign() {
    if (!side.value || between.value || game.value?.result) return
    const at = key.value
    if (confirm('Bạn muốn đầu hàng ván này? Đối thủ sẽ được tính một ván thắng.'))
      send({ type: 'resign', ...at })
  }
  function leave() {
    if (!room.value || viewer.value) {
      close()
      return
    }
    if (!connected.value) {
      returnCode.value = code.value
      close()
      return
    }
    if (owner.value) {
      if (
        room.value.finished ||
        confirm('Đóng phòng sẽ ngắt kết nối của mọi người. Bạn có muốn rời phòng?')
      ) {
        if (!room.value.finished) returnCode.value = code.value
        close()
      }
      return
    }
    if (round.value && !room.value.finished) {
      if (
        confirm(
          'Đồng hồ vẫn chạy khi rời giải. Bạn có thể vào lại từ trình duyệt này, miễn là phòng còn người. Phòng trống sẽ bị xóa sau 2 phút.',
        )
      ) {
        returnCode.value = code.value
        close()
      }
    } else if (round.value) close()
    else send({ type: 'leave' })
  }
  socket.on('connect', () => {
    if (entry) socket.emit('enter', entry)
  })
  socket.on('connect_error', () => {
    message.value = 'Chưa kết nối được máy chủ. Đang thử lại…'
    pending.value = false
  })
  socket.on('disconnect', () => {
    connected.value = false
    pending.value = false
    if (snap.value) message.value = 'Mất kết nối. Đang vào lại phòng…'
  })
  function ticketReceived({ code, token }: { code: string; token: string }) {
    if (!entry) return
    entry = { ...entry, code, token }
    setCode(code)
    try {
      localStorage.setItem('caro-room-' + code, token)
    } catch {
      /* reconnect only within this page */
    }
  }
  function stateReceived(state: Snapshot) {
    const changed =
      round.value !== state.room.rounds.length || room.value?.edition !== state.room.edition
    const prior = game.value
    const latest = current(state.room)
    const own = latest?.games.find((m) => seat(m, state.me))
    if (changed || !snap.value) {
      show.value = !state.room.finished
      watchIndex.value =
        !own && latest && (spectator(state.me) || latest.final)
          ? Math.max(
              0,
              latest.games.findIndex((g) => !g.result),
            )
          : undefined
    }
    if (spectator(state.me) && !snap.value) setCode(state.room.code, true)
    if (state.room.code === returnCode.value && !spectator(state.me)) returnCode.value = ''
    const next = watchIndex.value === undefined ? own : latest?.games[watchIndex.value]
    if (
      !changed &&
      prior &&
      next &&
      prior.series?.game === next.series?.game &&
      prior.moves.length === next.moves.length
    )
      next.moves = prior.moves
    offset = state.now - Date.now()
    now.value = state.now
    if (interval === undefined)
      interval = window.setInterval(() => (now.value = Date.now() + offset), 250)
    snap.value = state
    connected.value = true
    pending.value = false
    message.value = ''
  }
  function left() {
    try {
      if (!entry?.watch) localStorage.removeItem('caro-room-' + code.value)
    } catch {
      /* session only */
    }
    close()
  }
  function notice(text: string) {
    message.value = text
    pending.value = false
    if (!snap.value) {
      if (entry?.code === returnCode.value) returnCode.value = ''
      if (entry?.token)
        try {
          localStorage.removeItem('caro-room-' + entry.code)
        } catch {
          /* session only */
        }
      entry = undefined
      socket.disconnect()
      peer?.stop()
    }
  }
  socket.on('ticket', ticketReceived)
  socket.on('chat', chat.receive)
  socket.on('state', stateReceived)
  socket.on('left', left)
  socket.on('notice', notice)
  function join(name: string, value: string, watch = false) {
    const code = value.trim().toUpperCase()
    if (!/^[A-Z2-9]{6}$/.test(code)) {
      message.value = 'Mã phòng không hợp lệ.'
      return
    }
    open.value = true
    enter({ name, code, watch, token: watch ? undefined : ticket(code), rule: 'five', seconds: 60 })
  }
  if (watchInvite || ticket(code.value)) join('', code.value, watchInvite)
  onScopeDispose(close)
  return {
    owner,
    returnCode,
    open,
    code,
    snap,
    room,
    format,
    me,
    round,
    final,
    nextFinal,
    games,
    mine,
    resting,
    liveTable,
    waitingPlayer,
    watchIndex,
    watching,
    viewer,
    canWatch,
    showGame,
    between,
    choosing,
    host,
    game,
    tableIndex,
    chat,
    side,
    active,
    show,
    history,
    position,
    phase,
    toss,
    duration,
    now,
    connected,
    pending,
    message,
    player,
    label,
    enter,
    join,
    leave,
    put,
    hand,
    choose,
    restart,
    resign,
    send,
  }
})
