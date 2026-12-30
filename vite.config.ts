import { defineConfig } from 'vite'
import { Server } from 'node:http'
import { attach } from './server/rooms.ts'
import vue from '@vitejs/plugin-vue'
export default defineConfig({
  base: './',
  plugins: [
    vue(),
    {
      name: 'caro-live',
      configureServer(s) {
        if (s.httpServer instanceof Server) attach(s.httpServer, process.env.CARO_DATA || '')
      },
      configurePreviewServer(s) {
        if (s.httpServer instanceof Server) attach(s.httpServer, process.env.CARO_DATA || '')
      },
    },
  ],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'geometry', test: /three\.core\.js/ },
            { name: 'webgl', test: /three\.module\.js/ },
          ],
        },
      },
    },
  },
})
