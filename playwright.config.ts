import { defineConfig } from '@playwright/test'
const pages = process.env.TEST_PAGES === '1'
// Same browser tests, with online rooms on a local copy of the Cloudflare worker.
const cloud = process.env.TEST_CLOUD === '1'
export default defineConfig({
  testDir: 'tests/e2e',
  workers: cloud ? 4 : 1,
  fullyParallel: cloud,
  timeout: 60000,
  use: {
    baseURL: pages
      ? 'https://truongvukt2000.github.io/onlinecaro/'
      : cloud
        ? 'http://127.0.0.1:4184'
        : 'http://127.0.0.1:4183',
    viewport: { width: 1440, height: 900 },
    channel: process.env.EDGE_GPU ? 'msedge' : undefined,
    launchOptions: {
      args: process.env.EDGE_GPU ? ['--enable-gpu'] : ['--enable-unsafe-swiftshader'],
    },
  },
  webServer:
    pages || process.env.ROOMS_URL
      ? undefined
      : cloud
        ? [
            {
              command:
                'npm run worker:dev -- --port 8787 --persist-to .wrangler/test --var ORIGINS:http://127.0.0.1:4184 --var EMPTY_SECONDS:5',
              url: 'http://127.0.0.1:8787',
            },
            {
              command:
                'npx vite build --outDir dist-cloud && npx vite preview --outDir dist-cloud --host 127.0.0.1 --port 4184 --strictPort',
              env: { VITE_ROOMS_URL: 'http://127.0.0.1:8787' },
              url: 'http://127.0.0.1:4184',
            },
          ]
        : {
            command: 'npm start',
            env: { HOST: '127.0.0.1', PORT: '4183', CARO_DATA: ':memory:', EMPTY_SECONDS: '5' },
            url: 'http://127.0.0.1:4183',
          },
})
