/* Online option: the user's OWN Google Gemini key. Calls go from this PC straight to Google
 * (generativelanguage.googleapis.com), never through a Vynoriq server. The key is stored encrypted by Windows (safeStorage). */
'use strict';
const fs = require('fs');

const HOST = 'https://generativelanguage.googleapis.com/v1beta';
const IMAGE_MODELS = ['gemini-2.5-flash-image', 'gemini-3-pro-image-preview'];
const VIDEO_MODELS = ['veo-3.1-fast-generate-preview', 'veo-3.1-generate-preview', 'veo-3.0-fast-generate-001'];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function plain(status, text) {
  const t = String(text || '');
  if (status === 400 && /API key not valid|API_KEY_INVALID/i.test(t)) return 'Google says this key is not valid. Copy it again from aistudio.google.com/apikey.';
  if (status === 403) return 'This key is not allowed to use this model. Check the key in Google AI Studio, or pick another model.';
  if (status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(t)) return 'Your Gemini key has reached its limit for now (free keys have a daily limit, and video needs a paid key). Try later, or switch to This PC.';
  if (status === 404) return 'Google does not know this model name. Press Test key in Preferences to refresh the list.';
  if (/SAFETY|blocked|PROHIBITED/i.test(t)) return 'Google refused this request under its safety rules. Change the words or the picture.';
  try { const m = JSON.parse(t).error?.message; if (m) return m.slice(0, 300); } catch { /* not json */ }
  return `Google answered ${status}. ${t.slice(0, 200)}`;
}

async function call(key, url, body, method = 'POST') {
  if (!key) throw new Error('Add your Gemini key in Preferences first.');
  let r;
  try { r = await fetch(url, { method, headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(180000) }); }
  catch (e) { throw new Error(e.name === 'TimeoutError' ? 'Google did not answer in 3 minutes. Try again.' : 'No internet connection to Google. This PC mode works without internet.'); }
  const t = await r.text(); if (!r.ok) throw new Error(plain(r.status, t));
  try { return JSON.parse(t); } catch { throw new Error('Google sent an answer the studio could not read.'); }
}

const mime = (p) => (/\.png$/i.test(p) ? 'image/png' : /\.webp$/i.test(p) ? 'image/webp' : 'image/jpeg');
const part = (p) => ({ inline_data: { mime_type: mime(p), data: fs.readFileSync(p).toString('base64') } });

/** Check the key with a free call (list models). */
async function testKey(key) {
  try {
    const j = await call(key, `${HOST}/models?pageSize=1000`, null, 'GET'), all = j.models || [], id = (m) => m.name.replace('models/', ''), can = (m, x) => (m.supportedGenerationMethods || []).includes(x);
    // newest first, the fast ones before the expensive ones
    const order = (l) => l.sort((x, y) => (/(flash|fast|lite)/.test(y) - /(flash|fast|lite)/.test(x)) || y.localeCompare(x, 'en', { numeric: true }));
    return { ok: true, image: order(all.filter((m) => /^gemini.*image/.test(id(m)) && can(m, 'generateContent')).map(id)), video: order(all.filter((m) => /^veo/.test(id(m)) && can(m, 'predictLongRunning')).map(id)) };
  }
  catch (e) { return { ok: false, error: e.message }; }
}

/** Text (+ up to 3 reference pictures) to one picture. Returns a Buffer and its extension. */
async function image(key, { model, prompt, refs = [], aspect }) {
  const body = { contents: [{ role: 'user', parts: [...refs.slice(0, 3).map(part), { text: String(prompt) }] }], generationConfig: { responseModalities: ['IMAGE'], ...(aspect ? { imageConfig: { aspectRatio: aspect } } : {}) } };
  const j = await call(key, `${HOST}/models/${encodeURIComponent(model || IMAGE_MODELS[0])}:generateContent`, body);
  const parts = j.candidates?.[0]?.content?.parts || [];
  const img = parts.find((p) => p.inlineData || p.inline_data); const d = img?.inlineData || img?.inline_data;
  if (!d) { const why = j.candidates?.[0]?.finishReason || j.promptFeedback?.blockReason || ''; throw new Error(/SAFETY|PROHIBITED|BLOCK/i.test(why) ? 'Google refused this request under its safety rules. Change the words or the picture.' : 'Google sent no picture back. Try other words.'); }
  return { data: Buffer.from(d.data, 'base64'), ext: /png/.test(d.mimeType || d.mime_type || '') ? '.png' : '.jpg' };
}

/** Picture (optional) + words to a short video with Veo. Needs a paid key. */
async function video(key, { model, prompt, image: start, aspect, onWait, isCancelled }) {
  const inst = { prompt: String(prompt) }; if (start) inst.image = { bytesBase64Encoded: fs.readFileSync(start).toString('base64'), mimeType: mime(start) };
  const op = await call(key, `${HOST}/models/${encodeURIComponent(model || VIDEO_MODELS[0])}:predictLongRunning`, { instances: [inst], parameters: { aspectRatio: aspect === '9:16' ? '9:16' : '16:9' } });
  const t0 = Date.now();
  for (;;) {
    await wait(8000); if (isCancelled && isCancelled()) throw new Error('Stopped. Google may still finish it on their side.');
    const s = await call(key, `${HOST}/${op.name}`, null, 'GET'); onWait && onWait(Math.round((Date.now() - t0) / 1000));
    if (s.error) throw new Error(plain(400, JSON.stringify({ error: s.error })));
    if (s.done) {
      const uri = s.response?.generateVideoResponse?.generatedSamples?.[0]?.video?.uri; if (!uri) throw new Error('Google finished but sent no video (it may have been filtered).');
      if (!/^https:\/\/generativelanguage\.googleapis\.com\//.test(uri)) throw new Error('Google sent an unexpected download address.');
      const r = await fetch(uri, { headers: { 'x-goog-api-key': key }, redirect: 'follow' }); if (!r.ok) throw new Error(plain(r.status, await r.text()));
      return { data: Buffer.from(await r.arrayBuffer()), ext: '.mp4' };
    }
    if (Date.now() - t0 > 15 * 60e3) throw new Error('Google is taking more than 15 minutes. Try again later.');
  }
}

module.exports = { testKey, image, video, IMAGE_MODELS, VIDEO_MODELS, plain, HOST };
