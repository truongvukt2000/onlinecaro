import { defineConfig } from '@playwright/test'
const pages = process.env.TEST_PAGES === '1'
export default defineConfig({
  testDir: 'tests/e2e',
  workers: 1,
  timeout: 60000,
  use: {
    baseURL: pages ? 'https://truongvukt2000.github.io/onlinecaro/' : 'http://127.0.0.1:4183',
    viewport: { width: 1440, height: 900 },
    channel: process.env.EDGE_GPU ? 'msedge' : undefined,
    launchOptions: {
      args: process.env.EDGE_GPU ? ['--enable-gpu'] : ['--enable-unsafe-swiftshader'],
    },
  },
  webServer: pages
    ? undefined
    : {
        command: 'npm start',
        env: { HOST: '127.0.0.1', PORT: '4183', CARO_DATA: ':memory:' },
        url: 'http://127.0.0.1:4183',
      },
})
