import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  // No web server needed — tests use page.setContent() with inline HTML.
  projects: [
    {
      name: 'chromium-iphone13',
      use: {
        // Chromium is used here because WebKit system libraries require
        // root/sudo to install on this dev machine. The layout assertions
        // (no position:fixed, flex:1, overflow-y:auto, offsetTop=0) are
        // CSS structural checks — engine-agnostic. Real iOS keyboard
        // behaviour requires a real iPhone.
        browserName: 'chromium',
      },
    },
  ],
  reporter: [['list']],
})
