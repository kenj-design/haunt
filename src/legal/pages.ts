/** The public pages the app stores ask for, as plain HTML that needs no script. */
import type { details as Details } from './details.ts'

const escape = (text: string) =>
  text.replace(/[&<>"]/g, (mark) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[mark] ?? mark)

const page = (title: string, body: string) => `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#0b0b0d">
<title>${title} · Haunt</title>
<style>
body{margin:0;background:#0b0b0d;color:#c9c9cd;font:17px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
main{max-width:640px;margin:0 auto;padding:48px 20px 80px}
h1,h2,strong{color:#f4f4f6}h1{font-size:32px;line-height:1.15;letter-spacing:-.03em}h2{margin-top:36px;font-size:20px}
a{color:#f4f4f6}li{margin:8px 0}nav{display:flex;gap:20px;margin-bottom:40px}.small{color:#9a9aa2;font-size:15px}
</style>
</head>
<body><main>
<nav><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/help">Help</a></nav>
${body}
</main></body>
</html>
`

export function legalPages(raw: typeof Details): Record<string, string> {
  const operator = escape(raw.operator)
  const country = escape(raw.country)
  const email = escape(raw.email)
  const mail = `<a href="mailto:${email}">${email}</a>`
  const updated = `<p class="small">Last updated ${escape(raw.updated)}. Haunt is run by ${operator}, ${country}.</p>`

  return {
    'privacy.html': page('Privacy', `<h1>Privacy</h1>${updated}
<h2>What we keep</h2>
<ul>
<li><strong>Your account:</strong> a username, a scrambled form of your password, and the name friends see. We don’t ask for an email address or phone number.</li>
<li><strong>What you leave:</strong> places and their exact position, names, notes, stories, feelings, drawings and photos. Location details inside photos are removed before they are uploaded.</li>
<li><strong>What you do:</strong> places you have been near, arrived at and visited, who passed what to whom, your friends and requests, and invites you made.</li>
<li><strong>Safety:</strong> who you have blocked, and reports you send.</li>
<li><strong>Notifications:</strong> if you turn on news from friends, an address for your phone.</li>
</ul>
<p>We use all of this to run Haunt and keep it safe, and for nothing else.</p>
<h2>Your location</h2>
<p>While you use Haunt, your position is sent to our server to show what is near and to check that you have reached a place. We don’t keep a history of it, but we do record which places you were near. Alerts with the app closed are worked out on your phone, and that position is not sent to us.</p>
<p>You can use Haunt without sharing your location by picking places by hand on the map, and you can turn location off at any time in your phone’s settings.</p>
<h2>Who sees what</h2>
<p>Friends see the area around your places, never the exact spot, until they arrive. People further out see fog without a name. Anyone holding an invite link you made can read your name, the place’s name and your note, but not where it is.</p>
<h2>Who helps us run it</h2>
<p>Supabase stores the data. Vercel hosts the website. OpenFreeMap supplies the app’s map and Esri the website’s, and each sees which map areas are loaded. Expo, Apple and Google deliver notifications. These companies may handle data outside your country. We don’t sell data, show adverts or track you across other apps.</p>
<h2>How long we keep it, and deleting it</h2>
<p>We keep your data while you have an account. In the app, profile → delete account removes your account, places, photos and notes at once. Copies in our provider’s backups go when those backups expire. A report you made about somebody else is kept, without your name.</p>
<h2>Your choices</h2>
<p>Write to us to see, correct or get a copy of your data, to have it deleted, or to withdraw your consent. You can also complain to your country’s data protection authority.</p>
<h2>Age</h2>
<p>Haunt is not for anyone under ${raw.minimumAge}. If we learn that someone younger has an account, we remove it.</p>
<h2>Questions</h2>
<p>${operator}, ${mail}</p>`),

    'terms.html': page('Terms', `<h1>Terms</h1>${updated}
<ul>
<li>You must be ${raw.minimumAge} or older, and keep your password safe. With no email on the account, a forgotten one can’t be reset.</li>
<li>What you leave stays yours. You let us store it and show it to the people you chose.</li>
<li><strong>There is no tolerance for abusive content or behaviour.</strong> Don’t leave anything hateful, sexual, threatening, illegal or dangerous. Don’t share someone’s home or private place without their agreement, use Haunt to follow anyone, or lead people somewhere unsafe or off limits.</li>
<li>Any place or person can be reported in the app, and any person blocked. We review reports within 24 hours, and remove content and accounts that break these rules.</li>
<li>You go to places at your own risk. Look where you are walking.</li>
<li>Haunt comes as it is, and may change or stop. As far as the law allows, we aren’t responsible for losses that come from using it. Nothing here takes away rights the law gives you.</li>
<li>These terms follow the laws of ${country}, along with any consumer protection your own country gives you.</li>
</ul>
<p>Questions: ${mail}</p>`),

    'help.html': page('Help', `<h1>Help with Haunt</h1>
<p>Write to ${mail}.</p>
<h2>Report something</h2>
<p>Open the place or the person in the app, and choose report. You can also write to us. We review reports within 24 hours. If someone is in danger right now, call your local emergency number first.</p>
<h2 id="delete">Delete your account</h2>
<p>In the app: profile → delete account. It removes your account, places, photos and notes for good. If you can’t get in, write to ${mail} with your username and we’ll ask you to show the account is yours.</p>
<p class="small">Haunt is run by ${operator}, ${country}.</p>`),
  }
}
