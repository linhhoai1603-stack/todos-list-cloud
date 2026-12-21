import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  use: { channel: process.env.CHROME_CHANNEL || undefined },
  reporter: 'list',
})
