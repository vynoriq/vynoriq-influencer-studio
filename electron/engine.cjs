/* Influencer Studio local engine runner. Starts the user's ComfyUI engine (a separate program, its own licence) on a private port only
 * while there is work, sends our graphs, reports progress, copies results into the Influencer Studio library and stops it again when idle.
 * Nothing here talks to the internet: the engine runs with --disable-api-nodes and offline Hugging Face flags. */
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');

const PORT = 8411;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function req(method, p, body, timeout = 30000) {
  return new Promise((resolve, reject) => {
    const data = body === undefined ? null : Buffer.from(JSON.stringify(body));
    const r = http.request({ host: '127.0.0.1', port: PORT, path: p, method, timeout, headers: data ? { 'Content-Type': 'application/json', 'Content-Length': data.length } : {} }, (res) => {
      const chunks = []; res.on('data', (c) => chunks.push(c)); res.on('end', () => {
        const t = Buffer.concat(chunks).toString('utf8');
        if (res.statusCode >= 400) return reject(new Error(friendly(t) || `Engine answered ${res.statusCode}`));
        try { resolve(t ? JSON.parse(t) : {}); } catch { resolve({}); }
      });
    });
    r.on('timeout', () => r.destroy(new Error('timeout'))); r.on('error', reject); if (data) r.write(data); r.end();
  });
}

/** Turn engine errors into plain words. */
function friendly(t) {
  const s = String(t || '');
  if (/out of memory|OutOfMemory|CUDA error: out of memory|allocation/i.test(s)) return 'The graphics card ran out of memory. Close other GPU programs, choose a smaller size or a lighter model, then try again.';
  if (/value_not_in_list|not in list/i.test(s)) { const m = s.match(/'([^']+\.(?:safetensors|gguf|pth))'/); return `A model file is missing${m ? `: ${m[1]}` : ''}. Open Preferences, AI engine, to download it.`; }
  if (/missing_node_type|node type not found|Cannot execute because node/i.test(s)) return 'This engine is missing a part this model needs. Update the engine, or use another model.';
  const m = s.match(/"exception_message":\s*"([^"]{1,300})/); return m ? m[1].replace(/\\n/g, ' ').trim() : s.slice(0, 300);
}

