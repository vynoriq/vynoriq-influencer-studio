/* Local engine: the node graphs we send to the engine (ComfyUI API format). Pure functions, no I/O, so they are tested
 * without a GPU. Each builder returns { graph, inputs } where inputs lists picture/video files that must be copied into the
 * engine's input folder first (name -> full path). Models live in one models folder that the user picks (or ours). */
'use strict';

const N = (kind, inputs) => ({ class_type: kind, inputs });

const clampSeed = (s) => (Number.isFinite(+s) && +s >= 0 ? Math.floor(+s) % 2 ** 32 : Math.floor(Math.random() * 2 ** 32));

function zImage({ prompt, seed, w, h, }) {
  const g = {
    u: N('UNETLoader', { unet_name: 'z_image_turbo_bf16.safetensors', weight_dtype: 'default' }),
    c: N('CLIPLoader', { clip_name: 'qwen_3_4b.safetensors', type: 'lumina2', device: 'default' }),
    v: N('VAELoader', { vae_name: 'ae.safetensors' }),
    p: N('CLIPTextEncode', { clip: ['c', 0], text: String(prompt) }),
    n: N('ConditioningZeroOut', { conditioning: ['p', 0] }),
    l: N('EmptySD3LatentImage', { width: w, height: h, batch_size: 1 }),
    m: N('ModelSamplingAuraFlow', { model: ['u', 0], shift: 3.0 }),
    k: N('KSampler', { model: ['m', 0], seed: clampSeed(seed), steps: 9, cfg: 1.0, sampler_name: 'res_multistep', scheduler: 'simple', positive: ['p', 0], negative: ['n', 0], latent_image: ['l', 0], denoise: 1.0 }),
    d: N('VAEDecode', { samples: ['k', 0], vae: ['v', 0] }),
    s: N('SaveImage', { images: ['d', 0], filename_prefix: 'vis' }),
  };
  return { graph: g, inputs: {} };
}

/** Qwen Image Edit with 1-3 reference pictures (refs = [{name, path}]). Used for edit, restyle, 3D stage render and same character. */
function qwenEdit({ prompt, seed, w, h, refs }) {
  if (!Array.isArray(refs) || refs.length < 1 || refs.length > 3) throw new Error('Edit needs 1 to 3 reference pictures.');
  const g = {
    u: N('UnetLoaderGGUF', { unet_name: 'qwen-image-edit-2511-Q4_0.gguf' }),
    lo: N('LoraLoaderModelOnly', { model: ['u', 0], lora_name: 'Qwen-Image-Edit-2511-Lightning-4steps-V1.0-bf16.safetensors', strength_model: 1.0 }),
    c: N('CLIPLoader', { clip_name: 'qwen_2.5_vl_7b_fp8_scaled.safetensors', type: 'qwen_image', device: 'default' }),
    v: N('VAELoader', { vae_name: 'qwen_image_vae.safetensors' }),
    m: N('ModelSamplingAuraFlow', { model: ['lo', 0], shift: 3.1 }),
    cn: N('CFGNorm', { model: ['m', 0], strength: 1.0 }),
    l: N('EmptySD3LatentImage', { width: w, height: h, batch_size: 1 }),
  };
  const im = {}; const inputs = {};
  refs.forEach((r, i) => { g[`i${i + 1}`] = N('LoadImage', { image: r.name }); im[`image${i + 1}`] = [`i${i + 1}`, 0]; inputs[r.name] = r.path; });
  g.p0 = N('TextEncodeQwenImageEditPlus', { clip: ['c', 0], vae: ['v', 0], prompt: String(prompt), ...im });
  g.n0 = N('TextEncodeQwenImageEditPlus', { clip: ['c', 0], vae: ['v', 0], prompt: '', ...im });
  for (const a of ['p', 'n']) g[a] = N('FluxKontextMultiReferenceLatentMethod', { conditioning: [a + '0', 0], reference_latents_method: 'index_timestep_zero' });
  g.k = N('KSampler', { model: ['cn', 0], seed: clampSeed(seed), steps: 4, cfg: 1.0, sampler_name: 'euler', scheduler: 'simple', positive: ['p', 0], negative: ['n', 0], latent_image: ['l', 0], denoise: 1.0 });
  g.d = N('VAEDecode', { samples: ['k', 0], vae: ['v', 0] }); g.s = N('SaveImage', { images: ['d', 0], filename_prefix: 'vis' });
  return { graph: g, inputs };
}

