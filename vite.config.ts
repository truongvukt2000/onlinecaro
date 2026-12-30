import { defineConfig, type PreviewServer, type ViteDevServer } from 'vite'
import { Server } from 'node:http'
import { attach } from './server/rooms.ts'
import vue from '@vitejs/plugin-vue'
function live(s: ViteDevServer | PreviewServer) {
  if (s.httpServer instanceof Server)
    s.middlewares.use('/rooms', attach(s.httpServer, process.env.CARO_DATA || ''))
}
export default defineConfig({
  base: './',
  plugins: [
    vue(),
    {
      name: 'caro-live',
      configureServer: live,
      configurePreviewServer: live,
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
