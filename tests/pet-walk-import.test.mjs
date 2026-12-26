import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { clearStudioBackground } from '../scripts/import-pet-walk.mjs';

const script = fileURLToPath(new URL('../scripts/import-pet-walk.mjs', import.meta.url));
const available = name => spawnSync(name, ['-version']).status === 0;
const media = available('ffmpeg') && available('ffprobe');
const videoTest = media ? test : test.skip;

function workspace(t) {
  const dir = fs.mkdtempSync(path.join(tmpdir(), 'oasis-import-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function run(args, error) {
  const result = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
  if (error) {
    assert.equal(result.status, 1, result.stdout);
    assert.match(result.stderr, error);
  } else {
    assert.equal(result.status, 0, result.stderr);
  }
}

// A rectangle moves right and gets taller, with its base fixed. Blue encodes the frame.
function makeVideo(dir, kind, frames = 48) {
  const file = path.join(dir, kind + ' test.mkv');
  const pixels = Buffer.alloc(96 * 128 * 4 * frames);
  for (let f = 0, i = 0; f < frames; f++) {
    const n = kind === 'still' ? 0 : f;
    const swaying = kind === 'right' || kind === 'left';
    const travel = Math.round(2 + 1.8 * n + 5 * Math.cos(n * 4 * Math.PI / 35));
    const x0 = swaying ? (kind === 'right' ? travel : 72 - travel) : 12 + n;
    const bounce = swaying ? Math.round(5 * Math.sin(n * Math.PI / 6)) : 0;
    const y0 = swaying ? 20 + bounce : 56 - n;
    const opaque = kind === 'opaque' || kind === 'mask' || (kind === 'flash' && f === 17);
    const bg = kind === 'green' ? 0x00ff00ff : opaque ? 0x000000ff : 0;
    const fg = kind === 'mask' ? 0xc0c0c0ff : 0xc93700ff + n * 1024;
    for (let y = 0; y < 128; y++) {
      for (let x = 0; x < 96; x++, i += 4) {
        const inside = kind === 'tiny'
          ? x >= x0 && x < x0 + 5 && y >= n * 2 + 4 && y < n * 2 + 8
          : x >= x0 && x < x0 + 24 && y >= y0 && y < 112 + bounce;
        pixels.writeUInt32BE(inside && !(kind === 'blank' && f === 5) ? fg : bg, i);
      }
    }
  }
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'rawvideo', '-s', '96x128', '-pix_fmt', 'rgba',
    '-r', '24', '-i', 'pipe:0', '-f', 'lavfi', '-i', 'anullsrc=r=8000:cl=mono', '-shortest',
    '-c:a', 'pcm_s16le', '-c:v', 'ffv1', '-pix_fmt', 'bgra', file], { input: pixels });
  return file;
}

function readSheet(filename, size) {
  const width = size * 6;
  assert.ok(fs.statSync(filename).size <= 16 * 1024 * 1024);
  const data = execFileSync('ffmpeg', ['-v', 'error', '-i', filename,
    '-pix_fmt', 'rgba', '-f', 'rawvideo', 'pipe:1'], { maxBuffer: 40 * 1024 * 1024 });
  assert.equal(data.length, width * width * 4);
  return Array.from({ length: 36 }, (_, k) => {
    const offset = Math.floor(k / 6) * size * width + (k % 6) * size;
    let left = size, right = -1, top = size, bottom = -1;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (data[(offset + y * width + x) * 4 + 3] <= 127) continue;
        left = Math.min(left, x); right = Math.max(right, x);
        top = Math.min(top, y); bottom = Math.max(bottom, y);
      }
    }
    assert.ok(left < right && top < bottom, 'empty cell ' + k);
    assert.ok(Math.min(left, top, size - right, size - bottom) >= size * 0.06);
    assert.equal(data[offset * 4 + 3], 0);
    const center = (offset + Math.floor((top + bottom) / 2) * width + Math.floor((left + right) / 2)) * 4;
    return { left, right, top, bottom, blue: data[center + 2], alpha: data[center + 3] };
  });
}

test('walk importer validates local paths, budgets and mask selection before decoding', t => {
  const dir = workspace(t);
  run(['https://example.invalid/foo.mov', '--out', dir], /local file/);
  run([dir, '--out', dir], /regular local/);
  run([dir, '--out', dir, '--size', '513'], /--size/);
  run([dir, '--out', dir, '--duration', 'Infinity'], /--duration/);
  run([dir, '--out', dir, '--green', '--mask', dir], /only one/);
  for (const option of [['--vision'], ['--green'], ['--mask', dir]]) {
    run([dir, '--out', dir, '--foreground', ...option], /only one/);
  }
  if (process.platform !== 'darwin') run([dir, '--out', dir, '--foreground'], /require macOS/);
  assert.deepEqual(fs.readdirSync(dir), []);
});

