import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  workers: 3,
  use: { channel: process.env.CHROME_CHANNEL || undefined },
  reporter: 'list',
})
