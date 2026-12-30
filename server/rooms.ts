import { Server } from 'socket.io'
import type { Server as HttpServer } from 'node:http'
import { randomBytes, randomInt, randomUUID } from 'node:crypto'
import {
  mkdirSync,
  readFileSync,
  writeFileSync,
  renameSync,
  readdirSync,
  unlinkSync,
} from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import {
  act,
  tick,
  view,
  type Action,
  type Room,
  type Entry,
  type Snapshot,
} from '../src/game/swiss.ts'

type State = { room: Room; keys: Record<string, string>; updated: number }
type Session = State & { connections: Map<string, string> }
const expiry = 24 * 60 * 60 * 1000
import { alphabet, startTournament, checkName } from '../src/game/lobby.ts'
export function attach(
  http: HttpServer,
  folder = process.env.CARO_DATA || join(homedir(), '.caro-3d', 'rooms'),
) {
  const io = new Server(http, {
    serveClient: false,
    maxHttpBufferSize: 4096,
    allowRequest(req, done) {
      const origin = req.headers.origin
      let ok = !origin
      try {
        if (origin) ok = new URL(origin).host === req.headers.host
      } catch {
        ok = false
      }
      done(null, ok)
    },
  })
  const rooms = new Map<string, Session>()
  const file = (code: string) => join(folder, code + '.json')
  if (folder) {
    mkdirSync(folder, { recursive: true, mode: 0o700 })
    for (const name of readdirSync(folder)) {
      if (!/^[A-Z2-9]{6}\.json$/.test(name)) continue
      try {
        const data: State = JSON.parse(readFileSync(join(folder, name), 'utf8'))
        if (data.room.code + '.json' !== name) continue
        if (Date.now() - data.updated > expiry) {
          unlinkSync(join(folder, name))
          continue
        }
        rooms.set(data.room.code, { ...data, connections: new Map() })
      } catch {
        console.warn('Không đọc được phòng', name)
      }
    }
  }
  function broadcast(s: Session, save = true) {
    const { room, keys, connections } = s
    if (save) {
      s.updated = Date.now()
      if (folder) {
        const dest = file(room.code)
        try {
          writeFileSync(dest + '.tmp', JSON.stringify({ room, keys, updated: s.updated }), {
            mode: 0o600,
          })
          renameSync(dest + '.tmp', dest)
        } catch {
          console.error('Không thể ghi phòng', room.code)
        }
      }
    }
    const online = [...connections.keys()]
    for (const [me, sid] of connections)
      io.to(sid).emit('state', {
        room: view(room, me),
        online,
        me,
        now: Date.now(),
      } satisfies Snapshot)
  }
  function remove(s: Session, id: string) {
    const sid = s.connections.get(id)
    s.connections.delete(id)
    if (sid) io.to(sid).emit('left')
    if (!s.room.rounds.length) {
      delete s.keys[id]
      s.room.players = s.room.players.filter((p) => p.id !== id)
    }
    if (!s.room.players.length) {
      rooms.delete(s.room.code)
      if (folder)
        try {
          unlinkSync(file(s.room.code))
        } catch {
          /* missing */
        }
    } else broadcast(s)
  }
  const timer = setInterval(() => {
    const now = Date.now()
    for (const [code, s] of rooms) {
      if (!s.connections.size && now - s.updated > expiry) {
        rooms.delete(code)
        if (folder)
          try {
            unlinkSync(file(code))
          } catch {
            /* missing */
          }
      } else if (tick(s.room, now)) broadcast(s)
    }
  }, 250)
  timer.unref()
  http.once('close', () => clearInterval(timer))
  io.on('connection', (socket) => {
    let session: Session | undefined,
      id = ''
    let windowStart = 0,
      count = 0
    function limited() {
      if (Date.now() - windowStart >= 1000) {
        count = 0
        windowStart = Date.now()
      }
      return ++count > 20
    }
    const reject = (message: string) => socket.emit('notice', message)
    socket.on('enter', (e: Entry) => {
      if (limited() || !e || session) return
      let s: Session | undefined
      if (e.code !== undefined) {
        if (typeof e.code !== 'string') return
        s = rooms.get(e.code)
        if (!s) return reject('Không tìm thấy phòng. Kiểm tra mã mời hoặc tạo phòng mới.')
      }
      if (e.token) {
        if (!s || typeof e.token !== 'string') return reject('Phiên không hợp lệ.')
        id = Object.keys(s.keys).find((k) => s!.keys[k] === e.token) || ''
        if (!id) return reject('Phiên đã hết hạn. Hãy vào lại bằng mã phòng.')
        const old = s.connections.get(id)
        if (old) {
          io.to(old).emit('left')
          io.sockets.sockets.get(old)?.disconnect()
        }
      } else {
        let name: string
        try {
          name = checkName(e.name, s?.room)
        } catch (e) {
          return reject((e as Error).message)
        }
        if (!s) {
          if (rooms.size >= 300) return reject('Máy chủ đã đủ phòng.')
          if (!['five', 'free'].includes(e.rule) || ![30, 60, 90].includes(e.seconds))
            return reject('Cấu hình không hợp lệ.')
          let code = ''
          do {
            code = Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join('')
          } while (rooms.has(code))
          const room: Room = {
            code,
            rule: e.rule,
            seconds: e.seconds,
            players: [],
            rounds: [],
            limit: 0,
            finished: false,
          }
          s = { room, keys: {}, connections: new Map(), updated: Date.now() }
          rooms.set(code, s)
        }
        id = randomUUID()
        s.room.players.push({ id, name })
        s.keys[id] = randomBytes(32).toString('hex')
      }
      session = s
      s.connections.set(id, socket.id)
      socket.emit('ticket', { code: s.room.code, token: s.keys[id] })
      tick(s.room, Date.now())
      broadcast(s)
    })
    socket.on('action', (a: Action) => {
      const s = session
      if (!s || s.connections.get(id) !== socket.id || !a || limited()) return
      const { room, connections } = s
      const now = Date.now()
      if (tick(room, now)) broadcast(s)
      const host = room.players[0]?.id === id
      if (a.type === 'leave') {
        remove(s, id)
        session = undefined
        return
      }
      if (host && !room.rounds.length) {
        if (a.type === 'remove' && a.id !== id && room.players.some((p) => p.id === a.id)) {
          remove(s, a.id)
          return
        }
        if (a.type === 'start') {
          if (!startTournament(room, a.limit, connections.size, now, randomInt))
            return reject('Cần đủ người kết nối và số vòng hợp lệ.')
          broadcast(s)
          return
        }
      }
      if (!act(room, id, a, now)) return reject('Thao tác không hợp lệ hoặc đã qua lượt.')
      broadcast(s)
    })
    socket.on('disconnect', () => {
      const s = session
      if (!s || s.connections.get(id) !== socket.id) return
      s.connections.delete(id)
      broadcast(s, false)
      if (!s.room.rounds.length && s.room.players[0]?.id === id) {
        setTimeout(() => {
          if (
            !s.room.rounds.length &&
            s.room.players[0]?.id === id &&
            !s.connections.has(id) &&
            s.connections.size
          ) {
            const i = s.room.players.findIndex((p) => s.connections.has(p.id))
            if (i > 0) {
              s.room.players.unshift(...s.room.players.splice(i, 1))
              broadcast(s)
            }
          }
        }, 15000).unref()
      }
    })
  })
  return io
}
