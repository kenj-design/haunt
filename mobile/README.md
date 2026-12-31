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

- `metro.config.js` swaps the three shared files that only work in a browser.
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
- Arriving needs precise location. With no connection the phone keeps the arrival
  and its position, and the note opens once the server has agreed.

## Leaving a haunt

- Photos are redrawn on the phone before they are sent, which also removes the
  location saved inside them. One that can't be redrawn is refused, not sent as is.
- Each form keeps one id through every retry. After a failed send, the next try
  first checks whether the place already landed, so there is only ever one.
- The fog that closes over the screen is `src/leave/engulfShader.ts`. The hold
  takes its full time even with reduced motion on, or a touch would leave a haunt.

## Friends, passing and the profile

- Friends are added by exact handle. The sign-in username is separate: changing
  it doesn't change the handle friends see.
- Every change goes through `send()` in `src/state/AppState.tsx`. Two quick taps
  are sent once, and after a failure the next try first checks whether the change
  already landed, so a friend is never told twice.
- Friend and place invites link to the web app. Set `EXPO_PUBLIC_WEB_URL` to point
  them somewhere else.

## Invites to one place

Needs `supabase/migrations/0019_haunt_invites.sql`. The link opens a page on the web
app, `../src/screens/InvitePage.tsx`, which offers the app, the store or the browser.

- `src/invites/incoming.ts` keeps the invite on the phone through sign-up and the
  welcome. `src/invites/useInvites.ts` then asks before opening it, because any page
  can open a link in the app.
- **Through an install:** on Android the Play Store hands it over. Apple has no way
  to, so on an iPhone the person taps the link again, or pastes it on the sign-in
  page. The Android half only works with an app installed from the Play Store.
- Once the app is in the stores, set `VITE_APP_STORE_URL` and `VITE_PLAY_STORE_URL`
  on the web app. Until then the page doesn't offer a download.
- For links to open the app without the page in between, add `associatedDomains`
  (iPhone) and `intentFilters` (Android) to `app.json`, and serve Apple's and
  Google's association files. That needs the Apple team id and the Play signing key.

## The welcome

- It shows until an account has a handle: six pages, then six steps. The words are
  in `src/welcome/pages.ts`.
- The drawings come from the web app. `scripts/build-art.mjs` turns them into
  `src/art/generated.ts` and `welcome.ts`, so change them there and run it again.
- Each mark keeps its timing. `src/art/motion.ts` is the phone's version of the
  `ink-*` animations in the web app's `src/index.css`, and `src/components/InkArt.tsx`
  plays them. A new kind of movement on the web fails `pnpm art` until it is added.

## Offline

- `src/state/saved.ts` keeps the last thing the server said, so the app opens at
  once. `src/state/outbox.ts` keeps what hasn't been sent, separately for each
  account, and signing out leaves it on the phone.
- Waiting photos are copied into the app's own folder by
  `src/platform/photoShelf.ts`, since the originals can be cleared away.
- Before sending, `src/state/sendWaiting.ts` reads the server's side again and skips
  whatever already landed. Changes go oldest first. One the server refuses stays in
  the list, to try again or let go.
- Map streets show offline only where the phone has already loaded them.

## Nearby alerts

- The phone does the work. It is given up to twenty circles, the zones already on
  the map, and wakes `src/alerts/phone.ts` when it enters one. No position is sent
  anywhere, and it works without a signal.
- `src/alerts/rules.ts` picks the circles: places left by someone else that this
  person hasn't been to. Never one under `???`.
- They need "Always" location. Don't trust a "no" from the question that asks for
  it: `expo-location` can answer while the question is still on screen.
- **The iPhone simulator can't watch an area.** Test this on a real phone, by
  walking, with the app closed.

## News on a locked phone

Written, but switched off until push is set up. Until then the Alerts page doesn't
offer it. It needs a paid Apple developer account:

1. Run `supabase/migrations/0018_push.sql`.
2. Run `npx eas-cli init`, which puts a project id in `app.json`.
3. In `app.json`, set `enableRemoteNotifications` to `true`.
4. Give Expo the keys with `npx eas-cli credentials`: an Apple push key, and a
   Firebase key for Android.
5. Build the app again.

## Reporting, blocking and deleting

- These need `supabase/migrations/0017_blocks_reports_deletion.sql`. Before it is
  run, the app says "this isn’t ready yet" and changes nothing.
- The calls are in `../src/data/supabase/supabaseSafety.ts`. The web app doesn't
  use them yet, but a block holds there too, because the server enforces it.
- A reported place leaves only the reporter's map. Someone has to read the reports:
  `../supabase/maintenance/reports-check.sql` lists them.
- Deleting an account removes the photos first, then the account.

## Before the stores

Drafts of the listing, privacy policy, terms, support and deletion pages are in
`../docs/store-pages.md`. They need your details, a check, and a public address.
