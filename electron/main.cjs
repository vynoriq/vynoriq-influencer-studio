/* Vynoriq Influencer Studio: main process. One job at a time; every job is a folder. The window itself has no internet:
 * only this process talks to Google (with the user's own key), to the model pages (when the user presses Download) and to
 * vynoriq.com for the version number. Nothing is ever posted from here. */
const { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, nativeTheme, net, Notification, powerSaveBlocker, protocol, safeStorage, session, shell } = require('electron');
const fs = require('fs'), path = require('path'), { execFile } = require('child_process'), { pathToFileURL } = require('url');
const CAT = require('../ui/catalog.js'), { createEngine } = require('./engine.cjs'), { createPacks } = require('./packs.cjs'), { media } = require('./media.cjs'), { createMaker, needs, estimate } = require('./maker.cjs'), gemini = require('./gemini.cjs'), { createUpdater } = require('./updater.cjs');
const NAME = 'Vynoriq Influencer Studio', DEV = !app.isPackaged, ROOT = path.join(__dirname, '..'), VEN = app.isPackaged ? path.join(process.resourcesPath, 'vendor') : path.join(ROOT, 'vendor');
protocol.registerSchemesAsPrivileged([{ scheme: 'vis', privileges: { standard: true, secure: true, stream: true, supportFetchAPI: true } }]);
if (DEV && process.env.VIS_DATA) app.setPath('userData', path.resolve(process.env.VIS_DATA));
app.setAppUserModelId('com.vynoriq.influencerstudio');
const UD = app.getPath('userData'), JOBS = path.join(UD, 'jobs'), CHARS = path.join(UD, 'characters'), UPS = path.join(UD, 'uploads'), SET = path.join(UD, 'settings.json'), KEY = path.join(UD, 'ai.key');
for (const d of [JOBS, CHARS, UPS]) fs.mkdirSync(d, { recursive: true });
const read = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } }, write = (f, o) => { fs.writeFileSync(f + '.tmp', JSON.stringify(o, null, 1)); fs.renameSync(f + '.tmp', f); };
let win, running = null, quitting = false, leaving = false, blocker = null, gpu = { name: '', gb: 0 };
let S = { engine: 'key', theme: 'pop', character: 'lina', base: '', out: '', sharp: true, corner: 'tl', imageModel: '', videoModel: '', welcomed: false, ...read(SET, {}) };
// the models are big: when the Windows drive is short of space, the fixed drive with the most room is suggested
if (!S.base) { const N = 'Vynoriq Influencer Studio Models', room = (d) => { try { const s = fs.statfsSync(d); return s.bavail * s.bsize; } catch { return 0; } }, home = process.env.LOCALAPPDATA || UD; S.base = path.join(home, N); if (room(home) < 130e9) { const best = 'DEFGHIJ'.split('').map((l) => l + ':\\').filter((d) => fs.existsSync(d)).sort((x, y) => room(y) - room(x))[0]; if (best && room(best) > room(home) * 1.5) S.base = path.join(best, N); } }
const save = () => write(SET, S), send = (c, d) => win && !win.isDestroyed() && win.webContents.send(c, d), tell = () => send('changed');
const outDir = () => S.out || path.join(app.getPath('videos'), NAME);
const getKey = () => { try { return safeStorage.decryptString(fs.readFileSync(KEY)); } catch { return ''; } };
const ID = /^[\w-]{1,60}$/, dirOf = (id) => { if (!ID.test(String(id))) throw new Error('Unknown item.'); return path.join(JOBS, id); };
const job = (id) => read(path.join(dirOf(id), 'job.json')), setJob = (id, x) => { const f = path.join(dirOf(id), 'job.json'); write(f, { ...read(f, {}), ...x }); };
const jobs = () => fs.readdirSync(JOBS).filter((n) => ID.test(n)).map((id) => read(path.join(JOBS, id, 'job.json'))).filter(Boolean).sort((a, b) => b.at - a.at);
const characters = () => [...fs.readdirSync(CHARS).filter((n) => ID.test(n)).map((id) => { const c = read(path.join(CHARS, id, 'character.json')); return c && { ...c, id, own: true, photo: `vis://app/char/${id}/${c.file}` }; }).filter(Boolean).sort((a, b) => b.at - a.at), ...Object.entries(CAT.cast).map(([id, c]) => ({ ...c, id, photo: `vis://app/ui/art/${id}.jpg`, cut: `vis://app/ui/art/${id}.webp` }))];
// engines cannot read inside the installed package: the starter photos are copied out once
const refsOf = (c) => { if (c.own) return [path.join(CHARS, c.id, c.file), ...(c.body ? [path.join(CHARS, c.id, c.body)] : [])]; const d = path.join(UD, 'starter'); fs.mkdirSync(d, { recursive: true }); return [`${c.id}-face.jpg`, `${c.id}.jpg`].map((n) => { const t = path.join(d, n); fs.writeFileSync(t, fs.readFileSync(path.join(ROOT, 'ui', 'art', n))); return t; }); };

