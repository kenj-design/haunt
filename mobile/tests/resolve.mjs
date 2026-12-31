import { registerHooks } from 'node:module'

// Stands in for Metro: resolves the shared-code alias and extensionless imports.
registerHooks({
  resolve(name, context, next) {
    let target = name
    if (name.startsWith('@haunt/')) target = new URL(`../../src/${name.slice(7)}`, import.meta.url).href
    if (!/^(\.|file:)/.test(target)) return next(target, context)
    for (const ending of ['', '.ts', '/index.ts']) {
      try {
        return next(target + ending, context)
      } catch {
        // Try the next spelling.
      }
    }
    return next(target, context)
  },
})
