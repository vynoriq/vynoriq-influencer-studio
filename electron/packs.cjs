/* The model packs: what each one is for, which files it needs, and the downloader (resume, pause, checksum, free space).
 * Files come straight from their public pages (see models.json). Nothing about the user or the PC is sent. */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { spawn } = require('child_process');
const FILES = require('./models.json');
const PACKS = {
  engine: { name: 'Local engine', what: 'The program that runs the models on your graphics card', model: 'ComfyUI', licence: 'GPL-3.0, separate program', items: ['comfyui', 'gguf-node'], base: true },
  photos: { name: 'AI photos and new faces', what: 'Makes new characters from your choices', model: 'Z-Image Turbo', licence: 'Apache-2.0', items: ['zimage', 'qwen3', 'zvae'] },
  same: { name: 'Same face, new outfit', what: 'Keeps the face in every place and outfit', model: 'Qwen Image Edit 2511', licence: 'Apache-2.0', items: ['qedit', 'qedit-lora', 'qvl', 'qvae'] },
  video: { name: 'Photo to video', what: 'Makes the photo move', model: 'Wan 2.2', licence: 'Apache-2.0', items: ['wan-high', 'wan-low', 'wan-lora-high', 'wan-lora-low', 'umt5', 'wan-vae'] },
  dance: { name: 'Copy a video', what: 'Your character follows the movement in your own video', model: 'Wan Animate 2', licence: 'Apache-2.0', items: ['wan-animate', 'clip-vision', 'umt5', 'wan-vae'] },
  hd: { name: 'Sharp 1080p', what: 'Makes the finished video sharp', model: 'SeedVR2', licence: 'Apache-2.0', items: ['seedvr2', 'seedvr2-vae', 'seedvr2-node'] },
  music: { name: 'Music', what: 'Makes a new track for each video', model: 'ACE-Step 1.5', licence: 'MIT', items: ['ace'] },
};
const byId = Object.fromEntries(FILES.map((f) => [f.id, f]));
const engineDir = (base) => path.join(base, 'engine', 'ComfyUI_windows_portable');

