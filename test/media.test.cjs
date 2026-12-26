/* FFmpeg steps with drawn test clips: join, music, AI label, movement cut. Skipped when vendor/ is not there. */
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path'), { media } = require('../electron/media.cjs'), G = require('../electron/graphs.cjs');
const V = path.join(__dirname, '../vendor/ffmpeg');
test('clips become one labelled 1080 x 1920 video', { skip: !fs.existsSync(V) }, async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'vis-media-')), f = (n) => path.join(d, n), M = media(V);
  for (const i of [1, 2]) await M.ff('-f', 'lavfi', '-i', `testsrc2=s=544x960:r=16:d=5.06`, '-c:v', 'libopenh264', f(`c${i}.mp4`)); await M.ff('-f', 'lavfi', '-i', 'sine=f=300:d=6', f('s.wav'));
  await M.join({ clips: [f('c1.mp4'), f('c2.mp4')], secs: 5, sound: f('s.wav'), label: path.join(__dirname, '../ui/art/ai-label.png'), corner: 'br', smooth: false, note: 'AI-generated video.', out: f('o.mp4') });
  const p = await M.probe(f('o.mp4')); assert.equal(p.w, 1080); assert.equal(p.h, 1920); assert.ok(Math.abs(p.secs - 10) < 0.15, String(p.secs)); assert.equal(p.frames, 300); assert.ok(p.sound);
  await M.movement(f('o.mp4'), 1, 6, f('m.mp4')); const m = await M.probe(f('m.mp4')); assert.deepEqual([m.w, m.h, m.frames], [576, 1024, 144]); assert.deepEqual(G.danceParts(m.frames), [81, 65]);
  await M.still(f('o.mp4'), 1, f('t.jpg')); assert.ok(fs.statSync(f('t.jpg')).size > 5000); fs.rmSync(d, { recursive: true });
});
