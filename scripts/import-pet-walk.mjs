#!/usr/bin/env node
// Local, offline importer. Neither audio nor source metadata enters the atlas.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const FRAMES = 36;
const LIMIT = 16 * 1024 * 1024;
const HELP = `Usage
  node scripts/import-pet-walk.mjs VIDEO --out DIRECTORY [options]

Use a fixed camera and select one complete movement. The video must have
transparency unless you select one of the background removal options.
  --green          Remove an evenly lit green background
  --mask VIDEO     Synchronized grayscale matte, white foreground, black background
  --vision         Segment people locally on macOS 12+ with Vision and Swift
  --foreground     Isolate one subject locally on macOS 14+ with Vision and Swift
                   Use a clean shot. All detected foreground objects are included.

  --start N        Start time in seconds (default 0)
  --duration N     Sample N seconds of action (default 1.5, range 0.25–15)
  --in-place       Remove steady horizontal travel while preserving body sway
  --size N         Square frame size in pixels (default 384, range 128–512)
  --format TYPE    png (default) or webp (requires cwebp)
  --force          Replace an existing atlas of the same format

Requires ffmpeg and ffprobe. Input and output must be local paths.
Produces walk.png or walk.webp, a single transparent 6 × 6 sheet, read
left to right then top to bottom. Playback is always 1.5 seconds at 24 fps.`;

function check(ok, message) {
  if (!ok) throw new Error(message);
}

function localPath(value) {
  check(value && !/^[a-z][a-z0-9+.-]*:\/\//i.test(value) && !/^[/\\]{2}/.test(value),
    'Provide a local file or directory path.');
  return path.resolve(value);
}

function options() {
  const { positionals, values } = parseArgs({
    options: {
      help: { type: 'boolean', short: 'h' }, out: { type: 'string' },
      green: { type: 'boolean' }, mask: { type: 'string' },
      vision: { type: 'boolean' }, foreground: { type: 'boolean' },
      start: { type: 'string', default: '0' }, duration: { type: 'string', default: '1.5' },
      size: { type: 'string', default: '384' }, format: { type: 'string', default: 'png' },
      force: { type: 'boolean' }, 'in-place': { type: 'boolean' },
    }, allowPositionals: true,
  });
  if (values.help) { console.log(HELP); return; }
  check(positionals.length === 1 && values.out, 'Provide one video and --out DIRECTORY. See --help.');
  check([values.green, values.vision, values.foreground, values.mask !== undefined].filter(Boolean).length <= 1,
    'Choose only one of --green, --mask, --foreground or --vision.');
  check(!(values.vision || values.foreground) || process.platform === 'darwin',
    '--vision and --foreground require macOS. Use --mask instead.');
  const start = Number(values.start), duration = Number(values.duration), size = Number(values.size);
  check(values.start.trim() && Number.isFinite(start) && start >= 0, '--start must be nonnegative seconds.');
  check(duration >= 0.25 && duration <= 15, '--duration must be 0.25–15 seconds.');
  check(Number.isInteger(size) && size >= 128 && size <= 512, '--size must be an integer from 128 to 512.');
  check(['webp', 'png'].includes(values.format), '--format must be png or webp.');
  const input = localPath(positionals[0]);
  const mask = values.mask === undefined ? null : localPath(values.mask);
  for (const file of [input, mask].filter(Boolean)) {
    check(fs.statSync(file).isFile(), 'Only regular local files are accepted.');
  }
  const dir = localPath(values.out);
  const dest = path.join(dir, 'walk.' + values.format);
  const other = path.join(dir, values.format === 'png' ? 'walk.webp' : 'walk.png');
  check(!fs.lstatSync(other, { throwIfNoEntry: false }), 'Another atlas already exists at ' + other);
  const previous = fs.lstatSync(dest, { throwIfNoEntry: false });
  if (previous) {
    check(values.force && previous.isFile(), 'Refusing to overwrite ' + dest + '. Choose a new directory or use --force.');
    for (const file of [input, mask].filter(Boolean)) {
      const stat = fs.statSync(file);
      check(stat.dev !== previous.dev || stat.ino !== previous.ino, 'Refusing to overwrite an input.');
    }
  }
  return { ...values, input, mask, dir, dest, start, duration, size };
}

