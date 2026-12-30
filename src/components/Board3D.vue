<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { createScene, type View } from '../rendering/scene'
const props = defineProps<View>()
const emit = defineEmits<{ pick: [number]; fail: [] }>()
const canvas = ref<HTMLCanvasElement>()
let scene: ReturnType<typeof createScene> | undefined
onMounted(() => {
  try {
    scene = createScene(
      canvas.value!,
      () => props,
      (i) => emit('pick', i),
    )
  } catch {
    emit('fail')
  }
})
watch(
  () => [props.top, props.reset, props.pan],
  () => scene?.reset(),
)
watch(
  () => [props.p, props.selected, props.locked, props.hidden],
  ([p], [old]) => scene?.update(p !== old),
)
defineExpose({ point: (i: number) => scene?.point(i) })
onBeforeUnmount(() => scene?.dispose())
</script>
<template>
  <canvas
    ref="canvas"
    aria-label="Bàn cờ 3D"
    @webglcontextlost.prevent="emit('fail')"
    style="display: block; width: 100%; height: 100%; touch-action: none"
  ></canvas>
</template>
