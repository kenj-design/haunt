import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import type { Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { details, legalReady } from './src/legal/details'
import { legalPages } from './src/legal/pages'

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

/** Cache only the versioned app shell, never API responses or private media. */
function offlineShell(): Plugin {
  return {
    name: 'haunt:offline-shell',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const assets = Object.keys(bundle).filter((name) => name === 'index.html' || name.startsWith('assets/')).map((name) => `/${name}`)
      const files = [...assets, '/manifest.webmanifest', '/icon-512.png']
      const version = createHash('sha256').update(files.join('\n')).digest('hex').slice(0, 12)
      const source = `const CACHE = 'haunt-shell-${version}';
const FILES = ${JSON.stringify(files)};
self.addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', event => event.waitUntil((async () => {
  const old = (await caches.keys()).filter(name => name.startsWith('haunt-shell-'));
  await Promise.all(old.slice(0, -2).map(name => caches.delete(name)));
  await self.clients.claim();
})()));
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET') return;
  if (url.hostname === 'tiles.openfreemap.org') {
    const cache = caches.open('haunt-public-map-v1');
    const update = cache.then(async store => {
      const response = await fetch(request);
      if (response.ok) {
        await store.put(request, response.clone());
        const keys = await store.keys();
        if (keys.length > 128) await store.delete(keys[0]);
      }
      return response;
    });
    event.waitUntil(update.catch(() => undefined));
    event.respondWith(cache.then(store => store.match(request)).then(cached => cached || update));
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.open(CACHE).then(cache => cache.match('/index.html'))));
  } else if (FILES.includes(url.pathname) || url.pathname.startsWith('/assets/')) {
    event.respondWith(caches.match(url.pathname).then(hit => hit || fetch(request)));
  }
});`
      this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    },
  }
}

/** Writes /privacy, /terms and /help, once `src/legal/details.ts` is filled in. */
function publicPages(): Plugin {
  const pages = legalReady ? legalPages(details) : {}
  return {
    name: 'haunt:public-pages',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const html = pages[`${request.url?.split('?')[0].slice(1)}.html`]
        if (!html) return next()
        response.setHeader('Content-Type', 'text/html; charset=utf-8')
        response.end(html)
      })
    },
    generateBundle() {
      if (!legalReady) this.warn('no privacy, terms or help page: fill in src/legal/details.ts')
      for (const [fileName, source] of Object.entries(pages)) this.emitFile({ type: 'asset', fileName, source })
    },
  }
}

export default defineConfig({
  plugins: [inlineSplash(), react(), tailwindcss(), publicPages(), offlineShell()],
})