function run(cmd, args, timeout = 90_000) {
  const result = spawnSync(cmd, args, {
    stdio: ['ignore', 'pipe', 'pipe'], timeout, killSignal: 'SIGKILL', maxBuffer: 1024 * 1024,
    windowsHide: true,
  });
  if (result.error?.code === 'ENOENT') throw new Error('Install ' + cmd + ' and make it available on PATH.');
  if (result.error) throw result.error;
  check(result.status === 0, cmd + ' failed. ' + result.stderr.toString().trim().slice(-1600));
  return result.stdout;
}

// No playlists, network protocols, attached artwork, or unbounded decoder allocations.
const localInput = ['-protocol_whitelist', 'file', '-format_whitelist',
  'mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,avi,asf,mpeg,mpegts,flv,ogg,apng,gif'];
const common = ['-v', 'error', '-max_alloc', '134217728'];
const ff = [...common, '-nostdin', '-xerror', '-filter_threads', '1', '-threads', '2'];

function probe(file) {
  const info = JSON.parse(run('ffprobe', [...common, ...localInput, '-select_streams', 'V:0',
    '-show_entries', 'stream=codec_name,pix_fmt,width,height,sample_aspect_ratio,duration:stream_side_data=rotation:stream_tags=alpha_mode,rotate',
    '-of', 'json', file], 20_000));
  const s = info.streams?.[0];
  check(s?.width > 0 && s.height > 0, 'No decodable video stream found.');
  check(s.width <= 8192 && s.height <= 8192 && s.width * s.height <= 4096 * 2304,
    'Video exceeds the 4K input budget. Downscale the source first.');
  const [num, den] = (s.sample_aspect_ratio || '').split(':').map(Number);
  const sar = num > 0 && den > 0 ? num / den : 1;
  const rotation = Number(s.side_data_list?.find(d => d.rotation != null)?.rotation ?? s.tags?.rotate ?? 0);
  check(rotation % 90 === 0, 'Rotate the source to an upright video first.');
  const aspect = rotation % 180 ? s.height / (s.width * sar) : s.width * sar / s.height;
  check(aspect >= 1 / 16 && aspect <= 16, 'Unsupported display aspect ratio.');
  // VP8/9 transparency is stored in a separate WebM block, decoded by libvpx.
  const alpha = Object.entries(s.tags ?? {}).some(([k, v]) => k.toLowerCase() === 'alpha_mode' && v === '1');
  const decoder = alpha && (s.codec_name === 'vp8' || s.codec_name === 'vp9')
    ? ['-c:v', s.codec_name === 'vp9' ? 'libvpx-vp9' : 'libvpx'] : [];
  const hasAlpha = alpha || /^(yuva|rgba|bgra|argb|abgr|gbrap|ya|pal8|ayuv)/.test(s.pix_fmt);
  return { aspect, decoder, hasAlpha, duration: Number(s.duration) };
}

function extract(job, file, meta, output, gray = false) {
  const { w, h, start, duration } = job;
  check(!(meta.duration > 0) || meta.duration + 0.001 >= start + duration,
    'The selected interval is longer than the video. Adjust --start or --duration.');
  const format = gray ? 'gray' : 'rgba';
  const premultiply = meta.hasAlpha && !gray;
  const filters = ['setpts=PTS-STARTPTS', 'fps=fps=36/' + duration + ':start_time=0:round=near',
    ...(premultiply ? ['format=gbrap16le', 'premultiply=inplace=1'] : []),
    'scale=' + w + ':' + h + ':flags=area',
    ...(premultiply ? ['unpremultiply=inplace=1'] : []), 'format=' + format];
  run('ffmpeg', [...ff, ...localInput, ...meta.decoder, '-ss', String(start), '-t', String(duration), '-i', file,
    '-map', '0:V:0', '-an', '-sn', '-dn', '-vf', filters.join(','), '-frames:v', String(FRAMES),
    '-f', 'rawvideo', '-pix_fmt', format, output]);
  check(fs.statSync(output).size === w * h * FRAMES * (gray ? 1 : 4),
    'Incomplete video or mask. Choose a shorter interval with --duration.');
}