test('Vision refinement clears only connected studio background and ignores varied borders', () => {
  const input = Buffer.alloc(9 * 9 * 4, 255);
  const mask = Buffer.alloc(9 * 9, 255);
  for (let y = 2; y <= 6; y++) {
    for (let x = 2; x <= 6; x++) {
      if (x !== 4 || y !== 4) input.writeUInt32BE(0x181818ff, (y * 9 + x) * 4);
    }
  }
  clearStudioBackground(input, mask, 9, 9);
  assert.equal(mask[8], 0);
  assert.equal(mask[4 * 9 + 4], 255);
  assert.equal(mask[3 * 9 + 4], 255);
  // A confirmed transparent pixel in an enclosed gap also seeds the cleanup.
  input.writeUInt32BE(0xffffffff, (4 * 9 + 5) * 4);
  mask[4 * 9 + 5] = 0;
  clearStudioBackground(input, mask, 9, 9);
  assert.equal(mask[4 * 9 + 4], 0);
  assert.equal(mask[3 * 9 + 4], 255);
  mask.fill(255);
  input[4] = 0;
  clearStudioBackground(input, mask, 9, 9);
  assert.equal(mask[8], 255);
});

videoTest('alpha import creates one silent 6 × 6 PNG with fixed framing and row-major playback', t => {
  const dir = workspace(t);
  const out = path.join(dir, 'a new folder');
  run([makeVideo(dir, 'alpha'), '--out', out]);
  assert.deepEqual(fs.readdirSync(out), ['walk.png']);
  const file = path.join(out, 'walk.png');
  const info = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', file]));
  assert.equal(info.streams.length, 1);
  assert.equal(info.streams[0].width, 2304);
  assert.equal(info.streams[0].height, 2304);
  assert.equal(info.streams[0].pix_fmt, 'rgba');
  const cells = readSheet(file, 384);
  for (const [n, c] of cells.entries()) {
    assert.ok(Math.abs(c.blue - n * 4) <= 2, 'sample order at ' + n);
    assert.equal(c.alpha, 255);
    assert.ok(Math.abs(c.bottom - cells[0].bottom) <= 1);
    assert.ok(Math.abs((c.right - c.left) - (cells[0].right - cells[0].left)) <= 2);
    if (n) assert.ok(c.left > cells[n - 1].left && c.top < cells[n - 1].top);
  }
  assert.ok(Math.abs(cells[0].left + cells[35].right - 384) <= 3);
});

videoTest('a synchronized grayscale video supplies soft alpha over a custom interval', t => {
  const dir = workspace(t);
  run([makeVideo(dir, 'opaque'), '--out', dir, '--mask', makeVideo(dir, 'mask'),
    '--start', '0.5', '--duration', '1', '--size', '128']);
  const cells = readSheet(path.join(dir, 'walk.png'), 128);
  assert.ok(Math.abs(cells[0].blue - 12 * 4) <= 2);
  assert.ok(Math.abs(cells.at(-1).blue - 35 * 4) <= 2);
  assert.ok(cells.every(c => Math.abs(c.alpha - 192) <= 2));
});

videoTest('in-place removes drift in either direction without clipping, freezing sway or changing scale', t => {
  const dir = workspace(t);
  for (const direction of ['left', 'right']) {
    const out = path.join(dir, direction);
    run([makeVideo(dir, direction, 36), '--out', out, '--in-place', '--size', '256']);
    const cells = readSheet(path.join(out, 'walk.png'), 256);
    const extent = xs => Math.max(...xs) - Math.min(...xs);
    assert.ok(Math.abs(cells[0].left - cells.at(-1).left) <= 2);
    assert.ok(extent(cells.map(c => c.left)) >= 18 && extent(cells.map(c => c.left)) <= 25);
    assert.ok(extent(cells.map(c => c.bottom)) >= 18);
    assert.ok(extent(cells.map(c => c.right - c.left)) <= 2);
    assert.ok(extent(cells.map(c => c.bottom - c.top)) <= 2);
  }
});

videoTest('green removal produces transparent frames and WebP when available', t => {
  const dir = workspace(t);
  const format = available('cwebp') ? 'webp' : 'png';
  run([makeVideo(dir, 'green'), '--out', dir, '--green', '--format', format, '--size', '128']);
  const cells = readSheet(path.join(dir, 'walk.' + format), 128);
  assert.ok(cells.every(c => c.alpha === 255));
  assert.ok(cells.at(-1).top < cells[0].top);
});

videoTest('a single opaque or empty frame, frozen scene, or truncated mask prevents publication', t => {
  const dir = workspace(t);
  const file = path.join(dir, 'walk.png');
  fs.writeFileSync(file, 'original');
  const args = ['--out', dir, '--size', '128', '--force'];
  const alpha = makeVideo(dir, 'alpha');
  run([alpha, ...args.slice(0, -1)], /Refusing to overwrite/);
  run([makeVideo(dir, 'flash'), ...args], /Frame 18 has an opaque background/);
  run([makeVideo(dir, 'blank'), ...args], /Frame 6 is empty/);
  run([makeVideo(dir, 'still'), ...args], /identical/);
  run([makeVideo(dir, 'tiny'), ...args], /desktop size/);
  run([alpha, ...args, '--mask', makeVideo(dir, 'mask', 20)], /Incomplete|longer than/);
  run([alpha, ...args, '--format', 'webp'], /Another atlas/);
  assert.equal(fs.readFileSync(file, 'utf8'), 'original');
  run([alpha, ...args]);
  assert.equal(readSheet(file, 128).length, 36);
});
