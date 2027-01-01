# Store pages: drafts

Everything left to do is in [launch.md](launch.md).

**Not legal advice.** Have the privacy policy and terms checked before relying on
them. Launching in the Philippines and South Korea first; ages 16 and up.

## Listing

**Name:** Haunt
**Subtitle:** Places kept for friends
**Description:**

> Some places stay with you: a bench, a rooftop, a stretch of shore. Haunt lets you
> keep them on a private map and hand them to one friend at a time.
>
> Leave a note, a photo or a feeling. Your friend sees only fog over the area. The
> note stays sealed until they are standing there.
>
> No feed, no likes, no directory. People find you only if you give them your name.

## Privacy policy, terms and help

These are real pages now: `src/legal/pages.ts` has the words, and the website serves
them at `/privacy`, `/terms` and `/help`. Account deletion is `/help#delete`. Fill in
`operator` and `email` in `src/legal/details.ts`: until both are there, the pages are
not published and the app shows no links to them.

*Promising 24 hours means someone reads `supabase/maintenance/reports-check.sql`
every day.*

## Answers for the store forms

| Question | Answer |
| --- | --- |
| Data linked to the person | precise location, photos, other user content, user ID, contacts (the friends list). The same list is in `mobile/app.json`; change both together. Add audio if the app gets voice notes, and device ID when news from friends is turned on |
| Used for tracking | no |
| Encrypted on the way | yes |
| Can be deleted | yes, in the app and on request |
| Content from users | yes, with reporting and blocking |
| Background location | tells you when you walk near a place a friend left |
| Reviewer access | make a review account with a friend and a place near Apple and Google's offices |