const WAN_NEG = 'vivid colours, overexposed, static, blurry details, subtitles, worst quality, low quality, jpeg artefacts, ugly, extra fingers, badly drawn hands, badly drawn face, deformed, fused fingers, still picture, messy background, three legs, walking backwards';
/** Wan 2.2 image to video, 4 steps (lightx2v). seconds at 16 fps; length must be 4n+1. */
function wanI2V({ prompt, seed, w, h, seconds = 5, image }) {
  if (!image || !image.name) throw new Error('Pick a start picture first.');
  const length = Math.min(121, Math.max(17, Math.round((seconds * 16) / 4) * 4 + 1));
  const g = {
    c: N('CLIPLoader', { clip_name: 'umt5_xxl_fp8_e4m3fn_scaled.safetensors', type: 'wan', device: 'default' }),
    v: N('VAELoader', { vae_name: 'wan_2.1_vae.safetensors' }),
    p0: N('CLIPTextEncode', { clip: ['c', 0], text: String(prompt) }), n0: N('CLIPTextEncode', { clip: ['c', 0], text: WAN_NEG }),
    i: N('LoadImage', { image: image.name }),
    w: N('WanImageToVideo', { positive: ['p0', 0], negative: ['n0', 0], vae: ['v', 0], width: w, height: h, length, batch_size: 1, start_image: ['i', 0] }),
  };
  for (const [a, f] of [['h', 'High'], ['l', 'Low']]) {
    g['u' + a] = N('UnetLoaderGGUF', { unet_name: `Wan2.2-I2V-A14B-${f}Noise-Q4_K_S.gguf` });
    g['o' + a] = N('LoraLoaderModelOnly', { model: ['u' + a, 0], lora_name: `wan2.2_i2v_lightx2v_4steps_lora_v1_${f.toLowerCase()}_noise.safetensors`, strength_model: 1.0 });
    g['m' + a] = N('ModelSamplingSD3', { model: ['o' + a, 0], shift: 5.0 });
  }
  const k = { noise_seed: clampSeed(seed), steps: 4, cfg: 1.0, sampler_name: 'euler', scheduler: 'simple', positive: ['w', 0], negative: ['w', 1] };
  g.k1 = N('KSamplerAdvanced', { model: ['mh', 0], add_noise: 'enable', latent_image: ['w', 2], start_at_step: 0, end_at_step: 2, return_with_leftover_noise: 'enable', ...k });
  g.k2 = N('KSamplerAdvanced', { model: ['ml', 0], add_noise: 'disable', latent_image: ['k1', 0], start_at_step: 2, end_at_step: 10000, return_with_leftover_noise: 'disable', ...k });
  g.d = N('VAEDecode', { samples: ['k2', 0], vae: ['v', 0] }); g.cv = N('CreateVideo', { images: ['d', 0], fps: 16.0 });
  g.s = N('SaveVideo', { video: ['cv', 0], filename_prefix: 'vis', format: 'mp4', codec: 'h264' });
  return { graph: g, inputs: { [image.name]: image.path }, frames: length };
}

