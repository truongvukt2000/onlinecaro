<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { AudioLines, Play, Send, Volume2, VolumeX, X } from '@lucide/vue'
import { voicePhrases, type VoiceId } from '../game/chat'
import type { ChatVoices } from '../chatVoices'

const { voices } = defineProps<{ voices: ChatVoices; disabled: boolean; wait: number }>()
const emit = defineEmits<{ send: [voice: VoiceId]; close: [] }>()
const selected = ref<VoiceId>()
const picker = ref<HTMLElement>()

function choose(id: VoiceId) {
  selected.value = id
  void voices.play(id)
}
onMounted(() =>
  picker.value?.querySelector<HTMLButtonElement>('.phrase')?.focus({ preventScroll: true }),
)
</script>

<template>
  <div
    id="voice-picker"
    ref="picker"
    role="group"
    aria-label="Câu thoại nhanh"
    @keydown.esc.stop="emit('close')"
  >
    <div class="voice-title">
      <AudioLines /> Câu thoại
      <button
        :aria-label="voices.enabled ? 'Tắt giọng chat' : 'Bật giọng chat'"
        :title="voices.enabled ? 'Tắt giọng chat' : 'Bật giọng chat'"
        @click="voices.toggle"
      >
        <Volume2 v-if="voices.enabled" /><VolumeX v-else />
      </button>
      <button aria-label="Đóng bảng câu thoại" @click="emit('close')"><X /></button>
    </div>
    <div class="phrases">
      <button
        v-for="(text, id) in voicePhrases"
        :key="id"
        class="phrase"
        :aria-pressed="id === selected"
        :class="{ on: id === selected }"
        @click="choose(id)"
      >
        <AudioLines v-if="voices.playing === id" />
        <Play v-else />
        {{ text }}
      </button>
    </div>
    <div class="voice-footer">
      <span role="status">
        {{
          !voices.master
            ? 'Loa game đang tắt'
            : !voices.enabled
              ? 'Giọng chat đang tắt'
              : voices.error || (selected ? 'Bấm Gửi để cả bàn nghe' : 'Chọn câu để nghe thử')
        }}
      </span>
      <button
        class="send-voice"
        :disabled="!selected || disabled || wait > 0"
        aria-label="Gửi câu thoại"
        @click="selected && emit('send', selected)"
      >
        <Send />{{ wait ? 'Chờ ' + wait + 's' : 'Gửi' }}
      </button>
    </div>
  </div>
</template>
<style scoped>
#voice-picker {
  position: absolute;
  z-index: 2;
  bottom: 89px;
  inset-inline: 0;
  border: 1px solid #406080;
  background: linear-gradient(145deg, #182c45, #0c192d);
  border-radius: 16px;
  padding: 6px 12px 12px;
  box-shadow: 0 12px 36px #02091699;
}
.voice-title,
.voice-footer {
  display: flex;
  align-items: center;
  gap: 6px;
}
.voice-title {
  font-size: 14px;
  font-weight: 700;
  margin: 0 -4px 6px 2px;
}
.voice-title > svg {
  color: var(--accent);
}
.voice-title button {
  background: transparent;
  padding: 0;
  min-height: 36px;
  width: 36px;
  border: none;
}
.voice-title button:first-of-type {
  margin-left: auto;
}
.voice-title button:hover {
  background: #25405d;
}
.phrases {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
}
.phrase {
  justify-content: flex-start;
  gap: 6px;
  font-size: 13px;
  min-height: 46px;
  padding: 4px 9px;
  text-align: left;
}
.phrase svg {
  width: 15px;
  color: var(--accent);
}
.voice-footer {
  margin-top: 10px;
  justify-content: space-between;
  font-size: 12px;
  color: var(--muted);
}
.send-voice {
  color: #062131;
  background: var(--accent);
  min-height: 40px;
  min-width: 88px;
  gap: 7px;
  padding: 0 10px;
  white-space: nowrap;
}
.send-voice:hover:not(:disabled) {
  background: #8df5ff;
}
@media (max-width: 760px) {
  #voice-picker {
    position: relative;
    bottom: auto;
    box-shadow: none;
  }
  .voice-title button,
  .send-voice {
    min-height: 44px;
  }
}
@media (max-width: 375px), (760px < width <= 920px) {
  #voice-picker {
    padding-inline: 8px;
  }
  .phrase {
    padding-inline: 6px;
    font-size: 12px;
  }
}
</style>
