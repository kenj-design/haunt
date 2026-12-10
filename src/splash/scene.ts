/**
 * The splash scene, as index.html already has it.
 *
 * vite.config.ts writes the scene into the document so it can paint before any
 * script; BootScreen then carries on drawing the same picture. Importing the
 * file again with `?raw` would put a second copy, some seventy kilobytes of
 * SVG, into the script every phone has to download and parse before anything
 * moves. So the markup is read out of the page instead, once, before React
 * mounts over it. The build fails if the page is missing it (see inlineSplash).
 */
let scene: string | null = null

/** Read the inline splash before React replaces it. Call before render. */
export function captureSplashScene() {
  if (scene !== null) return
  const inline = document.getElementById('boot-splash')
  scene = inline ? inline.innerHTML.replace(/<!--[\s\S]*?-->/g, '') : ''
}

export function splashScene() {
  return scene ?? ''
}
