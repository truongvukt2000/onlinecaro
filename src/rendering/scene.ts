import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { type Position, valid } from '../game/engine'

export type View = {
  p: Position
  last?: number
  hidden: number[]
  selected?: number
  locked: boolean
  top: boolean
  pan: boolean
  reset: number
}
export const world = (i: number) => [(i % 15) - 7, Math.floor(i / 15) - 7]
export const cell = (x: number, z: number) =>
  x < -7.5 || z < -7.5 || x >= 7.5 || z >= 7.5 ? -1 : Math.floor(x + 7.5) + 15 * Math.floor(z + 7.5)
export function createScene(
  canvas: HTMLCanvasElement,
  read: () => View,
  pick: (i: number) => void,
) {
  const context = canvas.getContext('webgl2', { antialias: true, alpha: true })
  if (!context) throw Error('WebGL2')
  const renderer = new T.WebGLRenderer({ canvas, context, alpha: true, antialias: true })
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-11, 11, 11, -11, 0.1, 100)
  const orbit = new OrbitControls(camera, canvas)
  orbit.enablePan = false
  orbit.enableZoom = false
  orbit.maxPolarAngle = 1.05
  orbit.minPolarAngle = 0.001
  orbit.rotateSpeed = 0.6
  const light = new T.DirectionalLight(0xfffaf1, 2.1)
  light.position.set(-5, 12, 3)
  scene.add(light, new T.HemisphereLight(0xffffff, 0xffe4df, 1.85))
  function slab(w: number, h: number, y: number, color: number) {
    const m = new T.Mesh(
      new RoundedBoxGeometry(w, h, w, 3, 0.105),
      new T.MeshStandardMaterial({ color }),
    )
    m.position.y = y
    scene.add(m)
  }
  slab(15.68, 0.44, -0.39, 0xa58360)
  slab(15.68, 0.32, -0.16, 0xf6e8cd)
  const marks: number[] = []
  for (let n = -7.5; n <= 7.5; n++) {
    marks.push(n, 0.006, -7.5, n, 0.006, 7.5, -7.5, 0.006, n, 7.5, 0.006, n)
  }
  const grid = new T.BufferGeometry()
  grid.setAttribute('position', new T.Float32BufferAttribute(marks, 3))
  scene.add(new T.LineSegments(grid, new T.LineBasicMaterial({ color: 0xa19380 })))
  function batch(geo: T.BufferGeometry, material: T.Material) {
    const mesh = new T.InstancedMesh(geo, material, 225)
    mesh.frustumCulled = false
    mesh.count = 0
    scene.add(mesh)
    return mesh
  }
  const basic = (color: number) => new T.MeshBasicMaterial({ color })
  const tile = new T.PlaneGeometry(0.96, 0.96).rotateX(-Math.PI / 2)
  const gold = batch(tile, basic(0xffd15c)),
    hint = batch(tile, basic(0x83e6f5))
  const border = batch(
    new T.RingGeometry(0.4, 0.465, 4, 1, Math.PI / 4).rotateX(-Math.PI / 2).scale(1.48, 1, 1.48),
    basic(0x364664),
  )
  const shadow = batch(
    new T.CircleGeometry(0.46, 20).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      color: 0x412415,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    }),
  )
  function piece(cross: boolean) {
    const geo = cross
      ? mergeGeometries(
          [-1, 1].map((d) =>
            new RoundedBoxGeometry(0.195, 0.19, 0.95, 1, 0.065).rotateY((d * Math.PI) / 4),
          ),
        )
      : new T.TorusGeometry(0.32, 0.099, 7, 24).rotateX(-Math.PI / 2)
    return [
      batch(geo, basic(cross ? 0x005172 : 0x912932)),
      batch(geo, new T.MeshPhongMaterial({ color: cross ? 0x00bcdf : 0xff6057, shininess: 32 })),
    ]
  }
  const X = piece(true),
    O = piece(false)
  const batches = [...X, ...O, gold, hint, border, shadow]
  const matrix = new T.Matrix4()
  function stamp(m: T.InstancedMesh, i: number, y: number, size = 1, offset = 0) {
    const [x, z] = world(i)
    matrix.makeScale(size, size, size).setPosition(x, y, z + offset)
    m.setMatrixAt(m.count++, matrix)
    m.instanceMatrix.needsUpdate = true
  }
  let hover = -1,
    frame = 0,
    start = -Infinity,
    dirty = true
  function draw() {
    frame = 0
    const { p, last, selected, locked } = read()
    const t = Math.min(1, (performance.now() - start) / 190)
    if (dirty) {
      dirty = t < 1
      for (const m of batches) m.count = 0
      p.board.forEach((s, i) => {
        if (!s || read().hidden.includes(i)) return
        const rise = i === last ? 0.58 * (1 - t) ** 2 : 0
        const [rim, body] = s === 'X' ? X : O
        stamp(shadow, i, 0.024, 1, 0.055)
        stamp(rim, i, 0.117 + rise, 1.09)
        stamp(body, i, 0.186 + rise)
      })
      for (const i of p.lines.flat()) stamp(gold, i, 0.012)
      if (last !== undefined && !read().hidden.includes(last)) stamp(border, last, 0.021)
      const preview = selected ?? hover
      if (!locked && valid(p.board, preview)) {
        stamp(hint, preview, 0.014)
        if (selected !== undefined) stamp((p.turn === 'X' ? X : O)[1], preview, 0.15, 0.78)
      }
    }
    renderer.render(scene, camera)
    if (t < 1) schedule()
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(draw)
  }
  function fit() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.setSize(w, h, false)
    const extent = read().top ? 8.15 : 11.45
    const a = w / h
    camera.top = extent * Math.max(1 / a, read().top ? 1 : 0.89)
    camera.bottom = -camera.top
    camera.right = camera.top * a
    camera.left = -camera.right
    camera.updateProjectionMatrix()
    schedule()
  }
  function reset() {
    camera.position.set(
      ...((read().top ? [0, 24, 0.024] : [9, 19, 14]) as [number, number, number]),
    )
    orbit.enabled = !read().top && !read().pan
    canvas.style.touchAction = read().pan ? 'pan-x pan-y' : 'none'
    orbit.update()
    fit()
  }
  const ray = new T.Raycaster(),
    plane = new T.Plane(new T.Vector3(0, 1, 0), 0)
  function locate(e: PointerEvent) {
    const r = canvas.getBoundingClientRect()
    ray.setFromCamera(
      new T.Vector2(
        ((e.clientX - r.left) * 2) / r.width - 1,
        1 - ((e.clientY - r.top) * 2) / r.height,
      ),
      camera,
    )
    const v = ray.ray.intersectPlane(plane, new T.Vector3())
    return v ? cell(v.x, v.z) : -1
  }
  let down: PointerEvent | undefined
  const events = new AbortController(),
    opt = { signal: events.signal }
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      down = e.isPrimary && e.button === 0 ? e : undefined
      canvas.setPointerCapture(e.pointerId)
    },
    opt,
  )
  function dragged(e: PointerEvent) {
    return (
      !down ||
      down.pointerId !== e.pointerId ||
      Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) > 6
    )
  }
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (dragged(e)) down = undefined
      const i = e.pointerType === 'mouse' && !e.buttons ? locate(e) : -1
      if (hover !== i) {
        hover = i
        dirty = true
        schedule()
      }
    },
    opt,
  )
  canvas.addEventListener(
    'pointerleave',
    () => {
      hover = -1
      dirty = true
      schedule()
    },
    opt,
  )
  canvas.addEventListener(
    'pointercancel',
    () => {
      down = undefined
    },
    opt,
  )
  canvas.addEventListener(
    'pointerup',
    (e) => {
      if (!dragged(e) && !read().locked) {
        const i = locate(e)
        if (valid(read().p.board, i)) pick(i)
      }
      down = undefined
    },
    opt,
  )
  orbit.addEventListener('change', schedule)
  const observer = new ResizeObserver(fit)
  observer.observe(canvas)
  window.addEventListener('resize', fit, opt)
  reset()
  return {
    reset,
    point(i: number) {
      const [x, z] = world(i)
      const v = new T.Vector3(x, 0.15, z).project(camera)
      const r = canvas.getBoundingClientRect()
      return {
        x: r.left + ((v.x + 1) * r.width) / 2,
        y: r.top + ((1 - v.y) * r.height) / 2,
        size: r.width / (camera.right - camera.left),
      }
    },
    update(animate: boolean) {
      hover = -1
      dirty = true
      start =
        animate && !matchMedia('(prefers-reduced-motion: reduce)').matches
          ? performance.now()
          : -Infinity
      schedule()
    },
    dispose() {
      events.abort()
      observer.disconnect()
      orbit.removeEventListener('change', schedule)
      orbit.dispose()
      cancelAnimationFrame(frame)
      scene.traverse((m) => {
        if (m instanceof T.Mesh || m instanceof T.LineSegments) {
          m.geometry.dispose()
          m.material.dispose()
        }
        if (m instanceof T.InstancedMesh) m.dispose()
      })
      renderer.dispose()
    },
  }
}