function segment(job) {
  const source = fileURLToPath(new URL('./pet-walk-vision.swift', import.meta.url));
  const tool = path.join(job.tmp, 'segment');
  try {
    run('swiftc', [source, '-o', tool], 180_000);
    run(tool, [job.raw, String(job.w), String(job.h), job.matte,
      job.foreground ? 'foreground' : 'person'], 180_000);
  } catch (error) {
    throw new Error(error.message + ' Try a synchronized grayscale video with --mask.');
  }
}

// Vision sometimes includes solid studio background between a person's feet.
// Only refine a uniform border, and stop at the silhouette so matching colors
// inside clothing and faces are left alone. Never alter a supplied matte.
export function clearStudioBackground(rgba, mask, w, h) {
  const [r, g, b] = rgba;
  const difference = i => Math.max(Math.abs(rgba[4 * i] - r), Math.abs(rgba[4 * i + 1] - g),
    Math.abs(rgba[4 * i + 2] - b));
  for (let x = 0; x < w; x++) {
    if (difference(x) > 8 || difference(w * (h - 1) + x) > 8) return;
  }
  for (let y = 0; y < h; y++) {
    if (difference(w * y) > 8 || difference(w * (y + 1) - 1) > 8) return;
  }
  const seen = new Uint8Array(w * h);
  const queue = new Uint32Array(w * h);
  let count = 0;
  function visit(i) {
    if (seen[i]) return;
    seen[i] = 1;
    const distance = difference(i);
    if (distance <= 12) queue[count++] = i;
    if (distance < 48) {
      const a = Math.max(0, (distance - 8) / 40);
      mask[i] = Math.round(mask[i] * a);
      if (a > 0) {
        for (let k = 0; k < 3; k++) {
          const c = rgba[k] + (rgba[i * 4 + k] - rgba[k]) / a;
          rgba[i * 4 + k] = Math.max(0, Math.min(255, Math.round(c)));
        }
      }
    }
  }
  // Seed interior gaps where the subject's shoes or ground shadow block a flood
  // from the outer border but Vision has identified clear background pixels.
  visit(0);
  for (let i = 0; i < mask.length; i++) {
    if (mask[i] <= 5 && difference(i) <= 8) visit(i);
  }
  for (let p = 0; p < count; p++) {
    const i = queue[p];
    if (i % w) visit(i - 1);
    if (i % w < w - 1) visit(i + 1);
    if (i >= w) visit(i - w);
    if (i < w * (h - 1)) visit(i + w);
  }
}

function frameBounds(rgba, matte, { w, h, green }, frame) {
  let left = w, right = -1, top = h, bottom = -1, visible = 0, clear = 0, border = 0;
  let mass = 0, moment = 0;
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i += 4) {
      let alpha = rgba[i + 3];
      if (matte) alpha = Math.round(alpha * matte[i >> 2] / 255);
      if (green) {
        const g = rgba[i + 1], other = Math.max(rgba[i], rgba[i + 2]);
        const t = Math.max(0, Math.min(1, (g - other - 14) / Math.max(28, g * 0.36)));
        alpha = Math.round(alpha * (1 - t * t * (3 - 2 * t)));
        if (t > 0) rgba[i + 1] = Math.min(g, other + 12);
      }
      rgba[i + 3] = alpha;
      if (alpha <= 5) {
        rgba.writeUInt32LE(0, i);
        clear++;
        continue;
      }
      if (alpha >= 128) {
        visible++;
        if (!x || !y || x === w - 1 || y === h - 1) border++;
      }
      if (alpha >= 12) {
        mass += alpha;
        moment += alpha * x;
        left = Math.min(left, x); right = Math.max(right, x);
        top = Math.min(top, y); bottom = Math.max(bottom, y);
      }
    }
  }
  const prefix = 'Frame ' + frame + ' ';
  check(visible >= w * h * 0.001, prefix + 'is empty. Try --mask or choose a different interval.');
  check(clear >= w * h * 0.10, prefix + 'has an opaque background. Supply alpha, --green, --mask, --vision or --foreground.');
  check(border < (w + h) * 0.04, prefix + 'touches the image edge. Use uncropped full-body footage.');
  return { left, right, top, bottom, center: moment / mass };
}

