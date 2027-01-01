/**
 * What stands in for a photo: a place's own fog while it is sealed, its drawn
 * sign once visited, the same as the phone app. Drawn here as a small picture, so
 * it costs no request and nobody else learns which place was looked at.
 */
import { HAUNT_SYMBOLS } from '../components/HauntSymbol'
import type { Haunt } from '../domain'
import { stringSeed } from './seed'

export type PlaceArt = Pick<Haunt, 'id' | 'status' | 'visibility' | 'shroudSeed' | 'sigilPath'>

const picture = (inside: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" preserveAspectRatio="xMidYMid slice">${inside}</svg>`,
  )}")`

/** Smoke thinning towards the edges, never the same twice and always the same for one place. */
function fog(seed: number) {
  const pockets = Array.from({ length: 5 }, (_, index) => {
    const turn = seed * 1.7 + index * 2.4
    const out = 18 + ((seed * 7 + index * 13) % 22)
    return `<circle cx="${(100 + Math.cos(turn) * out).toFixed(1)}" cy="${(96 + Math.sin(turn) * out).toFixed(1)}" r="${28 + ((seed * 5 + index * 11) % 18)}"/>`
  }).join('')
  return picture(
    `<defs><filter id="s" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency=".017" numOctaves="4" seed="${seed}"/>` +
      '<feColorMatrix values="0 0 0 0 .45  0 0 0 0 .56  0 0 0 0 .68  2.6 0 0 0 -.72"/></filter>' +
      '<filter id="b" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="17"/></filter>' +
      `<mask id="m"><g fill="#fff" filter="url(#b)">${pockets}</g></mask></defs>` +
      '<rect width="200" height="200" fill="#0e0f12"/><g mask="url(#m)"><rect width="200" height="200" filter="url(#s)"/></g>',
  )
}

/** Fills a thumbnail; on a large card it sits small and fine above the name. */
function sign(path: Haunt['sigilPath'], large: boolean) {
  const line = (path?.length ? path : HAUNT_SYMBOLS[0].path)
    .map(({ x, y, move }, index) => `${index === 0 || move ? 'M' : 'L'}${(70 + x * 60).toFixed(1)} ${(66 + y * 60).toFixed(1)}`)
    .join('')
  return picture(
    `<rect width="200" height="200" fill="#111214"/><g transform="${large ? 'translate(18 4) scale(.82)' : 'translate(-70 -70) scale(1.7)'}" fill="none" stroke="#f1f0eb" stroke-linecap="round" stroke-linejoin="round">` +
      `<path d="M100.5 61c20-1 36 15 36.5 34.5.8 20-15 37-34.5 38C81 134 64 119 62.5 99.5 61 79.5 76 63 96 61.5" stroke-width="${large ? 0.6 : 1}" opacity=".65"/>` +
      `<path d="${line}" stroke-width="${large ? 1 : 2}"/></g>`,
  )
}

export const showsSign = (haunt: PlaceArt) => haunt.status === 'visited' && haunt.visibility !== 'fof'

export function placeArt(haunt: PlaceArt, large = false): string {
  return showsSign(haunt)
    ? sign(haunt.sigilPath, large)
    : fog((haunt.shroudSeed ?? stringSeed(haunt.id) % 17) + 1)
}
