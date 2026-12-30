import { useTemplateRef, ref, watch, onBeforeUnmount, nextTick } from 'vue'
import type { useGame } from '../stores/game'
import type { Move } from '../game/engine'
import type Board3D from '../components/Board3D.vue'

function center(el?: Element | null) {
  if (!el) return
  const r = el.getBoundingClientRect()
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, size: r.width }
}

// Cosmetic only. A cancelled flight must never cancel a committed move.
export function useDelivery(game: Pick<ReturnType<typeof useGame>, 'active' | 'history'>) {
  const board3d = useTemplateRef<InstanceType<typeof Board3D>>('board3d')
  const surface = useTemplateRef<HTMLElement>('surface')
  const hands = useTemplateRef<HTMLElement>('hands')
  const flying = ref<Move[]>([])
  const animations = new Set<Animation>()
  function clear() {
    for (const a of animations) a.cancel()
    animations.clear()
    flying.value = []
  }
  function deliver(move: Move) {
    const from = center(hands.value?.querySelector('.buddy.' + move.side + ' .token'))
    const to =
      board3d.value?.point(move.i) ??
      center(surface.value?.querySelectorAll('.flat button')[move.i])
    if (!from || !to) {
      flying.value = flying.value.filter((m) => m.i !== move.i)
      return
    }
    const chip = document.createElement('span')
    chip.className = 'airpiece ' + move.side
    chip.setAttribute('aria-hidden', 'true')
    document.body.append(chip)
    const pose = (x: number, y: number, scale: number, rotation: number) => ({
      transform:
        'translate(' + x + 'px,' + y + 'px) rotate(' + rotation + 'deg) scale(' + scale + ')',
    })
    const flight = chip.animate(
      [
        pose(from.x, from.y, from.size / 36, 0),
        pose((from.x + to.x) / 2, (from.y + to.y) / 2 - 75, 1.18, -18),
        pose(to.x, to.y, (to.size * 0.78) / 36, 0),
      ],
      { duration: 340, easing: 'cubic-bezier(.3,.1,.5,1)' },
    )
    animations.add(flight)
    function finish() {
      chip.remove()
      if (animations.delete(flight)) flying.value = flying.value.filter((m) => m.i !== move.i)
    }
    flight.onfinish = flight.oncancel = finish
  }
  watch(
    () => game.history,
    async (list, old) => {
      if (!game.active || list.length !== old.length + 1) {
        clear()
        return
      }
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
      const move = list.at(-1)!
      flying.value = [...flying.value, move]
      await nextTick()
      if (!flying.value.includes(move)) return
      if (!hands.value || !surface.value) {
        clear()
        return
      }
      deliver(move)
    },
  )
  watch(() => game.active, clear)
  onBeforeUnmount(clear)
  return { flying, clear }
}
