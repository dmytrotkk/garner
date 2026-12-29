import { defineConfig } from 'astro/config'

export default defineConfig({
  site: 'https://garner.money',
  trailingSlash: 'never',
  devToolbar: { enabled: false },
  build: { inlineStylesheets: 'always' },
  vite: { build: { assetsInlineLimit: 0 } },
})
