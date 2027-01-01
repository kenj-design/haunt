# Before launch

What is left before Haunt goes in the App Store. Philippines first; South Korea once
its own section is done. Checked against the law and Apple's pages on 2027-01-01, and
not legal advice.

## Everywhere

- [ ] Fill in `operator` and `email` in `src/legal/details.ts`, and check the country.
      Until then the privacy, terms and help pages are not published.
- [ ] Have the privacy policy and terms checked (`src/legal/pages.ts`).
- [x] Turn on the word filter (`supabase/migrations/0021_refuse_abuse.sql`).
- [ ] Rebuild the iPhone app, so sign-in is kept in the Keychain.
- [ ] Read reports every day: the terms promise an answer within 24 hours
      (`supabase/maintenance/reports-check.sql`).
- [ ] App Store Connect: age rating, with the Shared Location and Dating questions.
      Apple's date for every app is 12 January 2027.
- [ ] App Store Connect: the social media question and the privacy form
      (answers in [store-pages.md](store-pages.md)).
- [ ] A review account with a friend, and a place the reviewer can open without
      travelling.
- [ ] Try the whole app on a real iPhone, account deletion included.

## South Korea

Haunt sends people's location to its server, so Korea's Location Information Act very
likely applies. Running without the filing can mean up to 3 years in prison or a fine
of ₩30 million. **Leave South Korea unticked in App Store Connect until this is done.**

Ask and file:

- [ ] Ask the Location Information Support Center (LBS@kcup.or.kr, +82-2-588-0185):
      must a free app by someone abroad file, can they file as a foreign sole
      proprietor (개인사업자(외국인)), and do they need a Korean ID, certificate,
      business registration or address?
- [ ] Prepare the papers: a business plan, details of the servers and where they are,
      and proof of how location is protected. The form also lists a licence-tax receipt.
- [ ] File the location-based service report (위치기반서비스사업 신고) on the
      [government portal](https://www.emsit.go.kr/cp/cv/Cp1440000_0182_01Reg.do).
      It is free, and needs a login.
- [ ] Don't count on the small-business route that allows filing a month after
      launch. It needs Korean proof of status, and its form lists no foreign applicants.
- [ ] Have a Korean lawyer confirm the answers and the changes below.

Change in Haunt:

- [ ] Ask for consent to use location, apart from the terms, and say how long it is kept.
- [ ] Keep an automatic record of when location is collected and used, without the
      location itself.
- [ ] Let people pause the use of their location, take back consent, and see that record.
- [ ] Add the location details Korea asks for to the privacy policy, and a Korean
      translation of it and the terms.

Sources: [the Act](https://lawplayer.com/kr/act/009882),
[who must file](https://www.lbsc.kr/front/content/contentViewer.do?contentId=CONTENT_0000081).
