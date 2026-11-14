import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import type { Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const splashDir = fileURLToPath(new URL('./src/splash/', import.meta.url))

/**
 * Writes the splash into index.html.
 *
 * The splash has to paint before any script or stylesheet exists, so its
 * markup and rules must live in the document itself. BootScreen draws the same
 * scene a moment later from the same two files; inlining them here, rather
 * than keeping a hand copy in index.html, is what stops the two from ever
 * becoming different pictures. A missing placeholder fails the build instead
 * of quietly shipping a white first frame.
 */
function inlineSplash(): Plugin {
  const slots = {
    '<!--splash:css-->': () => `<style>\n${readFileSync(`${splashDir}splash.css`, 'utf8')}\n</style>`,
    '<!--splash:html-->': () => readFileSync(`${splashDir}splash.html`, 'utf8'),
  }
  return {
    name: 'haunt:inline-splash',
    transformIndexHtml(html) {
      let out = html
      for (const [slot, read] of Object.entries(slots)) {
        if (!out.includes(slot)) throw new Error(`index.html is missing ${slot}`)
        out = out.replace(slot, read())
      }
      return out
    },
    // index.html is not in the module graph, so editing the splash would
    // otherwise need a manual reload to show up.
    handleHotUpdate({ file, server }) {
      if (file.startsWith(splashDir)) server.ws.send({ type: 'full-reload' })
    },
  }
}

export default defineConfig({
  plugins: [inlineSplash(), react(), tailwindcss()],
})
