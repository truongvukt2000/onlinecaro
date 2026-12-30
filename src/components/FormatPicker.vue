<script setup lang="ts">
import type { Format } from '../game/swiss'

const model = defineModel<Format>({ required: true })
const labels: Record<Format, string> = { standard: 'Mặc định', bo1: 'BO1', bo3: 'BO3' }
</script>
<template>
  <fieldset>
    <legend>Thể thức giải</legend>
    <div>
      <label v-for="(label, key) in labels" :key="key">
        <input type="radio" name="format" v-model="model" :value="key" />
        <span>{{ label }}</span>
      </label>
    </div>
  </fieldset>
</template>
<style scoped>
fieldset {
  margin: 18px 0 0;
  padding: 0;
  min-width: 0;
  border: 0;
  font-size: 14px;
  font-weight: 600;
}
legend {
  padding: 0;
  margin-bottom: 8px;
}
div {
  display: grid;
  grid-template-columns: 1.35fr 1fr 1fr;
  gap: 6px;
}
label {
  position: relative;
}
input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0;
  margin: 0;
  cursor: pointer;
}
span {
  display: grid;
  place-items: center;
  min-height: 44px;
  border-radius: 10px;
  border: 1px solid #39506e;
  background: #0a172b;
  white-space: nowrap;
}
input:enabled:hover + span {
  border-color: var(--accent);
}
input:checked + span {
  background: #093644;
  border-color: var(--accent);
  color: var(--accent);
}
input:focus-visible + span {
  outline: 2px solid white;
  outline-offset: 2px;
}
input:disabled {
  cursor: default;
}
</style>
