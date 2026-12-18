'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const brain = require('../server/src/brain');
const compliance = require('../server/src/compliance');
const voice = require('../server/src/voice');
const providers = require('../server/src/providers');

test('opening discloses AI and positions Reneplane in India', () => {
  const out = brain.nextReply({ lead: { name: 'Priya', business: 'Priya Bakery' }, goal: 'map-citation', history: [], message: '' });
  assert.match(out.reply, /AI/);
  assert.match(out.reply, /India/);
  assert.doesNotMatch(out.reply, /Bangalore|Bengaluru/);
});
test('price objection quotes only known Map Citation prices and closes on free audit', () => {
  const out = brain.nextReply({ lead: { name: 'Priya', business: 'Priya Bakery' }, goal: 'map-citation', history: [{ role: 'agent', text: 'hi' }], message: 'How much does it cost?', state: 'pitch' });
  assert.match(out.reply, /₹4,999/); assert.match(out.reply, /₹9,999/); assert.match(out.reply, /₹14,999/);
  assert.match(out.reply, /free audit/i);
});
test('opt-out is immediate and final', () => {
  const out = brain.nextReply({ lead: {}, goal: 'map-citation', history: [], message: 'Not interested, stop calling me', state: 'pitch' });
  assert.strictEqual(out.action, 'optout');
  assert.match(out.reply, /opt-out list/);
});
test('yes at close books the free audit', () => {
  const out = brain.nextReply({ lead: { name: 'Arjun', business: 'Arjun Cafe' }, goal: 'map-citation', history: [{}, {}, {}, {}], message: 'Yes, go ahead', state: 'close' });
  assert.strictEqual(out.action, 'booked');
  assert.match(out.reply, /free audit/);
});
test('busy and already-have-agency objections are handled politely', () => {
  assert.strictEqual(brain.nextReply({ message: 'I am busy right now', history: [{}] }).action, 'callback');
  assert.match(brain.nextReply({ message: 'We already have an agency', history: [{}] }).reply, /second opinion/);
});
test('hinglish opening works', () => {
  const out = brain.nextReply({ lead: { name: 'Rahul' }, language: 'hinglish', history: [], message: '' });
  assert.match(out.reply, /Namaste/); assert.match(out.reply, /AI/);
});
test('compliance: promotional without consent is blocked', () => {
  const r = compliance.validateCall({ to: '+919876543210', callType: 'promotional', consent: false }, new Set());
  assert.strictEqual(r.ok, false); assert.match(r.errors.join(' '), /consent/i);
});
test('compliance: bad number and opt-out list are blocked', () => {
  assert.strictEqual(compliance.validateCall({ to: '98765', callType: 'service' }, new Set()).ok, false);
  const r = compliance.validateCall({ to: '+919876543210', callType: 'service', consent: true }, new Set(['+919876543210']));
  assert.strictEqual(r.ok, false); assert.match(r.errors.join(' '), /opt-out/);
});
test('compliance: consented service call passes with India promotional warning only when promotional', () => {
  const r = compliance.validateCall({ to: '+919876543210', callType: 'promotional', consent: true }, new Set());
  assert.strictEqual(r.ok, true);
  assert.match(r.warnings.join(' '), /140-series/);
});
test('TwiML gathers speech and escapes XML; hangup variant ends', () => {
  const xml = voice.twiml({ say: 'Hello <AI> & welcome', callId: 'abc' });
  assert.match(xml, /<Gather input="speech"/);
  assert.match(xml, /&lt;AI&gt; &amp;/);
  assert.match(xml, /\/voice\/respond\?callId=abc/);
  assert.match(voice.twiml({ say: 'Bye', hangup: true }), /<Hangup\/>/);
  assert.match(voice.plivoXml({ say: 'Hi', callId: 'x' }), /<GetInput/);
});
test('providers: simulation ready, real providers gated without keys', async () => {
  const st = providers.providerStatus({});
  assert.strictEqual(st.simulation.ready, true);
  assert.strictEqual(st.twilio.ready, false);
  assert.ok(st.twilio.missing.includes('TWILIO_ACCOUNT_SID'));
  await assert.rejects(() => providers.dial({ id: '1', to: '+919876543210' }, { CALL_PROVIDER: 'twilio' }), /not configured/);
  const sim = await providers.dial({ id: '1', to: '+919876543210' }, { CALL_PROVIDER: 'simulation' });
  assert.strictEqual(sim.simulated, true);
});

