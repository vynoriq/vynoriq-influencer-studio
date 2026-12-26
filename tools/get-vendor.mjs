// Puts FFmpeg (LGPL shared build) and 7-Zip into vendor/.  node tools/get-vendor.mjs   (needs tar, which Windows 10 and 11 have)
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const TAG = 'autobuild-2026-11-30-12-45', V = 'vendor/ffmpeg'; fs.mkdirSync(V, { recursive: true }); fs.mkdirSync('vendor/7zip', { recursive: true });
const api = await (await fetch(`https://api.github.com/repos/BtbN/FFmpeg-Builds/releases/tags/${TAG}`)).json(), a = api.assets.find((x) => /win64-lgpl-shared-8.*\.zip$/.test(x.name)) ?? api.assets.find((x) => /win64-lgpl-shared.*\.zip$/.test(x.name));
fs.writeFileSync('ff.zip', Buffer.from(await (await fetch(a.browser_download_url)).arrayBuffer())); fs.mkdirSync('_ff', { recursive: true }); execFileSync('tar', ['-xf', 'ff.zip', '-C', '_ff']);
const top = path.join('_ff', fs.readdirSync('_ff')[0]); for (const f of fs.readdirSync(path.join(top, 'bin'))) if (!/ffplay/.test(f)) fs.copyFileSync(path.join(top, 'bin', f), path.join(V, f)); fs.copyFileSync(path.join(top, 'LICENSE.txt'), path.join(V, 'LICENSE.txt'));
fs.rmSync('_ff', { recursive: true }); fs.rmSync('ff.zip'); fs.copyFileSync('node_modules/7zip-bin/win/x64/7za.exe', 'vendor/7zip/7za.exe'); console.log('vendor ready:', a.name);
