# Store pages: drafts

**Not published, and not legal advice.** These say what the app does as of
2026-12-31. Read them through, fill in every `[…]`, and have the privacy policy and
terms checked before relying on them. Both stores need the privacy policy and the
deletion page at public web addresses.

Needed from you: `[CONTACT EMAIL]`, `[YOUR NAME OR COMPANY]`, `[COUNTRY]`,
`[MINIMUM AGE]`, and where the Supabase project is hosted (`[REGION]`).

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

## Privacy policy

*Last updated [DATE]. Haunt is run by [YOUR NAME OR COMPANY], [COUNTRY].*

**What we keep**

- **Your account:** a username, a scrambled form of your password, and the name
  friends see. We don't ask for an email address or phone number.
- **What you leave:** places and their exact position, names, notes, stories,
  feelings, photos and voice notes. Location details inside photos are removed
  before they are uploaded.
- **What you do:** places you have been near, arrived at and visited, who passed
  what to whom, your friends and requests, and invites you made.
- **Safety:** who you have blocked, and reports you send.
- **Notifications:** if you turn on news from friends, an address for your phone.

**Your location.** While you use Haunt, your position is sent to our server to show
what is near and to check that you have reached a place. We don't keep a history of
it, but we do record which places you were near. Alerts with the app closed are
worked out on your phone, and that position is not sent to us.

**Who sees what.** Friends see the area around your places, never the exact spot,
until they arrive. People further out see fog without a name. Anyone holding an
invite link you made can read your name, the place's name and your note, but not
where it is.

**Who helps us run it.** Supabase stores the data ([REGION]). Vercel hosts the
website. OpenFreeMap supplies the app's map and Esri the website's, and each sees
which map areas are loaded. Expo, Apple and Google deliver notifications. We don't
sell data, show adverts or track you across other apps.

**Deleting it.** Profile → delete account removes your account, places, photos and
notes at once. Backups expire after [BACKUP PERIOD].

**Children.** Haunt is not for anyone under [MINIMUM AGE].

**Questions, or a copy of your data:** [CONTACT EMAIL]

## Terms

- You must be [MINIMUM AGE] or older, and keep your password safe. With no email on
  the account, a forgotten one can't be reset.
- What you leave stays yours. You let us store it and show it to the people you
  chose.
- **There is no tolerance for abusive content or behaviour.** Don't leave anything
  hateful, sexual, threatening, illegal or dangerous. Don't share someone's home or
  private place without their agreement, use Haunt to follow anyone, or lead people
  somewhere unsafe or off limits.
- Any place or person can be reported or blocked in the app. We review reports within
  24 hours, and remove content and accounts that break these rules.
- You go to places at your own risk. Look where you are walking.
- Haunt comes as it is, and may change or stop. [LIABILITY AND GOVERNING LAW]

*Promising 24 hours means someone reads `supabase/maintenance/reports-check.sql`
every day.*

## Support and account deletion page

> **Help with Haunt.** Write to [CONTACT EMAIL]. We usually answer within [TIME].
>
> **Delete your account.** In the app: profile → delete account. It removes your
> account, places, photos and notes for good. If you can't get in, write to
> [CONTACT EMAIL] with your username and we'll ask you to show the account is yours.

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