const crypto = require('node:crypto');
const app = require('../server/src/index');

test('script library: all stages, truthful lines from the brain', () => {
  const s = brain.scriptLibrary();
  assert.deepStrictEqual(s.stages.map(x => x.id),
    ['disclosure', 'discovery', 'pain', 'pitch', 'objections', 'close', 'optout']);
  const all = s.stages.flatMap(x => x.lines.map(l => l.text)).join('\n');
  assert.match(all, /I am an AI, not a human/);
  assert.match(all, /₹4,999/); assert.match(all, /free audit/i);
  assert.match(all, /opt-out list/);
  assert.doesNotMatch(all, /Bangalore|Bengaluru/);
});

test('auth: ADMIN_TOKEN gates dial/optout when set, open in demo when unset', () => {
  const req = (tok) => ({ headers: tok ? { 'x-admin-token': tok } : {} });
  assert.strictEqual(app.isAuthorized(req(), {}), true);
  assert.strictEqual(app.isAuthorized(req(), { ADMIN_TOKEN: 'secret' }), false);
  assert.strictEqual(app.isAuthorized(req('wrong'), { ADMIN_TOKEN: 'secret' }), false);
  assert.strictEqual(app.isAuthorized(req('secret'), { ADMIN_TOKEN: 'secret' }), true);
});

test('rate limit: allows up to limit per IP per minute, then blocks', () => {
  const ip = 'test-' + Date.now(); const now = Date.now();
  assert.strictEqual(app.rateLimitCheck(ip, now, 3), true);
  assert.strictEqual(app.rateLimitCheck(ip, now, 3), true);
  assert.strictEqual(app.rateLimitCheck(ip, now, 3), true);
  assert.strictEqual(app.rateLimitCheck(ip, now, 3), false);
  assert.strictEqual(app.rateLimitCheck(ip, now + 61000, 3), true);
});

test('twilio signature: valid HMAC-SHA1 passes, tampered fails', () => {
  const authToken = 'test-token';
  const url = 'https://calls.example.com/voice/twilio?callId=abc';
  const params = { CallSid: 'CA1', From: '+910000000000' };
  let data = url; for (const k of Object.keys(params).sort()) data += k + params[k];
  const signature = crypto.createHmac('sha1', authToken).update(data, 'utf8').digest('base64');
  assert.strictEqual(app.verifyTwilioSignature({ authToken, url, params, signature }), true);
  assert.strictEqual(app.verifyTwilioSignature({ authToken, url, params: { ...params, From: '+919999999999' }, signature }), false);
  assert.strictEqual(app.verifyTwilioSignature({ authToken, url, params, signature: '' }), false);
  assert.strictEqual(app.verifyTwilioSignature({ authToken: '', url, params, signature: '' }), true);
});

test('env warnings: demo mode warns about ADMIN_TOKEN, never leaks secrets', () => {
  const w = app.envWarnings({ CALL_PROVIDER: 'simulation' }).join(' ');
  assert.match(w, /ADMIN_TOKEN/);
  const w2 = app.envWarnings({ CALL_PROVIDER: 'twilio', ADMIN_TOKEN: 'x', CORS_ORIGINS: 'https://a.example', ENFORCE_CALLING_HOURS: 'true' }).join(' ');
  assert.match(w2, /not fully configured/);
  assert.doesNotMatch(w2, /ADMIN_TOKEN not set/);
});