const packs = createPacks({ getBase: () => S.base, sevenZip: path.join(VEN, '7zip', '7za.exe'), onChange: (s) => send('packs', s) });
const M = media(path.join(VEN, 'ffmpeg'));
const engine = createEngine({ dataDir: UD, getSettings: () => ({ enginePath: packs.engine(), modelsPath: packs.models(), reserveVram: 3.5, keepEngineMin: 3 }), onStatus: () => {} });
const labelFile = path.join(UD, 'ai-label.png');
const maker = createMaker({ engine, media: M, packs, getKey, settings: () => S, labelFile, outDir });

async function pump() {
  if (running || quitting) return; const j = jobs().filter((x) => x.status === 'queued').pop(); if (!j) { if (blocker !== null) { powerSaveBlocker.stop(blocker); blocker = null; } return; }
  running = j.id; if (blocker === null) blocker = powerSaveBlocker.start('prevent-app-suspension'); setJob(j.id, { status: 'running', stage: 'Starting', error: '' }); tell();
  let end;
  try { const r = await maker.make(j, dirOf(j.id), (stage, done, left) => { setJob(j.id, { stage, done, left: Math.round(left), stageAt: Date.now() }); tell(); }, refsOf); end = r.review ? { status: 'review', stage: 'Choose the best one', photos: r.review } : { status: 'done', stage: 'Ready', done: 1, ...r }; }
  catch (e) { end = { status: 'failed', error: /^Stopped/.test(e.message) ? 'You stopped this. Continue goes on from the last finished step.' : e.message }; }
  if (fs.existsSync(dirOf(j.id))) setJob(j.id, end); running = null; tell();
  if (Notification.isSupported() && win && !win.isFocused()) new Notification({ title: NAME, icon: path.join(ROOT, 'build', 'icon.png'), body: end.status === 'done' ? `${j.title} is ready.` : end.status === 'review' ? 'Photos are ready. Choose the best one.' : 'Something needs your attention.' }).show();
  pump();
}
const text = (v, n = 300) => String(v || '').trim().slice(0, n), one = (o, k, msg) => { if (!Object.prototype.hasOwnProperty.call(o, String(k))) throw new Error(msg); return String(k); };
const builtin = (k) => { one(CAT.steps, k, 'Choose a movement.'); const t = path.join(UPS, k + '.mp4'); fs.writeFileSync(t, fs.readFileSync(path.join(ROOT, 'ui', 'demo', k + '.mp4'))); return t; };
const upload = (n) => { if (/^builtin:/.test(n || '')) return builtin(n.slice(8)); const f = path.join(UPS, path.basename(String(n || ''))); if (!n || !fs.existsSync(f)) throw new Error('Choose the file again.'); return f; };
async function add(x) {
  const kind = one({ faces: 1, photo: 1, video: 1, dance: 1 }, x.kind, 'Unknown job.'), id = `${kind[0]}${Date.now().toString(36)}`, j = { id, kind, at: Date.now(), engine: S.engine, seed: 1000 + Math.floor(Math.random() * 9e6), status: 'queued', stage: 'In the queue' }, files = [];
  if (kind === 'faces') { const age = Math.round(+x.age); if (!(age >= 21 && age <= 70)) throw new Error('The age must be 21 to 70.'); const n = text(x.name, 40); if (!n) throw new Error('Give the character a name.'); j.who = { name: n, age, man: x.man === true, pick: { look: one(CAT.looks, x.look, 'Choose the looks.'), hair: one(CAT.hair, x.hair, 'Choose the hair.'), skin: one(CAT.skin, x.skin || 'any', 'Choose the skin.'), body: one(CAT.body, x.body || 'average', 'Choose the body.') } }; j.title = `Faces for ${n}`; }
  else {
    const c = characters().find((a) => a.id === x.character); if (!c) throw new Error('Choose a character.'); j.who = c; j.placeText = text(x.placeText); j.outfitText = text(x.outfitText); const bad = CAT.problem(`${j.placeText} ${j.outfitText}`); if (bad) throw new Error(bad);
    if (!j.placeText) j.place = one(CAT.places, x.place, 'Choose a place.'); if (x.dressMode === 'photo') { const f = upload(x.dress); j.dress = 'dress' + path.extname(f); j.dressFrom = 'photo'; files.push([f, j.dress]); } else if (x.dressMode === 'video' && kind === 'dance') { j.dress = 'dress.jpg'; j.dressFrom = 'video'; }
    if (x.colour) j.colour = one(CAT.colours, x.colour, 'Choose a colour.');
    if (!j.outfitText && !j.dress) j.outfit = one(CAT.outfits, x.outfit, 'Choose an outfit.'); const where = j.placeText ? 'own place' : CAT.places[j.place][0];
    if (kind === 'photo') { j.count = Math.min(4, Math.max(1, +x.count || 2)); j.close = x.close === true; j.title = `Photos, ${where}`; }
    else { j.review = x.review !== false; j.music = x.music === 'own' || (kind === 'dance' && x.music === 'video') ? x.music : one(CAT.music, x.music, 'Choose the music.');
      if (S.engine === 'key' && !['none', 'own'].includes(j.music)) throw new Error('New music is made on This PC only. Choose your own song or No music.');
      if (j.music === 'own') { const f = upload(x.song); if (!(await M.probe(f)).sound) throw new Error('This file has no sound.'); j.song = 'song' + path.extname(f); files.push([f, j.song]); }
      if ((j.music === 'own' || (kind === 'dance' && !/^builtin:/.test(x.video || ''))) && x.rights !== true) throw new Error('Tick that you may use this file.'); }
    if (kind === 'video') { j.move = one(CAT.moves, x.move, 'Choose a move.'); if (j.move === 'friends') { const b = characters().find((a) => a.id === x.friend); if (!b || b.id === c.id) throw new Error('Choose the friend.'); if (j.dress) throw new Error('With a friend, choose the outfit from the pictures or write it.'); j.friend = b; } j.secs = [5, 10, 15].includes(+x.secs) ? +x.secs : 10; j.title = `${CAT.moves[j.move][0]}, ${where}`; }
    if (kind === 'dance') { if (S.engine !== 'local') throw new Error('Copy a video runs on This PC. Switch the engine first.'); const f = upload(x.video), p = await M.probe(f); j.from = Math.max(0, Math.min(+x.from || 0, p.secs - 2)); j.secs = Math.min(16, +x.secs || 6, p.secs - j.from); if (j.secs < 2) throw new Error('The movement must be at least 2 seconds long.'); j.close = x.close === true; j.video = 'source' + path.extname(f); files.push([f, j.video]); j.title = `Copied move, ${where}`; }
  }
  if (S.engine === 'key' && !getKey()) throw new Error('Add your AI key in Preferences first.');
  if (S.engine === 'local' && needs(j, S.sharp).some((k) => !packs.ready(k))) throw new Error('Download the model packs for this first. Open Preferences, AI engine.');
  j.total = estimate(j, S.sharp && S.engine === 'local'); const d = dirOf(id); fs.mkdirSync(d); for (const [a, b] of files) fs.copyFileSync(a, path.join(d, b)); write(path.join(d, 'job.json'), j); tell(); pump(); return id;
}
function driveInfo() { try { let d = S.base; while (!fs.existsSync(d) && path.dirname(d) !== d) d = path.dirname(d); const s = fs.statfsSync(d); return { free: s.bavail * s.bsize, drive: path.parse(S.base).root }; } catch { return { free: 0, drive: '' }; } }
const readGpu = () => new Promise((ok) => execFile('nvidia-smi', ['--query-gpu=name,memory.total', '--format=csv,noheader,nounits'], { windowsHide: true, timeout: 8000 }, (e, o) => { if (!e && o) { const [n, m] = o.split('\n')[0].split(','); gpu = { name: n.trim(), gb: Math.round(+m / 1024) }; } ok(gpu); }));
const look = () => (S.theme === 'dark' ? 'dark' : 'light');
const bar = () => { if (S.theme === 'pop') return { color: '#ff5d8f', symbolColor: '#2a0615', height: 43 }; const d = nativeTheme.shouldUseDarkColors; return { color: d ? '#1c1c1e' : '#f3f3f4', symbolColor: d ? '#c9c9cd' : '#3c3c43', height: 43 }; };
function create() {
  win = new BrowserWindow({ width: +process.env.VIS_W || 1500, height: +process.env.VIS_H || 940, minWidth: 1120, minHeight: 700, show: false, title: NAME, icon: path.join(ROOT, 'build', 'icon.ico'), backgroundColor: bar().color, titleBarStyle: 'hidden', titleBarOverlay: bar(), webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false } });
  win.loadURL('vis://app/ui/index.html'); win.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); win.webContents.on('will-navigate', (e) => e.preventDefault());
  if (DEV && process.env.VIS_SHOTS) require(path.resolve(process.env.VIS_SHOTS))(win, app); else win.once('ready-to-show', () => { win.maximize(); win.show(); });
  win.on('close', (e) => { if (quitting || leaving || (!running && !packs.busy())) return; const r = dialog.showMessageBoxSync(win, { type: 'question', title: NAME, message: running ? 'A video is still being made.' : 'A download is still running.', detail: 'If you close now, it stops. You can continue later from the same place.', buttons: ['Keep working', 'Stop and close'], defaultId: 0, cancelId: 0, noLink: true }); if (r === 0) e.preventDefault(); else quitting = true; });
}
if (!app.requestSingleInstanceLock()) app.quit(); else app.whenReady().then(() => {
  Menu.setApplicationMenu(null); nativeTheme.themeSource = look(); fs.writeFileSync(labelFile, fs.readFileSync(path.join(ROOT, 'ui', 'art', 'ai-label.png')));
  for (const j of jobs()) if (j.status === 'running') setJob(j.id, { status: 'failed', error: 'The app was closed. Continue goes on from the last finished step.' });
  session.defaultSession.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (_d, cb) => cb({ cancel: true })); session.defaultSession.setPermissionRequestHandler((_w, _p, cb) => cb(false));
  const roots = { '/ui/': path.join(ROOT, 'ui'), '/job/': JOBS, '/char/': CHARS, '/up/': UPS };
  protocol.handle('vis', (q) => { const u = decodeURIComponent(new URL(q.url).pathname), k = Object.keys(roots).find((r) => u.startsWith(r)), f = k && path.resolve(roots[k], u.slice(k.length)); if (!f || !f.startsWith(roots[k] + path.sep) || !fs.existsSync(f)) return new Response('', { status: 404 });
    if (q.url.endsWith('?s')) { const i = nativeImage.createFromPath(f); if (!i.isEmpty() && i.getSize().width > 520) return new Response(i.resize({ width: 520, quality: 'best' }).toJPEG(90), { headers: { 'content-type': 'image/jpeg' } }); }
    return net.fetch(pathToFileURL(f).toString(), { headers: q.headers, bypassCustomProtocolHandlers: true }); });
  const H = (n, f) => ipcMain.handle(n, async (_e, x) => { try { return { ok: await f(x ?? {}) }; } catch (e) { return { error: e.message }; } });
  const pub = () => ({ ...S, out: outDir(), hasKey: !!getKey() });
  H('boot', async () => ({ version: app.getVersion(), gpu: await readGpu() }));
  H('state', () => ({ jobs: jobs().map((j) => ({ ...j, saved: undefined })), characters: characters(), settings: pub(), packs: packs.status(), disk: driveInfo(), dark: nativeTheme.shouldUseDarkColors }));
  H('settings', (x) => { if (['key', 'local'].includes(x.engine)) S.engine = x.engine; if (['pop', 'dark', 'light'].includes(x.theme)) { S.theme = x.theme; nativeTheme.themeSource = look(); win.setTitleBarOverlay(bar()); } if (['tl', 'tr', 'bl', 'br'].includes(x.corner)) S.corner = x.corner; if (typeof x.sharp === 'boolean') S.sharp = x.sharp; if (x.welcomed) S.welcomed = true; if (characters().some((c) => c.id === x.character)) S.character = x.character; for (const k of ['imageModel', 'videoModel']) if (/^[\w.-]{3,80}$/.test(x[k] || '')) S[k] = x[k]; save(); tell(); return pub(); });
  nativeTheme.on('updated', () => { send('theme', nativeTheme.shouldUseDarkColors); try { win.setTitleBarOverlay(bar()); } catch { /* closing */ } });
  H('make', add); H('pick', ({ id, photo }) => { const j = job(id); if (!j || j.status !== 'review' || !j.photos.includes(photo)) throw new Error('Choose a photo first.'); setJob(id, { pick: photo, status: 'queued', stage: 'In the queue' }); tell(); pump(); });
  H('cancel', (id) => { if (running === id) maker.stop(); else setJob(id, { status: 'failed', error: 'You stopped this.' }); tell(); }); H('retry', (id) => { setJob(id, { status: 'queued', stage: 'In the queue', error: '' }); tell(); pump(); });
  H('remove', async (id) => { if (running === id) throw new Error('Stop it first.'); await shell.trashItem(dirOf(id)); tell(); }); H('reveal', (id) => { const j = job(id), f = j.saved && fs.existsSync(j.saved) ? j.saved : path.join(dirOf(id), j.video || (j.photos || [])[0] || 'job.json'); shell.showItemInFolder(f); }); H('open-folder', () => { fs.mkdirSync(outDir(), { recursive: true }); return shell.openPath(outDir()); });
  H('key-set', async (k) => { k = String(k).trim(); if (!/^[\w.-]{20,200}$/.test(k)) throw new Error('That does not look like a Gemini key. Copy it again, without spaces.'); if (!safeStorage.isEncryptionAvailable()) throw new Error('Windows could not protect the key, so it was not saved.'); fs.writeFileSync(KEY, safeStorage.encryptString(k)); tell(); });
  H('key-clear', () => { fs.rmSync(KEY, { force: true }); tell(); });
  H('key-test', async () => { const r = await gemini.testKey(getKey()); if (!r.ok) throw new Error(r.error); if (!r.image.includes(S.imageModel)) S.imageModel = r.image[0] || ''; if (!r.video.includes(S.videoModel)) S.videoModel = r.video[0] || ''; save(); tell(); return r; });
  H('pack-start', (k) => packs.start(k)); H('pack-pause', (k) => packs.pause(k)); H('pack-remove', (k) => { if (running) throw new Error('A video is being made. Try again when it is finished.'); engine.stop(); return packs.remove(k); });
  const folder = async (title) => { const r = await dialog.showOpenDialog(win, { title, properties: ['openDirectory', 'createDirectory'] }); return r.canceled ? null : r.filePaths[0]; };
  H('base-pick', async () => { if (packs.busy() || running) throw new Error('Wait until the download or video is finished.'); const f = await folder('Choose where the models are kept (up to 130 GB)'); if (f) { engine.stop(); S.base = /influencer studio models$/i.test(f) || fs.existsSync(path.join(f, 'models')) ? f : path.join(f, 'Vynoriq Influencer Studio Models'); save(); tell(); } });
  H('out-pick', async () => { const f = await folder('Choose where finished videos are saved'); if (f) { S.out = f; save(); tell(); } }); H('engine-test', async () => { if (running) throw new Error('A video is being made now.'); const r = await engine.test(); engine.stop(); if (!r.ok) throw new Error(r.error); return r; });
  H('upload', async (type) => { const ext = { video: ['mp4', 'mov', 'webm', 'mkv', 'm4v'], song: ['mp3', 'wav', 'm4a', 'aac', 'flac', 'ogg', 'opus', 'mp4', 'mov'], photo: ['png', 'jpg', 'jpeg', 'webp'] }[type]; if (!ext) throw new Error('Unknown file type.'); const r = await dialog.showOpenDialog(win, { title: { video: 'Choose a movement video', song: 'Choose a song', photo: 'Choose a photo' }[type], properties: ['openFile'], filters: [{ name: 'Files', extensions: ext }] }); if (r.canceled) return null;
    const f = r.filePaths[0]; if (fs.statSync(f).size > 1e9) throw new Error('This file is bigger than 1 GB.'); const p = type === 'photo' ? {} : await M.probe(f); if (type === 'video' && (!p.w || p.secs < 2)) throw new Error('The video must be at least 2 seconds long.'); const n = Date.now().toString(36) + path.extname(f).toLowerCase(); fs.copyFileSync(f, path.join(UPS, n)); return { name: n, label: path.basename(f), secs: p.secs || 0 }; });
  const addChar = (o, files) => { const id = 'c' + Date.now().toString(36), d = path.join(CHARS, id); fs.mkdirSync(d); for (const [a, b] of files) fs.copyFileSync(a, path.join(d, b)); write(path.join(d, 'character.json'), { ...o, at: Date.now() }); S.character = id; save(); tell(); return id; };
  H('save-face', ({ id, photo }) => { const j = job(id); if (!j || j.kind !== 'faces' || !j.photos.includes(photo)) throw new Error('Choose a face first.'); const c = addChar({ name: j.who.name, age: j.who.age, man: j.who.man, file: 'face.png', look: `${CAT.looks[j.who.pick.look][1]}, ${CAT.hair[j.who.pick.hair][1]}` }, [[path.join(dirOf(id), photo), 'face.png']]); setJob(id, { status: 'used' }); tell(); return c; });
  H('add-character', (x) => { const n = text(x.name, 40), age = Math.round(+x.age); if (!n) throw new Error('Write a name.'); if (!(age >= 21 && age <= 70)) throw new Error('The age must be 21 to 70.'); if (x.ai !== true) throw new Error('Tick that this is an AI-made adult, not a real person.'); const f = upload(x.face), b = x.body ? upload(x.body) : null, fe = 'face' + path.extname(f), be = b ? 'body' + path.extname(b) : ''; return addChar({ name: n, age, man: x.man === true, file: fe, body: be || undefined }, [[f, fe], ...(b ? [[b, be]] : [])]); });
  H('remove-character', async (id) => { if (!ID.test(id) || !fs.existsSync(path.join(CHARS, id))) throw new Error('A starter character cannot be deleted.'); await shell.trashItem(path.join(CHARS, id)); if (S.character === id) S.character = 'lina'; save(); tell(); });
  H('open-site', (k) => shell.openExternal({ key: 'https://aistudio.google.com/apikey', price: 'https://ai.google.dev/gemini-api/docs/pricing', site: 'https://vynoriq.com/', help: 'https://vynoriq.com/contact-us' }[k] || 'https://vynoriq.com/'));
  H('licences', () => shell.openPath(app.isPackaged ? path.join(path.dirname(process.execPath), 'THIRD_PARTY_NOTICES.txt') : path.join(ROOT, 'THIRD_PARTY_NOTICES.txt')));
  H('fullscreen', () => win.setFullScreen(!win.isFullScreen())); H('quit', () => win.close()); H('menu', (role) => { if (['undo', 'redo', 'cut', 'copy', 'paste', 'selectAll'].includes(role)) win.webContents[role](); if (role === 'minimize') win.minimize(); if (role === 'zoomIn') win.webContents.setZoomLevel(win.webContents.getZoomLevel() + 0.5); if (role === 'zoomOut') win.webContents.setZoomLevel(win.webContents.getZoomLevel() - 0.5); if (role === 'zoomReset') win.webContents.setZoomLevel(0); });
  create();
  const up = createUpdater({ product: 'influencer-studio', current: app.getVersion(), dir: UD, publicKey: fs.readFileSync(path.join(__dirname, 'update-public.pem'), 'utf8'), onChange: (s) => { leaving = s.phase === 'closing'; send('update', s); }, beforeInstall: async () => (running ? 'A video is being made. Update when it is finished.' : packs.busy() ? 'A download is running. Pause it first.' : true), quit: () => { quitting = true; engine.stop(); app.quit(); } });
  ipcMain.handle('update-status', () => up.status()); ipcMain.handle('update-check', () => up.check()); ipcMain.handle('update-install', () => up.install()); ipcMain.handle('update-auto', (_e, on) => up.setAuto(on === true)); if (app.isPackaged) up.start();
  pump();
});
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('before-quit', () => { quitting = true; packs.stopAll(); maker.stop(); engine.stop(); });
app.on('window-all-closed', () => app.quit());
