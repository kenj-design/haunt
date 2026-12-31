# Haunt for iPhone and Android

An Expo app on the same Supabase project as the web app.

It needs its own build, not Expo Go, because the map is a native library.

## Running it

Xcode 26.4 or later for iPhone, Android Studio for Android, Node 22.13+ and pnpm.
Run these from `mobile/`:

```bash
cp .env.example .env.local
```

```bash
pnpm install
```

```bash
pnpm ios
```

The first build is slow. After that, `pnpm start` is enough unless a native
package or `app.json` changes.

| Command | |
| --- | --- |
| `pnpm ios` / `pnpm android` | Build and open in the simulator |
| `pnpm start` | Dev server for a build that is already installed |
| `pnpm typecheck` / `pnpm test` | Types, and the map's rules |
| `pnpm art` | Redraw `src/art/generated.ts` from the web app's SVGs |

## How it shares code

`@haunt/*` is the web app's `../src`. The domain rules, Supabase calls and map
style are imported from there, not copied, so **a change in `src/domain`,
`src/data` or `src/lib` changes this app too**.

- `metro.config.js` swaps the two shared files that only work in a browser build.
- `src/platform/install.ts` supplies the browser features the rest expect.

## The map

- The fog is `src/map/fogShader.ts`, a port of the shader in the web app's
  `HauntShader.tsx`. Change them together.
- OpenStreetMap's license requires a visible credit. It shows for five seconds,
  then stays under account → About the map. Keep both.
- A place with no photo shows its own fog or sign. The web app uses Esri satellite
  tiles there, which aren't cleared for a released app.

## Opening a haunt

- The server decides whether someone has arrived, and sends the note only then.
  Nothing on the phone can show it early.
- The fog over a note is the map's own shader. `u_clear` lifts it.
- Arriving needs precise location and a connection. The web app can hold an
  arrival until it is back online; this one asks people to try again.

## Not here yet

Leaving a haunt, adding a story, passing one on, friends, the profile and its
keepsakes, the full welcome, and offline use. The web app still does all of these.
