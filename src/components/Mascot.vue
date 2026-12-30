<script setup lang="ts">
import type { Side } from '../game/engine'
defineProps<{ side: Side; active?: boolean; held?: boolean; throwing?: boolean; won?: boolean }>()
</script>

<template>
  <svg
    class="buddy"
    :class="[side, { active, held, throwing, won }]"
    viewBox="0 0 160 140"
    aria-hidden="true"
  >
    <defs>
      <linearGradient :id="'fur' + side" x2="0" y2="1">
        <stop stop-color="#fffef6" />
        <stop offset=".72" :stop-color="side === 'X' ? '#cbf6ff' : '#ffe9ca'" />
        <stop offset="1" :stop-color="side === 'X' ? '#80c9ec' : '#ffb498'" />
      </linearGradient>
      <linearGradient :id="'suit' + side" x2=".3" y2="1">
        <stop stop-color="currentColor" />
        <stop offset="1" :stop-color="side === 'X' ? '#0081ba' : '#d23850'" />
      </linearGradient>
    </defs>
    <g stroke="#101c36" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">
      <ellipse cx="77" cy="131" rx="64" ry="6" fill="#060d1e" opacity=".45" stroke="none" />
      <g class="body">
        <path
          d="M34 119Q41 81 76 83Q108 83 116 121Q99 138 46 128Z"
          :fill="'url(#suit' + side + ')'"
        />
        <path d="M53 120Q76 91 98 120L98 129H53Z" fill="#faffff" />
        <path d="M53 94Q24 105 14 87Q12 111 37 113L27 122Q46 123 56 108" fill="currentColor" />
        <path d="M40 89Q73 105 110 86L108 102Q75 118 42 104Z" :fill="'url(#suit' + side + ')'" />
        <g class="head" :fill="'url(#fur' + side + ')'">
          <g v-if="side === 'X'">
            <path
              d="M27 62Q18 31 25 16Q34 13 57 32Q73 25 92 31Q111 14 120 15Q126 19 119 57C139 99 88 101 65 100Q10 98 27 62Z"
            />
            <path d="M32 44L31 26L47 36M101 35L114 25L113 43" fill="#ff96ab" stroke="none" />
            <path d="M62 32L65 40M75 31L76 42M87 33L85 39" stroke="#52bddd" stroke-width="6" />
            <path d="M32 73L15 68M32 79L16 82M115 69L129 64M116 75L130 77" stroke-width="3" />
          </g>
          <g v-else>
            <path d="M47 49C6 -4 57 -18 65 40L81 38C89 -10 127 -6 106 26L94 46" />
            <path
              d="M53 38Q30 0 48 14Q55 18 58 37M87 38Q95 9 105 12Q109 16 93 39"
              fill="#ff8d87"
              stroke="none"
            />
            <path d="M28 65C31 20 114 20 118 64Q132 102 72 101Q14 102 28 65Z" />
            <path
              d="M91 39l6 -10 7 11 10 3 -10 6 -4 9 -7 -10 -10 -3Z"
              fill="#ffbf47"
              stroke-width="2.5"
            />
          </g>
          <g class="eyes" fill="#101c36" stroke="none">
            <template v-if="!won">
              <ellipse v-for="x in [56, 93]" :key="x" :cx="x" cy="65" rx="6.4" ry="9" />
              <circle v-for="x in [54, 91]" :key="x" :cx="x" cy="62" r="2.6" fill="white" />
            </template>
            <path v-else d="M48 66Q55 52 62 66M87 66Q94 52 101 66" fill="none" stroke="#101c36" />
          </g>
          <path d="M42 76h6M101 76h6" stroke="#ff92a0" stroke-width="6" />
          <path d="M71 71H78L74.5 74Z" fill="#101c36" stroke-width="2" />
          <path d="M65 77Q70 83 74.5 75Q79 83 84 77" fill="none" stroke-width="3" />
          <path
            v-if="active || won"
            d="M68 80Q74 97 81 80L75 77Z"
            fill="#ff8798"
            stroke-width="2"
          />
        </g>
        <ellipse cx="50" cy="119" rx="15" ry="12" :fill="'url(#fur' + side + ')'" />
        <g class="arm">
          <path
            d="M93 118Q104 104 125 99Q141 99 136 116Q123 132 103 129Z"
            :fill="'url(#suit' + side + ')'"
          />
          <g class="token">
            <g v-if="side === 'X'" fill="none">
              <path d="M111 81l28 28m0 -28l-28 28" stroke-width="16" />
              <path d="M111 81l28 28m0 -28l-28 28" stroke="currentColor" stroke-width="10" />
              <path d="M110 79l8 8m20 -8l-8 8" stroke="white" stroke-width="2.5" />
            </g>
            <g v-else fill="none">
              <circle cx="125" cy="95" r="18" stroke-width="16" />
              <circle cx="125" cy="95" r="18" stroke="currentColor" stroke-width="10" />
              <path d="M107 89Q111 76 125 76" stroke="white" stroke-width="2.5" />
            </g>
          </g>
          <ellipse cx="127" cy="118" rx="15" ry="11" :fill="'url(#fur' + side + ')'" />
        </g>
      </g>
      <path
        v-if="active || won"
        d="M17 46l3 8 8 3 -8 3 -3 8 -3 -8 -8 -3 8 -3ZM139 27l3 9 9 3 -9 3 -3 9 -3 -9 -9 -3 9 -3Z"
        fill="#ffe277"
        stroke="none"
      />
    </g>
  </svg>
</template>

<style scoped>
.buddy {
  width: 140px;
  height: auto;
  overflow: visible;
  display: block;
}
.body,
.head,
.eyes,
.arm,
.token {
  transform-box: fill-box;
  transform-origin: center bottom;
}
.eyes {
  transform-origin: center;
  animation: blink 4.6s infinite;
}
.O .eyes {
  animation-delay: -2s;
}
.active .body {
  animation: breathe 2.5s ease-in-out infinite;
}
.active .arm {
  animation: offer 1.7s ease-in-out infinite;
}
.held .token,
.throwing .token {
  opacity: 0;
}
.held .arm {
  transform: translateY(-7px) rotate(-12deg);
  animation: none;
}
.held .head {
  transform: rotate(-7deg);
}
.throwing .arm {
  animation: throw 0.35s ease-out;
}
.throwing .body {
  animation: lean 0.35s ease-out;
}
.won .body {
  animation: cheer 0.65s ease-in-out infinite alternate;
}
@keyframes breathe {
  50% {
    transform: translateY(-3px) scaleY(1.015);
  }
}
@keyframes offer {
  50% {
    transform: translateY(-6px) rotate(5deg);
  }
}
@keyframes blink {
  0%,
  94%,
  100% {
    transform: scaleY(1);
  }
  97% {
    transform: scaleY(0.08);
  }
}
@keyframes throw {
  35% {
    transform: translate(-23px, -35px) rotate(-35deg);
  }
}
@keyframes lean {
  40% {
    transform: rotate(-10deg);
  }
}
@keyframes cheer {
  to {
    transform: translateY(-8px) rotate(5deg);
  }
}
</style>
