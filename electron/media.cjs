/* FFmpeg jobs: cutting, joining, music, the AI label. FFmpeg is a separate program in vendor/ffmpeg (LGPL). */
'use strict';
const path = require('path'), { spawn, execFile } = require('child_process');
function media(dir) {
  const FF = path.join(dir, 'ffmpeg.exe'), FP = path.join(dir, 'ffprobe.exe'); let live = null;
  const ff = (...a) => new Promise((ok, no) => { const p = live = spawn(FF, ['-hide_banner', '-v', 'error', '-y', ...a.map(String)], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] }); let t = ''; p.stderr.on('data', (b) => { t = (t + b).slice(-1500); }); p.on('error', no); p.on('close', (c) => { live = null; if (c) no(new Error('The video could not be put together. ' + t.trim().split('\n').pop().slice(0, 180))); else ok(); }); });
  const probe = (f) => new Promise((ok, no) => execFile(FP, ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', f], { windowsHide: true, maxBuffer: 8e6 }, (e, o) => { if (e) return no(new Error('This file could not be read.')); const j = JSON.parse(o), v = (j.streams || []).find((s) => s.codec_type === 'video'); ok({ secs: +(j.format || {}).duration || 0, w: v ? v.width : 0, h: v ? v.height : 0, frames: v ? +v.nb_frames || 0 : 0, sound: (j.streams || []).some((s) => s.codec_type === 'audio') }); }));
  // Windows' own H.264 encoder first; OpenH264 when Windows has none (the N editions)
  let enc = null; const h264 = async () => { if (!enc) { try { await ff('-f', 'lavfi', '-i', 'color=c=black:s=640x360:d=0.2', '-c:v', 'h264_mf', '-f', 'null', '-'); enc = ['-c:v', 'h264_mf', '-rate_control', 'quality', '-quality', '90', '-pix_fmt', 'nv12']; } catch { enc = ['-c:v', 'libopenh264', '-b:v', '16M', '-pix_fmt', 'yuv420p']; } } return enc; };
  return {
    ff, probe, stop: () => live && live.kill(),
    still: (v, at, out, w = 540) => ff('-ss', at, '-i', v, '-frames:v', 1, '-vf', `scale=${w}:-2`, '-q:v', 2, out),
    /** The first `secs` of a movement video as 576 x 1024, 24 frames a second. */
    movement: async (src, from, secs, out) => ff('-ss', from, '-i', src, '-t', secs, '-vf', 'fps=24,scale=576:1024:force_original_aspect_ratio=increase,crop=576:1024,setsar=1', '-an', ...(await h264()), out),
    /** Clips one after the other, 1080 x 1920, 30 frames a second, the sound under them, the label in the chosen corner. */
    async join({ clips, secs, sound, soundFrom = 0, label, corner = 'tl', smooth, note, out }) {
      const L = clips.length * secs, inp = clips.flatMap((c) => ['-i', c]), f = clips.map((_, i) => `[${i}:v]trim=duration=${secs},setpts=PTS-STARTPTS,${smooth ? 'minterpolate=fps=30:mi_mode=mci:mc_mode=obmc:vsbmc=0' : 'fps=30'},scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos,crop=1080:1920,setsar=1[v${i}]`); let n = clips.length;
      f.push(clips.map((_, i) => `[v${i}]`).join('') + `concat=n=${clips.length}:v=1[j]`); inp.push('-i', label); const x = corner.endsWith('r') ? 'W-w-44' : '44', y = corner.startsWith('b') ? 'H-h-300' : '150'; f.push(`[j][${n}:v]overlay=${x}:${y}[v]`); n++;
      if (sound) { inp.push('-ss', soundFrom, '-i', sound); f.push(`[${n}:a]atrim=duration=${L},asetpts=PTS-STARTPTS,apad=whole_dur=${L},afade=t=in:d=0.05,afade=t=out:st=${Math.max(0, L - 1)}:d=1,loudnorm=I=-14:TP=-2:LRA=11,aresample=48000[a]`); }
      await ff(...inp, '-filter_complex', f.join(';'), '-map', '[v]', ...(sound ? ['-map', '[a]', '-c:a', 'aac', '-b:a', '192k'] : []), '-t', L, '-metadata', `comment=${note}`, '-metadata', 'description=AI-generated video', ...(await h264()), '-movflags', '+faststart', out);
    },
  };
}
module.exports = { media };
