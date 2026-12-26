import { existsSync } from 'node:fs'
import { defineConfig } from '@playwright/test'

const macChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const executablePath =
  process.env.PLAYWRIGHT_EXECUTABLE_PATH || (existsSync(macChrome) ? macChrome : undefined)
const baseURL = 'http://127.0.0.1:46183'
export default defineConfig({
  testDir: './tests',
  testMatch: '*.spec.ts',
  workers: 1,
  timeout: 30000,
  reporter: 'list',
  use: {
    baseURL,
    locale: 'zh-CN',
    viewport: { width: 1440, height: 900 },
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'Chrome', use: { browserName: 'chromium', launchOptions: { executablePath } } },
    ...(process.env.WEBKIT_EXECUTABLE_PATH
      ? [
          {
            name: 'WebKit',
            use: {
              browserName: 'webkit' as const,
              launchOptions: { executablePath: process.env.WEBKIT_EXECUTABLE_PATH },
            },
          },
        ]
      : []),
  ],
  webServer: {
    command: 'pnpm preview --port 46183 --strictPort',
    url: baseURL,
  },
})
