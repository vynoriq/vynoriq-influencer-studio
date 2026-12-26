/* Makes one job step by step. Finished steps stay in the job folder, so Continue never starts again from zero. */
'use strict';
const fs = require('fs'), path = require('path'), CAT = require('../ui/catalog.js'), G = require('./graphs.cjs'), gemini = require('./gemini.cjs');
const SECS = { photo: 45, face: 20, clip: 260, dance: 450, song: 70, hd: 80 };
const W = 768, H = 1344;

/** Which packs this PC needs for a job. */
function needs(j, sharp) {
  if (j.kind === 'faces') return ['engine', 'photos']; const n = ['engine', 'same'];
  if (j.kind === 'video') n.push('video'); if (j.kind === 'dance') n.push('dance'); if (sharp && j.kind !== 'photo') n.push('hd'); if (j.music && j.music !== 'none' && j.music !== 'own' && j.music !== 'video') n.push('music'); return n;
}
// the first colour named in a ready outfit belongs to its main garment: the chosen colour takes its place
const COLOUR = /\b(an? )?((?:well cut|oversized|embroidered|plain|elegant long|long flowing) )?(off-white|navy blue|emerald green|white|black|coral|beige|teal|camel)\b/;
const ready = (j, c) => { const t = (c.man && CAT.outfits[j.outfit][2]) || CAT.outfits[j.outfit][1]; return j.colour ? t.replace(COLOUR, (_m, a, w) => `${a ? 'a ' : ''}${w || ''}${CAT.colours[j.colour][0].toLowerCase()}`).replace(/\ba (?=[aeiou])/g, 'an ') : t; };
const wear = (j, c) => (j.dress ? 'exactly the outfit shown in the last picture: the same garments, cut, colours and pattern' : j.outfitText || ready(j, c)) + (j.colour ? `, in ${CAT.colours[j.colour][0].toLowerCase()} as the main colour` : '');
const DRESS = ' The last picture is only for the clothes. Never copy the face, hair, body, pose or room of the person in the last picture.';
const place = (j) => j.placeText || CAT.places[j.place][1];
function photoPrompt(j, c, close) {
  const he = c.man ? 'man' : 'woman';
  if (j.friend) { const b = j.friend, n = (x) => (x.man ? 'man' : 'woman'), w = (x) => wear({ ...j, dress: '' }, x); return `Picture 1 shows an adult ${n(c)}, ${c.age} years old. Picture 2 shows a different adult ${n(b)}, ${b.age} years old. Make one new vertical phone photo of exactly these two people standing side by side as friends, shoulders close: on the left the ${n(c)} from picture 1, on the right the ${n(b)} from picture 2. Each keeps their own face, hair, skin and body shape. They are ${place(j)}. The one on the left wears ${w(c)}. The one on the right wears ${j.outfitText ? 'similar everyday clothes in another colour' : CAT.outfits.casual[1]}. Framed from the head to the knees, both facing the camera and smiling. Fully dressed. Two people only.` + CAT.REAL; }
  return CAT.say(`The pictures show one adult ${he}, ${c.age} years old, ${c.look || `the same ${he} in every picture`}. Make a new vertical phone photo of exactly this ${he}: the same face, hair, skin and body shape. {She} is ${place(j)}. {She} wears ${wear(j, c)}. ${close ? 'Close view from the head to the chest, looking into the camera with a soft smile.' : 'Framed from the head to the knees, standing relaxed, facing the camera with a natural smile.'} Fully dressed. One person only.${j.dress ? DRESS : ''}`, c.man) + CAT.REAL;
}
const clipPrompt = (j, c, i) => CAT.say(`Realistic phone video of the ${j.friend ? 'two friends' : 'person'} in the photo ${place(j)}. ${CAT.moves[j.move][3][i % 3]} Natural blinking, tiny hand-held camera shake. The same ${j.friend ? 'faces' : 'face'}, hair and clothes the whole time. ${j.friend ? 'Nobody speaks' : '{She} does not speak'}.`, c.man);

