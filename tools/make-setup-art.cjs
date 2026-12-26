/* Pictures for the installer window, drawn once for every Windows display scale so they are always sharp.
 * node tools/make-setup-art.cjs */
const fs = require('fs'), path = require('path'), os = require('os'); const { execFileSync } = require('child_process');
const root = path.join(__dirname, '..'), out = path.join(root, 'build/setup'), tmp = path.join(root, '_shots/setup'); const uri = (f) => `data:image/png;base64,${fs.readFileSync(f).toString('base64')}`;
const W = 900, H = 540, SCALES = [100, 125, 150, 175, 200, 225, 250, 300]; const font = uri(path.join(root, 'ui/inter.woff2')).replace('image/png', 'font/woff2');
const icon = uri(path.join(root, 'build/icon.png')); const tick = '<svg width="18" height="18" viewBox="0 0 18 18"><circle cx="9" cy="9" r="9" fill="#2a0615" opacity="1"/><path d="M5.4 9.3l2.4 2.4 4.8-5" fill="none" stroke="#ffc53d" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const base = `@font-face{font-family:Inter;src:url(${font});font-weight:100 900}*{box-sizing:border-box;margin:0}body{width:${W}px;height:${H}px;overflow:hidden;font-family:Inter;color:#2a0615;background:#ff5d8f;-webkit-font-smoothing:antialiased}`;
const art = (n) => uri(path.join(root, 'ui/art', n)).replace('image/png', n.endsWith('.webp') ? 'image/webp' : 'image/jpeg');
const page = (cast, wall, ball, left) => `<style>${base}
.ball{position:absolute;width:760px;height:760px;border-radius:50%;left:402px;top:110px;background:${ball}}.art img{position:absolute;filter:drop-shadow(0 8px 12px #6b173044)}
.l{position:absolute;left:44px;top:36px;width:350px}.l img{width:74px;height:74px;display:block}h1{font-size:35px;line-height:.98;font-weight:830;letter-spacing:-.045em;margin-top:18px}p{margin-top:12px;font-size:14px;line-height:1.45;font-weight:500}
li{display:flex;gap:10px;align-items:center;list-style:none;font-size:13.5px;font-weight:550;margin-top:10px}ul{padding:0;margin-top:16px}li svg{flex:none}
</style><div class="ball"></div><div class="art">${cast.map(([n, st]) => `<img src="${art(n + '.webp')}" style="${st}">`).join('')}</div><div class="l"><img src="${icon}">${left}</div>`;
const PAGES = {
  welcome: page([['leo', 'height:400px;left:420px;bottom:-8px'], ['noor', 'height:410px;left:660px;bottom:-8px'], ['maya', 'height:400px;left:560px;bottom:-60px']], 0, '#ffc53d', `<h1>Vynoriq Influencer Studio</h1><p>Make an AI character and film it in any place and outfit.</p><ul><li>${tick}The same face in every video</li><li>${tick}On your own graphics card, or with your key</li><li>${tick}Free, with no Vynoriq account</li></ul>`),
  install: page([['emi', 'height:470px;left:520px;bottom:-20px']], 0, '#7ff0d0', `<h1>Installing</h1><p>This takes about a minute.<br>You can keep working.</p>`),
  done: page([['adam', 'height:440px;left:620px;bottom:-14px'], ['lina', 'height:440px;left:440px;bottom:-24px']], 0, '#7fb2ff', `<h1>Ready to use</h1><p>Open the studio, choose where the AI should work, and make your first video.</p><ul><li>${tick}Models download inside the app</li><li>${tick}You can pause and continue</li></ul>`),
};
const BTN = { install: ['Install', 344, 44, 'main'], change: ['Change', 84, 34, 'side'], open: ['Open the studio', 232, 44, 'main'], close: ['Close', 100, 44, 'side'] };
const look = (kind, hot) => (kind === 'main' ? `color:#fff;background:${hot ? '#4a1229' : '#2a0615'}` : `color:#2a0615;background:${hot ? '#ffe0ea' : '#ffffff'};box-shadow:inset 0 0 0 1px ${hot ? '#ffffff' : '#ffffff'}`);
// Every button on one sheet, at places that land on whole pixels at every scale; crop.json says where.
const crop = {}; const spots = Object.entries(BTN).flatMap(([n, [t, w, h, k]], r) => [0, 1].map((hot) => { const x = hot * 400, y = r * 80; crop[`${hot ? 'h' : 'b'}-${n}`] = [x, y, w, h]; return `<b style="left:${x}px;top:${y}px;width:${w}px;height:${h}px;${look(k, hot)}">${t}</b>`; }));
PAGES.buttons = `<style>${base}b{position:absolute;display:grid;place-items:center;border-radius:10px;font-size:14px;font-weight:650;letter-spacing:-.005em}</style>${spots.join('')}`;
const EDGE = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find((f) => fs.existsSync(f));
fs.mkdirSync(tmp, { recursive: true }); fs.writeFileSync(path.join(tmp, 'crop.json'), JSON.stringify(crop));
const { spawn } = require('child_process'); const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'setup-art-')); const b = spawn(EDGE, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--disable-extensions', '--remote-debugging-port=0', `--user-data-dir=${prof}`, 'about:blank'], { stdio: 'ignore' });
  let port = ''; for (let k = 0; k < 100 && !port; k++) { await wait(150); try { port = fs.readFileSync(path.join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch { /* not up yet */ } }
  const tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r)); let id = 0; const open = new Map(); ws.onmessage = (m) => { const d = JSON.parse(m.data); open.get(d.id)?.(d.result ?? d.error); open.delete(d.id); };
  const cdp = (method, params = {}) => new Promise((r) => { open.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  for (const [n, h] of Object.entries(PAGES)) { const f = path.join(tmp, n + '.html'); fs.writeFileSync(f, `<!doctype html><meta charset="utf-8">${h}`);
    for (const z of SCALES) { await cdp('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: z / 100, mobile: false }); await cdp('Page.navigate', { url: require('url').pathToFileURL(f).href }); await wait(250); await cdp('Runtime.evaluate', { expression: 'Promise.all([document.fonts.ready,...[...document.images].map((i)=>i.decode())]).then(()=>new Promise((r)=>setTimeout(r,200)))', awaitPromise: true }); const r = await cdp('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(tmp, `${n}-${z}.png`), Buffer.from(r.data, 'base64')); } }
  await Promise.race([cdp('Browser.close'), wait(2000)]); b.kill();
  execFileSync('python', [path.join(__dirname, 'make-setup-art.py'), tmp, out, path.join(root, 'build')], { stdio: 'inherit' });
})();
