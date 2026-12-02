import { defineConfig } from '@playwright/test'
import base from './playwright.config.js'

export default defineConfig({
  ...base,
  testDir: './tests/acceptance',
  outputDir: '.test-results/acceptance',
  timeout: 120000,
  use: { ...base.use, actionTimeout: 10000 },
  webServer: base.webServer.map(server => server.url.includes(':18080')
    ? { ...server, env: { MALL_DEMO_SEED: 'true' } }
    : server),
})