function createPacks({ getBase, sevenZip, onChange, fetchFn = fetch }) {
  let run = null; const queue = []; const errors = {}; let done = {};
  const base = () => getBase(), eng = () => engineDir(base());
  // a finished file is known by its exact size; it is written under its real name only after the checksum was right
  const target = (f) => (f.unpack ? path.join(f.unpack === 'engine' ? path.join(base(), 'engine') : path.join(eng(), 'ComfyUI', 'custom_nodes'), f.check) : path.join(base(), 'models', f.dest));
  const has = (f) => { try { return f.unpack ? fs.existsSync(target(f)) && (!f.pip || fs.existsSync(target(f) + '.ready')) : fs.statSync(target(f)).size === f.size; } catch { return false; } };
  const partOf = (f) => path.join(base(), 'downloads', f.id + '.part');
  const got = (f) => { if (has(f)) return f.size; try { return Math.min(f.size, fs.statSync(partOf(f)).size); } catch { return 0; } };
  const ready = (k) => PACKS[k].items.every((i) => has(byId[i]));
  const changed = () => onChange && onChange(status());
  function status() {
    return Object.entries(PACKS).map(([k, p]) => { const fs_ = p.items.map((i) => byId[i]), size = fs_.reduce((a, f) => a + f.size, 0), have = fs_.reduce((a, f) => a + got(f), 0); const r = ready(k);
      return { id: k, name: p.name, what: p.what, model: p.model, licence: p.licence, size, have, files: fs_.map((f) => [f.id, f.size, got(f)]), state: r ? 'ready' : run && run.pack === k ? run.phase : queue.includes(k) ? 'waiting' : have ? 'paused' : 'none', speed: run && run.pack === k ? run.speed : 0, error: errors[k] || '' }; });
  }
  async function fetchFile(f, job) {
    const part = partOf(f); fs.mkdirSync(path.dirname(part), { recursive: true });
    for (let tries = 0; ; tries++) {
      let at = 0; try { at = fs.statSync(part).size; } catch { /* new */ }
      if (at && (f.loose || at > f.size)) { fs.unlinkSync(part); at = 0; }   // a small source zip has no fixed size: always loaded in one go
      if (at === f.size) break;
      try {
        const r = await fetchFn(f.url, { headers: at ? { Range: `bytes=${at}-` } : {}, redirect: 'follow', signal: job.abort.signal });
        if (!r.ok) throw Object.assign(new Error(`The download page answered ${r.status}.`), { fatal: [401, 403, 404, 410].includes(r.status) });
        if (at && r.status !== 206) at = 0;   // the server cannot continue: start this file again
        const out = fs.createWriteStream(part, { flags: at ? 'a' : 'w' }); let t = Date.now(), n = 0;
        try { for await (const b of r.body) { if (!out.write(b)) await new Promise((ok, no) => { out.once('drain', ok); out.once('error', no); }); n += b.length; const dt = Date.now() - t; if (dt > 700) { job.speed = Math.round(n / dt * 1000); n = 0; t = Date.now(); changed(); } } }
        finally { await new Promise((ok) => out.end(ok)); }
        if (f.loose) break;
      } catch (e) {
        if (job.abort.signal.aborted) throw new Error('paused'); if (e.code === 'ENOSPC') throw new Error('The drive is full. Choose another drive or free some space.');
        if (e.fatal || tries >= 5) throw new Error(e.fatal ? e.message : 'The internet connection stopped. Press Continue to go on from the same place.');
        await new Promise((ok) => setTimeout(ok, 1500 * (tries + 1)));
      }
    }
    job.phase = 'checking'; job.speed = 0; changed();
    if (f.sha256) { const h = crypto.createHash('sha256'); for await (const b of fs.createReadStream(part, { highWaterMark: 4 << 20 })) { if (job.abort.signal.aborted) throw new Error('paused'); h.update(b); } if (h.digest('hex') !== f.sha256) { fs.unlinkSync(part); throw new Error('A file was damaged on the way and was removed. Press Continue to load it again.'); } }
    if (f.unpack) await unpack(f, part, job); else { const t = target(f); fs.mkdirSync(path.dirname(t), { recursive: true }); fs.renameSync(part, t); }
    job.phase = 'loading';
  }
  const exec = (exe, args, job, opt = {}) => new Promise((ok, no) => { const p = spawn(exe, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], ...opt }); let t = ''; const keep = (b) => { t = (t + b).slice(-3000); }; p.stdout.on('data', keep); p.stderr.on('data', keep); const stop = () => p.kill(); job.abort.signal.addEventListener('abort', stop); p.on('error', no); p.on('close', (c) => { job.abort.signal.removeEventListener('abort', stop); if (job.abort.signal.aborted) no(new Error('paused')); else if (c) no(new Error('Setting it up did not work: ' + t.trim().split('\n').pop().slice(0, 200))); else ok(); }); });
  async function unpack(f, part, job) {
    job.phase = 'installing'; changed();
    if (!fs.existsSync(target(f))) {
      const to = f.unpack === 'engine' ? path.join(base(), 'engine') : path.join(eng(), 'ComfyUI', 'custom_nodes'), tmp = path.join(base(), 'downloads', f.id + '_unpack');
      fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true }); fs.mkdirSync(to, { recursive: true });
      await exec(sevenZip, ['x', '-y', '-bso0', '-bsp0', `-o${tmp}`, part], job);
      const top = fs.readdirSync(tmp)[0], end = path.join(to, f.folder); fs.rmSync(end, { recursive: true, force: true }); fs.renameSync(path.join(tmp, top), end); fs.rmSync(tmp, { recursive: true, force: true });
    }
    if (f.pip) { await exec(path.join(eng(), 'python_embeded', 'python.exe'), ['-s', '-m', 'pip', 'install', '--disable-pip-version-check', '--no-warn-script-location', ...f.pip], job, { env: { ...process.env, PYTHONUTF8: '1' } }); fs.writeFileSync(target(f) + '.ready', ''); }
    fs.rmSync(part, { force: true });
  }
  async function pump() {
    if (run) return; const k = queue.shift(); if (!k) return changed();
    const job = run = { pack: k, phase: 'loading', speed: 0, abort: new AbortController() }; delete errors[k]; changed();
    try {
      const need = PACKS[k].items.map((i) => byId[i]).filter((f) => !has(f)), bytes = need.reduce((a, f) => a + (f.size - got(f)) * (f.unpack === 'engine' ? 4 : 1), 0);
      fs.mkdirSync(base(), { recursive: true }); const free = fs.statfsSync(base()); if (free.bavail * free.bsize < bytes + 3e9) throw new Error(`This needs ${Math.ceil((bytes + 3e9) / 1e9)} GB of free space on that drive.`);
      for (const f of need) await fetchFile(f, job);
    } catch (e) { if (e.message !== 'paused') errors[k] = e.message; }
    run = null; changed(); pump();
  }
  return {
    status, ready, engine: eng, models: () => path.join(base(), 'models'), busy: () => !!run || queue.length > 0,
    start(k) { if (!PACKS[k]) throw new Error('Unknown pack.'); const add = (x) => { if (!ready(x) && !queue.includes(x) && !(run && run.pack === x)) queue.push(x); }; add('engine'); add(k); pump(); changed(); },
    pause(k) { const i = queue.indexOf(k); if (i >= 0) queue.splice(i, 1); if (run && run.pack === k) run.abort.abort(); changed(); },
    stopAll() { queue.length = 0; if (run) run.abort.abort(); },
    /** Removes only the files no other installed pack needs. */
    remove(k) {
      if (run) throw new Error('Pause the download first.'); if (k === 'engine') { fs.rmSync(path.join(base(), 'engine'), { recursive: true, force: true }); return changed(); }
      const keep = new Set(Object.keys(PACKS).filter((x) => x !== k && ready(x)).flatMap((x) => PACKS[x].items));
      for (const i of PACKS[k].items) if (!keep.has(i) && !byId[i].unpack) { fs.rmSync(target(byId[i]), { force: true }); fs.rmSync(partOf(byId[i]), { force: true }); } changed();
    },
  };
}
module.exports = { PACKS, createPacks };