// Least-squares slope of horizontal foreground centroids. Use the slope alone,
// so each footfall still shifts the weight of the body naturally.
function framing(frames, inPlace) {
  const mid = (frames.length - 1) / 2;
  let numerator = 0, denominator = 0;
  for (const [i, frame] of frames.entries()) {
    numerator += (i - mid) * frame.center;
    denominator += (i - mid) ** 2;
  }
  const drift = inPlace ? numerator / denominator : 0;
  const offsets = frames.map((_, i) => Math.round(drift * (i - mid)));
  return {
    left: Math.min(...frames.map((b, i) => b.left - offsets[i])),
    right: Math.max(...frames.map((b, i) => b.right - offsets[i])),
    top: Math.min(...frames.map(b => b.top)),
    bottom: Math.max(...frames.map(b => b.bottom)),
    offsets,
  };
}

function measure(job) {
  const { raw, matte, w, h } = job;
  const frame = Buffer.alloc(w * h * 4);
  const mask = matte && Buffer.alloc(w * h);
  const bounds = [];
  let first, motion = false;
  const fd = fs.openSync(raw, 'r+');
  let md;
  try {
    if (mask) md = fs.openSync(matte, 'r');
    for (let i = 0; i < FRAMES; i++) {
      const pos = i * frame.length;
      check(fs.readSync(fd, frame, 0, frame.length, pos) === frame.length, 'Incomplete frame.');
      if (mask) check(fs.readSync(md, mask) === mask.length, 'Incomplete matte.');
      if (job.vision) clearStudioBackground(frame, mask, w, h);
      bounds.push(frameBounds(frame, mask, job, i + 1));
      if (!first) first = Buffer.from(frame);
      else if (!frame.equals(first)) motion = true;
      check(fs.writeSync(fd, frame, 0, frame.length, pos) === frame.length, 'Could not write a frame.');
    }
  } finally {
    if (md !== undefined) fs.closeSync(md);
    fs.closeSync(fd);
  }
  check(motion, 'All frames are identical. Select a moving interval.');
  return framing(bounds, job['in-place']);
}

function encode(job, bounds) {
  // One crop for the whole sequence preserves foot contacts and movement in depth.
  const { size, w, h, tmp } = job;
  const width = bounds.right - bounds.left + 1, height = bounds.bottom - bounds.top + 1;
  const ratio = 0.84 * size / Math.max(width, height);
  const scaled = [width, height].map(n => Math.max(1, Math.round(n * ratio)));
  const png = path.join(tmp, 'walk.png');
  // Pad before cropping so a stabilized crop may safely pass either source edge.
  const origins = bounds.offsets.map(dx => bounds.left + dx);
  const padLeft = Math.max(0, -Math.min(...origins));
  const padded = padLeft + Math.max(w, Math.max(...origins) + width);
  const x = origins.every(v => v === origins[0]) ? origins[0] + padLeft
    : origins.map((v, i) => (v + padLeft) + '*eq(n\\,' + i + ')').join('+');
  const filters = [
    ...(padded > w ? ['pad=' + padded + ':ih:' + padLeft + ':0:color=black@0'] : []),
    'crop=' + [width, height, x, bounds.top].join(':'),
    'format=gbrap16le', 'premultiply=inplace=1', 'scale=' + scaled.join(':') + ':flags=lanczos',
    'unpremultiply=inplace=1', 'format=rgba', 'pad=' + size + ':' + size + ':(ow-iw)/2:(oh-ih)/2:color=black@0',
    'tile=6x6:nb_frames=36', 'setsar=1',
  ];
  run('ffmpeg', [...ff, '-f', 'rawvideo', '-video_size', w + 'x' + h, '-pixel_format', 'rgba', '-framerate', '24',
    '-i', job.raw, '-vf', filters.join(','), '-frames:v', '1', '-map_metadata', '-1', '-c:v', 'png',
    '-pix_fmt', 'rgba', '-compression_level', '8', '-f', 'image2', '-update', '1', png]);
  if (job.format === 'png') return png;
  const webp = path.join(tmp, 'walk.webp');
  run('cwebp', ['-quiet', '-q', '92', '-alpha_q', '100', '-m', '5', '-o', webp, '--', png]);
  return webp;
}