function createEngine({ dataDir, getSettings, onStatus, lockFile, owner = 'Vynoriq Influencer Studio' }) {
  let proc = null; let starting = null; let idleT = null; let busy = false; let cancelled = false; let current = null;
  const dirs = { input: path.join(dataDir, 'engine', 'input'), output: path.join(dataDir, 'engine', 'output'), temp: path.join(dataDir, 'engine', 'temp'), user: path.join(dataDir, 'engine', 'user') };
  for (const d of Object.values(dirs)) fs.mkdirSync(d, { recursive: true });
  let log = '';
  const status = (s) => onStatus && onStatus(s);

  async function alive() { try { await req('GET', '/system_stats', undefined, 2500); return true; } catch { return false; } }

  async function takeLock() {
    if (!lockFile) return;
    for (let n = 0; ; n++) {
      let held = false;
      try { const st = fs.statSync(lockFile); held = !fs.readFileSync(lockFile, 'utf8').includes(owner) && Date.now() - st.mtimeMs < 5400e3; } catch { held = false; }
      if (!held) break; if (cancelled) throw new Error('Stopped.');
      if (n % 3 === 0) status({ phase: 'waiting', text: 'Another program on this PC is using the graphics card. Waiting for it to finish…' });
      await wait(10000);
    }
    try { fs.writeFileSync(lockFile, `${owner} ${new Date().toTimeString().slice(0, 8)}\n`); } catch { /* lock folder gone */ }
  }
  function dropLock() { try { if (lockFile && fs.readFileSync(lockFile, 'utf8').includes(owner)) fs.unlinkSync(lockFile); } catch { /* none */ } }

  async function start() {
    if (await alive()) return;
    if (starting) return starting;
    starting = (async () => {
      const st = getSettings(); const eng = st.enginePath;
      if (!eng || !fs.existsSync(path.join(eng, 'python_embeded', 'python.exe'))) throw new Error('The local engine is not installed yet. Open Preferences, AI engine, and press Download.');
      const models = st.modelsPath;
      status({ phase: 'starting', text: 'Starting the local engine…' });
      const args = ['-s', path.join(eng, 'ComfyUI', 'main.py'), '--listen', '127.0.0.1', '--port', String(PORT), '--windows-standalone-build', '--disable-auto-launch', '--disable-api-nodes',
        '--disable-all-custom-nodes', '--whitelist-custom-nodes', 'ComfyUI-GGUF', 'Vynoriq-GGUF', '--reserve-vram', String(st.reserveVram ?? 2.5), '--preview-method', 'none',
        '--input-directory', dirs.input, '--output-directory', dirs.output, '--temp-directory', dirs.temp, '--user-directory', dirs.user];
      if (models) args.push('--models-directory', models);
      if (st.lowVram) args.push('--lowvram');
      log = '';
      proc = spawn(path.join(eng, 'python_embeded', 'python.exe'), args, { cwd: path.join(eng, 'ComfyUI'), windowsHide: true,
        env: { ...process.env, PYTHONUTF8: '1', HF_HUB_OFFLINE: '1', HF_HUB_DISABLE_TELEMETRY: '1', DO_NOT_TRACK: '1' } });
      const keep = (b) => { log = (log + b.toString('utf8')).slice(-20000); };
      proc.stdout.on('data', keep); proc.stderr.on('data', keep);
      proc.on('exit', () => { proc = null; });
      for (let i = 0; i < 300; i++) {
        if (!proc) throw new Error('The local engine stopped while starting. ' + (friendly(log.split('\n').slice(-6).join(' ')) || ''));
        if (await alive()) return; await wait(1000);
      }
      throw new Error('The local engine did not start within 5 minutes.');
    })();
    try { await starting; } finally { starting = null; }
  }

  function stop() { clearTimeout(idleT); if (proc) { try { proc.kill(); } catch { /* gone */ } proc = null; } dropLock(); }
  function idleLater() { clearTimeout(idleT); const min = getSettings().keepEngineMin ?? 5; idleT = setTimeout(() => { if (!busy) { stop(); status({ phase: 'idle', text: 'Engine stopped to free the graphics card.' }); } }, min * 60e3); }

  /** Run one job. job = { id, build: { graph, inputs }, secs }. The first result is copied to dest. */
  async function run(job, dest) {
    if (busy) throw new Error('Another job is running.');
    busy = true; cancelled = false; clearTimeout(idleT);
    try {
      await takeLock(); await start();
      const b = job.build;
      for (const [name, src] of Object.entries(b.inputs)) fs.copyFileSync(src, path.join(dirs.input, name));
      status({ phase: 'running', text: 'Working…', value: 0, max: 1, jobId: job.id });
      const r = await req('POST', '/prompt', { prompt: b.graph, client_id: 'influencer-studio' });
      const pid = r.prompt_id; current = pid; const t0 = Date.now();
      let h = null;
      for (;;) {
        await wait(1000);
        if (cancelled) { try { await req('POST', '/interrupt', {}); } catch { /* engine gone */ } throw new Error('Stopped.'); }
        if (!proc && !(await alive())) throw new Error('The local engine stopped. ' + friendly(log.split('\n').slice(-8).join(' ')));
        const hist = await req('GET', '/history/' + pid);
        if (hist[pid]) { h = hist[pid]; break; }
        const est = (job.secs || 30) * 1000; const v = Math.min(0.95, (Date.now() - t0) / est);
        status({ phase: 'running', text: 'Working…', value: v, max: 1, jobId: job.id, secs: Math.round((Date.now() - t0) / 1000) });
      }
      if (h.status?.status_str !== 'success') throw new Error(friendly(JSON.stringify(h.status?.messages?.slice(-1) || '')) || 'The engine could not finish this job.');
      const files = Object.values(h.outputs || {}).flatMap((o) => Object.values(o).flat()).filter((f) => f && typeof f === 'object' && f.type === 'output' && f.filename);
      const out = [];
      for (const f of files) { const src = path.join(dirs.output, f.subfolder || '', f.filename); if (!out.length) { fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.copyFileSync(src, dest); out.push(dest); } try { fs.unlinkSync(src); } catch { /* keep */ } }
      if (!out.length) throw new Error('The engine finished but made no file.');
      return { files: out, secs: Math.round((Date.now() - t0) / 1000) };
    } finally { busy = false; current = null; idleLater(); }
  }

  /** SeedVR2 video upscale runs through its own command line (not a graph). */
  async function seedvr2(src, dst) {
    const st = getSettings(); const eng = st.enginePath; const models = st.modelsPath;
    const node = path.join(eng || '', 'ComfyUI', 'custom_nodes', 'ComfyUI-SeedVR2_VideoUpscaler');
    if (!fs.existsSync(path.join(node, 'inference_cli.py'))) throw new Error('Video upscale needs the SeedVR2 part in the engine. Open Preferences, AI engine, to download it.');
    if (busy) throw new Error('Another job is running.'); busy = true; cancelled = false; stop();
    try {
      await takeLock(); status({ phase: 'running', text: 'Making the video sharp (this takes several minutes)…', value: 0.05, max: 1 });
      await new Promise((resolve, reject) => {
        const p = spawn(path.join(eng, 'python_embeded', 'python.exe'), ['-s', 'inference_cli.py', src, '--output', dst, '--model_dir', path.join(models, 'SEEDVR2'), '--resolution', '1080', '--batch_size', '21', '--temporal_overlap', '3', '--color_correction', 'lab', '--dit_offload_device', 'cpu', '--blocks_to_swap', '32', '--swap_io_components', '--vae_offload_device', 'cpu',
          '--vae_encode_tiled', '--vae_decode_tiled', '--vae_encode_tile_size', '512', '--vae_decode_tile_size', '512', '--vae_encode_tile_overlap', '64', '--vae_decode_tile_overlap', '64'],
          { cwd: node, windowsHide: true, env: { ...process.env, PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8', HF_HUB_OFFLINE: '1' } });
        let t = ''; const k = (b) => { t = (t + b).slice(-8000); }; p.stdout.on('data', k); p.stderr.on('data', k);
        const iv = setInterval(() => { if (cancelled) p.kill(); }, 1000);
        p.on('exit', (c) => { clearInterval(iv); if (cancelled) reject(new Error('Stopped.')); else if (c === 0 && fs.existsSync(dst)) resolve(); else reject(new Error(friendly(t) || 'Video upscale failed.')); });
      });
      return { files: [dst] };
    } finally { busy = false; dropLock(); }
  }

  return {
    run, seedvr2, stop, cancel: () => { cancelled = true; }, isBusy: () => busy, log: () => log, port: PORT,
    async test() { try { await takeLock(); await start(); const s = await req('GET', '/system_stats'); idleLater(); const d = s.devices?.[0]; return { ok: true, gpu: d?.name || 'unknown', vram: d ? Math.round(d.vram_total / 2 ** 30) : 0, version: s.system?.comfyui_version || '' }; } catch (e) { return { ok: false, error: e.message }; } },
  };
}

module.exports = { createEngine, friendly, PORT };