/** Wan Animate 2: the picture does exactly what the person in the video does. parts = frames per segment (4n+1). */
function animate({ look, motion, image, video, seed, w = 576, h = 1024, parts = [81], fps = 24 }) {
  const S = { resize_type: 'scale dimensions', 'resize_type.width': w, 'resize_type.height': h, 'resize_type.crop': 'center', scale_method: 'area' };
  const g = {
    u: N('UNETLoader', { unet_name: 'wan_animate_2_distill_int8_convrot.safetensors', weight_dtype: 'default' }), c: N('CLIPLoader', { clip_name: 'umt5_xxl_fp8_e4m3fn_scaled.safetensors', type: 'wan', device: 'default' }), v: N('VAELoader', { vae_name: 'wan_2.1_vae.safetensors' }),
    cv: N('CLIPVisionLoader', { clip_name: 'clip_vision_h.safetensors' }), p: N('CLIPTextEncode', { clip: ['c', 0], text: look }), pm: N('CLIPTextEncode', { clip: ['c', 0], text: motion }), n: N('CLIPTextEncode', { clip: ['c', 0], text: WAN_NEG }),
    i0: N('LoadImage', { image: image.name }), i: N('ResizeImageMaskNode', { input: ['i0', 0], ...S }), d0: N('LoadVideo', { file: video.name }), d1: N('GetVideoComponents', { video: ['d0', 0] }), d: N('ResizeImageMaskNode', { input: ['d1', 0], ...S }), d2: N('ImageFromBatch', { image: ['d', 0], batch_index: 0, length: 1 }),
    e: N('CLIPVisionEncode', { clip_vision: ['cv', 0], image: ['i', 0], crop: 'none' }), em: N('CLIPVisionEncode', { clip_vision: ['cv', 0], image: ['d2', 0], crop: 'none' }),
    uc: N('WanAnimate2Cache', { model: ['u', 0], device: 'cpu', dtype: 'int8' }), ms: N('ModelSamplingSD3', { model: ['uc', 0], shift: 5.0 }), sg: N('BasicScheduler', { model: ['uc', 0], scheduler: 'simple', steps: 10, denoise: 1.0 }), sm: N('KSamplerSelect', { sampler_name: 'lcm' }),
  };
  let last = ['x0', 0];
  parts.forEach((n, j) => {
    const k = { positive: ['p', 0], negative: ['n', 0], vae: ['v', 0], width: w, height: h, length: n, batch_size: 1, reference_image: ['i', 0], pose_video: ['d', 0], clip_vision_output: ['e', 0], positive_pose: ['pm', 0], clip_vision_output_pose: ['em', 0], video_frame_offset: 0, pose_strength: 1.0, pose_start_percent: 0.0, pose_end_percent: 1.0, reference_image_strength: 1.0 };
    if (j) { k.continue_motion = [`x${j - 1}`, 0]; k.video_frame_offset = [`w${j - 1}`, 5]; }
    g[`w${j}`] = N('WanAnimate2ToVideo', k);
    g[`k${j}`] = N('SamplerCustom', { model: ['ms', 0], add_noise: true, noise_seed: clampSeed(seed), cfg: 1.0, positive: [`w${j}`, 0], negative: [`w${j}`, 1], sampler: ['sm', 0], sigmas: ['sg', 0], latent_image: [`w${j}`, 2] });
    g[`t${j}`] = N('TrimVideoLatent', { samples: [`k${j}`, 0], trim_amount: [`w${j}`, 3] }); g[`x${j}`] = N('VAEDecode', { samples: [`t${j}`, 0], vae: ['v', 0] });
    if (j) { g[`y${j}`] = N('ImageFromBatch', { image: [`x${j}`, 0], batch_index: 1, length: 4096 }); g[`b${j}`] = N('ImageBatch', { image1: last, image2: [`y${j}`, 0] }); last = [`b${j}`, 0]; }
  });
  g.o = N('CreateVideo', { images: last, fps }); g.s = N('SaveVideo', { video: ['o', 0], filename_prefix: 'vis', format: 'mp4', codec: 'h264' });
  return { graph: g, inputs: { [image.name]: image.path, [video.name]: video.path } };
}
/** 81 frames first, then parts that continue from the last 4, at most 5 parts (16 s at 24 fps). */
function danceParts(n) { const p = [Math.min(81, n - ((n - 1) % 4))]; let left = n - p[0]; while (left >= 8 && p.length < 5) { let k = Math.min(81, left + 4); k -= (k - 1) % 4; p.push(k); left -= k - 4; } return p; }

/** ACE-Step 1.5: an instrumental track. */
function song({ tags, bpm, seed, secs = 20 }) {
  return { inputs: {}, graph: { c: N('CheckpointLoaderSimple', { ckpt_name: 'ace_step_1.5_turbo_aio.safetensors' }), l: N('EmptyAceStep1.5LatentAudio', { seconds: secs, batch_size: 1 }),
    p: N('TextEncodeAceStepAudio1.5', { clip: ['c', 1], tags, lyrics: '[Instrumental]', seed: clampSeed(seed), bpm, duration: secs, timesignature: '4', language: 'en', keyscale: 'A minor', generate_audio_codes: true, cfg_scale: 2.0, temperature: 0.85, top_p: 0.9, top_k: 0, min_p: 0.0 }),
    n: N('ConditioningZeroOut', { conditioning: ['p', 0] }), m: N('ModelSamplingAuraFlow', { model: ['c', 0], shift: 3.0 }), k: N('KSampler', { model: ['m', 0], seed: clampSeed(seed), steps: 8, cfg: 1.0, sampler_name: 'euler', scheduler: 'simple', positive: ['p', 0], negative: ['n', 0], latent_image: ['l', 0], denoise: 1.0 }),
    d: N('VAEDecodeAudio', { samples: ['k', 0], vae: ['c', 2] }), s: N('SaveAudio', { audio: ['d', 0], filename_prefix: 'vis' }) } };
}
module.exports = { zImage, qwenEdit, wanI2V, animate, danceParts, song, clampSeed };
