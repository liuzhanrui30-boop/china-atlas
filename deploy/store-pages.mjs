import { existsSync, mkdirSync, writeFileSync } from 'node:fs';

for (const file of ['.env.local', '.env']) if (existsSync(file)) process.loadEnvFile(file);
const env = process.env;
const email = env.EXPO_PUBLIC_SUPPORT_EMAIL?.trim();
const operator = env.ATLAS_OPERATOR_NAME?.trim();
if (!operator || !email || !/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(email)) {
  throw Error('Set ATLAS_OPERATOR_NAME and EXPO_PUBLIC_SUPPORT_EMAIL before generating the pages.');
}
const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const name = escape(operator);
const contact = '<a href="mailto:' + email + '">' + email + '</a>';
function page(title, body) {
  return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>China Atlas · ' + title +
    '</title><style>body{margin:4rem auto;padding:0 1.2rem;max-width:42rem;font:17px/1.65 system-ui;color:#142443}a{color:#204fb0}h2{font-size:1.2em;margin-top:2em}</style>' +
    '<nav><a href="support.html">China Atlas support</a> · <a href="privacy.html">Privacy</a></nav><main><h1>' + title + '</h1>' + body +
    '</main><footer><hr>' + name + ' · ' + contact + '</footer></html>';
}
const support = page('Travel support', `
<p>Need help using China Atlas? Contact ${name} at ${contact}. Include your device, app version and the steps that led to the issue. Do not send passport, payment or reservation details.</p>
<h2>Before you leave</h2><p>Open Trips → Prepare to review tasks. Save your hotel’s Chinese name and address in Today. Tap the arrows to preview other days.</p>
<h2>While traveling</h2><p>Toolkit → Travel help contains offline Chinese cards. In Today, show your saved address to a driver. Travel times are estimates. Confirm bookings directly with each provider.</p>
<h2>Moving devices</h2><p>Open Trip options → Transfer itinerary. Copy your code to the new device. Notes, completed tasks and hotel addresses stay on the original device.</p>
<h2>Bookings and emergencies</h2><p>China Atlas is a planner, not a booking or emergency service. Contact the original seller for orders, changes or refunds. For urgent help contact local emergency services.</p>`);
const privacy = page('Privacy policy', `
<p>Updated ${new Date().toISOString().slice(0, 10)}. ${name} operates China Atlas. Contact ${contact} for privacy questions or requests.</p>
<h2>On your device</h2><p>Trip preferences, favorites, hotel addresses, notes, progress and language are stored locally for trip planning. No account is required. Clear travel data under Toolkit → Privacy and credits to delete local trips, addresses, favorites and request drafts. Language and guide updates remain. Copies you shared are not withdrawn.</p>
<h2>Sharing</h2><p>Copying an itinerary, address or transfer code places it on your clipboard. Anyone receiving a code can read its dates, preferences and destinations. Only share with trusted recipients.</p>
<h2>Online services</h2><p>Built-in phrases are matched locally. If you confirm online translation, the text and selected language pair are sent to MyMemory for translation. Do not include sensitive data. Review <a href="https://mymemory.translated.net/">MyMemory</a> before using it.</p>
${env.EXPO_PUBLIC_PLANNER_URL ? '<p>With your permission for a chat, our server sends the current message, up to ten recent messages and the itinerary draft (dates, stops, preferences and draft suggestions) to DeepSeek. Private saved notes and hotel addresses are not attached. Do not type private information. The application database stores daily usage counts, not chat transcripts. DeepSeek may retain data. See <a href="https://cdn.deepseek.com/policies/en-US/deepseek-privacy-policy.html">DeepSeek privacy</a>.</p>' : ''}
${env.EXPO_PUBLIC_CONTENT_URL || env.EXPO_PUBLIC_MEDIA_URL ? '<p>Guide or gallery requests connect to our content services to load updates or media.</p>' : ''}
<p>Network services receive technical information such as IP addresses. Links to maps, reservations and other services open the selected provider, which may receive search details or the destination. Their terms and privacy practices apply.</p>
<h2>Contact and deletion</h2><p>If you contact support or request planning help, your email address and message are used to respond. Contact ${contact} to request access, correction or deletion of correspondence. Do not send sensitive information.</p>`);
mkdirSync('dist/store-pages', { recursive: true });
for (const [file, content] of Object.entries({ privacy, support })) writeFileSync('dist/store-pages/' + file + '.html', content);
console.log('Drafts generated. Review actual service providers, retention and contact details before publishing.');
