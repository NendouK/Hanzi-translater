import { defineConfig } from '@playwright/test'

const port = Number(process.env.HANZI_TEST_PORT || 5173)
const baseURL = 'http://localhost:' + port

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.js',
  workers: 1,
  timeout: 60_000,
  use: {
    baseURL,
    ...(process.env.HANZI_BROWSER_EXECUTABLE
      ? { launchOptions: { executablePath: process.env.HANZI_BROWSER_EXECUTABLE } }
      : { browserName: process.env.HANZI_TEST_BROWSER || 'chromium', ...(!process.env.HANZI_TEST_BROWSER ? { channel: 'chrome' } : {}) }),
    viewport: { width: 1366, height: 768 },
  },
  webServer: {
    command: 'node node_modules/vite/bin/vite.js --strictPort --port ' + port,
    url: baseURL,
    reuseExistingServer: true,
  },
})