// Match PetWalkClip.validCells after the whole sequence has been reframed.
// A tiny subject travelling far can be visible in the input but vanish at desktop size.
function validateSheet(file) {
  const alpha = run('ffmpeg', [...ff, '-i', file, '-vf', 'alphaextract,scale=144:144:flags=area',
    '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'gray', 'pipe:1']);
  for (let i = 0; i < FRAMES; i++) {
    const origin = Math.floor(i / 6) * 24 * 144 + (i % 6) * 24;
    let visible = 0, clear = 0;
    for (let y = 0; y < 24; y++) {
      for (let x = 0; x < 24; x++) {
        const a = alpha[origin + y * 144 + x];
        if (a > 127) visible++;
        if (a < 16) clear++;
      }
    }
    check(visible >= 4 && clear >= 57, 'Frame ' + (i + 1) + ' is unusable at desktop size. Check the framing.');
  }
}

function publish(job, encoded) {
  const bytes = fs.statSync(encoded).size;
  check(bytes > 0 && bytes <= LIMIT, 'Atlas exceeds 16 MiB. Reduce --size or use --format webp.');
  validateSheet(encoded);
  fs.mkdirSync(job.dir, { recursive: true });
  const stage = fs.mkdtempSync(path.join(job.dir, '.walk-'));
  try {
    const staged = path.join(stage, path.basename(job.dest));
    fs.copyFileSync(encoded, staged);
    if (job.force) fs.renameSync(staged, job.dest);
    else {
      try { fs.linkSync(staged, job.dest); } catch (err) {
        if (err && (err.code === 'ENOTSUP' || err.code === 'EPERM' || err.code === 'EXDEV')) {
          fs.copyFileSync(staged, job.dest, fs.constants.COPYFILE_EXCL);
        } else { throw err; }
      }
    }
  } finally {
    fs.rmSync(stage, { recursive: true, force: true });
  }
  console.log('Saved ' + job.dest + ' (' + bytes + ' bytes, 36 × ' + job.size + 'px, 24 fps, 1.5 s)');
}

function main(job) {
  if (!job) return;
  const meta = probe(job.input);
  const maskMeta = job.mask && probe(job.mask);
  check(!maskMeta || Math.abs(maskMeta.aspect / meta.aspect - 1) < 0.005, 'Mask and video aspect ratios differ.');
  // Bound the temporary RGB and matte streams independently of source resolution.
  const longest = Math.min(job.size * 2, 1024);
  job.w = Math.max(1, Math.round(longest * Math.min(1, meta.aspect)));
  job.h = Math.max(1, Math.round(longest * Math.min(1, 1 / meta.aspect)));
  job.tmp = fs.mkdtempSync(path.join(tmpdir(), 'oasis-walk-'));
  try {
    job.raw = path.join(job.tmp, 'video.rgba');
    job.matte = (job.mask || job.vision || job.foreground) && path.join(job.tmp, 'mask.gray');
    extract(job, job.input, meta, job.raw);
    if (job.mask) extract(job, job.mask, maskMeta, job.matte, true);
    if (job.vision || job.foreground) segment(job);
    publish(job, encode(job, measure(job)));
  } finally {
    fs.rmSync(job.tmp, { recursive: true, force: true });
  }
}

const isEntry = () => {
  if (!process.argv[1]) return false;
  const a = fs.realpathSync(process.argv[1]), b = fileURLToPath(import.meta.url);
  return process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b;
};
if (isEntry()) {
  try {
    main(options());
  } catch (error) {
    console.error('Walk import failed. ' + error.message);
    process.exitCode = 1;
  }
}