function createMaker({ engine, media, packs, getKey, settings, labelFile, outDir }) {
  let stopped = false, current = null;
  const check = () => { if (stopped) throw new Error('Stopped.'); };
  async function make(j, dir, step, refsOf) {
    stopped = false; current = j; const c = j.who, local = j.engine === 'local', S = settings(), f = (n) => path.join(dir, n), has = (n) => fs.existsSync(f(n));
    const put = (n, b) => { fs.writeFileSync(f(n + '.tmp'), b); fs.renameSync(f(n + '.tmp'), f(n)); };
    const run = async (build, name, secs) => { check(); const t = f('_' + name); await engine.run({ id: j.id, build, secs }, t); fs.renameSync(t, f(name)); };
    const image = async (prompt, refs, name, seed) => {
      if (has(name)) return; check();
      if (!local) return put(name, (await gemini.image(getKey(), { model: S.imageModel, prompt, refs, aspect: '9:16' })).data);
      if (!refs.length) return run(G.zImage({ prompt, seed, w: 832, h: 1472 }), name, SECS.face);
      return run(G.qwenEdit({ prompt, seed, w: W, h: H, refs: refs.map((p, i) => ({ name: `${j.id}_r${i}${path.extname(p)}`, path: p })) }), name, SECS.photo);
    };
    if (local) { const miss = needs(j, S.sharp).filter((k) => !packs.ready(k)); if (miss.length) throw new Error('A model pack is missing. Open Preferences, AI engine, to download it.'); } else if (!getKey()) throw new Error('Add your AI key in Preferences first.');
    if (j.kind === 'faces') {
      const he = c.man ? 'man' : 'woman', o = c.pick;
      for (let i = 1; i <= 4; i++) { step(`Drawing face ${i} of 4`, (i - 1) / 4, SECS.face * (5 - i)); await image(`Sharp ordinary vertical photo of an invented adult ${he}, ${c.age} years old, not a celebrity and not any real person. ${[CAT.looks[o.look][1], CAT.hair[o.hair][1], CAT.skin[o.skin || 'any'][1], CAT.body[o.body || 'average'][1]].filter(Boolean).join(', ')}, a distinct pleasant everyday face. Framed from the head to the waist, facing the camera, gentle smile. Wearing a plain fitted dark t-shirt. Plain light wall behind, soft window light.` + CAT.REAL, [], `face_${i}.png`, j.seed + i * 7919); }
      return { review: [1, 2, 3, 4].map((i) => `face_${i}.png`) };
    }
    // a face and a body picture; with a friend one picture each; the clothes picture always last
    if (j.dressFrom === 'video' && !has('dress.jpg')) await media.still(f(j.video), j.from + j.secs * 0.35, f('dress.jpg'), 900);
    const refs = j.friend ? [refsOf(c).pop(), refsOf(j.friend).pop()] : [...refsOf(c).slice(0, 2), ...(j.dress ? [f(j.dress)] : [])];
    // 1. photos
    const close = j.kind === 'video' ? j.move === 'selfie' : j.close, n = j.kind === 'photo' ? j.count : 2, names = Array.from({ length: n }, (_, i) => `photo_${i + 1}.png`);
    if (!j.pick) for (let i = 0; i < n; i++) { step(`Taking photo ${i + 1} of ${n}`, i / n * (j.kind === 'photo' ? 1 : 0.15), SECS.photo * (n - i)); await image(photoPrompt(j, c, close), refs, names[i], j.seed + i); }
    if (j.kind === 'photo') return { photos: names };
    if (!j.pick) { if (j.review) return { review: names }; j.pick = names[0]; }
    // 2. moving clips
    const clips = []; let secs = 5;
    if (j.kind === 'video') {
      const m = j.secs / 5; if (!local) secs = Math.min(5, 8);
      for (let i = 0; i < m; i++) { const name = `clip_${i + 1}.mp4`; clips.push(name); step(`Filming part ${i + 1} of ${m}`, 0.15 + i / m * 0.6, (m - i) * SECS.clip); if (has(name)) continue; check();
        if (local) await run(G.wanI2V({ prompt: clipPrompt(j, c, i), seed: j.seed + 20 + i, w: 544, h: 960, seconds: 5, image: { name: `${j.id}_p.png`, path: f(j.pick) } }), name, SECS.clip);
        else put(name, (await gemini.video(getKey(), { model: S.videoModel, prompt: clipPrompt(j, c, i) + ' Vertical video, no text, no music.', image: f(j.pick), aspect: '9:16', isCancelled: () => stopped })).data); }
    } else {
      if (!local) throw new Error('Copy a move runs only on This PC.');
      if (!has('move.mp4')) await media.movement(f(j.video), j.from, j.secs, f('move.mp4'));
      const fr = (await media.probe(f('move.mp4'))).frames, parts = G.danceParts(fr); step('Copying the movement', 0.15, parts.length * SECS.dance); clips.push('clip_1.mp4');
      if (!has('clip_1.mp4')) await run(G.animate({ look: `Appearance: the adult person in the picture, ${j.dress || j.outfitText ? 'wearing the same clothes' : `wearing ${wear(j, c)}`}. Background: ${place(j)}. Realistic phone video, natural light, real skin texture.`, motion: CAT.say('The person moves exactly like the person in the movement video: the same steps, hands and timing. {Her} face, hair, body and clothes stay the same the whole time.', c.man), seed: j.seed + 20, image: { name: `${j.id}_p.png`, path: f(j.pick) }, video: { name: `${j.id}_m.mp4`, path: f('move.mp4') }, parts }), 'clip_1.mp4', parts.length * SECS.dance);
      secs = Math.floor((await media.probe(f('clip_1.mp4'))).secs * 10) / 10;
    }
    // 3. music
    let sound = null, soundFrom = 0;
    if (j.music === 'own') { sound = f(j.song); soundFrom = j.songFrom || 0; } else if (j.music === 'video') { if ((await media.probe(f(j.video))).sound) { sound = f(j.video); soundFrom = j.from; } }
    else if (j.music && j.music !== 'none') { step('Making the music', 0.76, SECS.song); if (!has('song.flac')) { const m = CAT.music[j.music]; await run(G.song({ tags: m[1], bpm: m[2], seed: j.seed + 40, secs: Math.max(10, clips.length * secs + 2) }), 'song.flac', SECS.song); } sound = f('song.flac'); }
    // 4. sharp
    let last = clips;
    if (local && S.sharp) { last = []; for (let i = 0; i < clips.length; i++) { const name = `sharp_${i + 1}.mp4`; last.push(name); step(`Making it sharp, part ${i + 1} of ${clips.length}`, 0.78 + i / clips.length * 0.17, (clips.length - i) * SECS.hd * secs); if (has(name)) continue; check(); await engine.seedvr2(f(clips[i]), f('_' + name)); fs.renameSync(f('_' + name), f(name)); } }
    // 5. join, with the AI label in the picture and inside the file
    step('Putting it together', 0.96, 30); check(); await media.join({ clips: last.map(f), secs, sound, soundFrom, label: labelFile, corner: S.corner, smooth: local && j.kind === 'video', note: `AI-generated video. Fictional character ${c.name.replace(/[^\p{L}\p{N} ]/gu, '')}.`, out: f('_video.mp4') }); fs.renameSync(f('_video.mp4'), f('video.mp4'));
    await media.still(f('video.mp4'), Math.min(1, clips.length * secs / 2), f('thumb.jpg'));
    const name = `${c.name} ${j.title} ${j.id}`.replace(/[<>:"/\\|?*]/g, '').slice(0, 90) + '.mp4'; fs.mkdirSync(outDir(), { recursive: true }); fs.copyFileSync(f('video.mp4'), path.join(outDir(), name));
    return { video: 'video.mp4', saved: path.join(outDir(), name), length: Math.round(clips.length * secs) };
  }
  return { make, stop() { stopped = true; engine.cancel(); media.stop(); }, needs };
}
/** A rough time in seconds on a 12 GB card. */
function estimate(j, sharp) { if (j.kind === 'faces') return 4 * SECS.face; if (j.kind === 'photo') return j.count * SECS.photo; const L = j.secs, m = j.music && !['none', 'own', 'video'].includes(j.music) ? SECS.song : 0; return 2 * SECS.photo + (j.kind === 'dance' ? Math.ceil(L / 3.3) * SECS.dance : L / 5 * SECS.clip) + m + (sharp ? L * SECS.hd : 0) + 30; }
module.exports = { createMaker, needs, estimate, photoPrompt, clipPrompt };
