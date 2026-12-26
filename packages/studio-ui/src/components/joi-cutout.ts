// Both halves of a video frame share one clock. The left is straight RGB,
// the right is a grey matte. Blend premultiplied colours at the handoff so
// a disappearing strand of hair never picks up the black matte background.
export function unpackJoi(pixels: Uint8ClampedArray, side: number, old?: Uint8ClampedArray, mix = 1) {
  const stride = side * 4;
  for (let y = 0; y < side; y++) {
    const start = y * stride * 2;
    for (let i = start; i < start + stride; i += 4) {
      const matte = pixels[i + stride + 1]!;
      const alpha = matte < 4 ? 0 : matte > 251 ? 255 : matte;
      if (!old || mix >= 1) { pixels[i + 3] = alpha; continue; }
      const a = old[i + 3]! * (1 - mix), b = alpha * mix;
      pixels[i + 3] = a + b;
      if (a + b > 0) for (let j = i; j < i + 3; j++) pixels[j] = (old[j]! * a + pixels[j]! * b) / (a + b);
    }
  }
}

export function paintJoi(canvas: HTMLCanvasElement, idle: HTMLVideoElement, talk: HTMLVideoElement, fail: () => void) {
  const side = canvas.width;
  const buffer = document.createElement('canvas');
  buffer.width = side * 2;
  buffer.height = side;
  const src = buffer.getContext('2d', { willReadFrequently: true });
  const out = canvas.getContext('2d');
  if (!src || !out || !idle.requestVideoFrameCallback) { fail(); return; }
  let source: HTMLVideoElement | undefined, start = 0, stopped = false;
  let last: ImageData | undefined, from: ImageData | undefined;

  const observe = (movie: HTMLVideoElement) => {
    const draw = (now: number) => {
      if (stopped) return;
      if (movie.videoWidth !== 1280 || movie.videoHeight !== 640) { fail(); return; }
      if (movie !== (talk.paused ? idle : talk)) {
        id = movie.requestVideoFrameCallback(draw);
        return;
      }
      if (movie !== source) {
        start = now;
        source = movie;
        from = last;
        if (movie === talk) { idle.pause(); idle.currentTime = 0; }
      }
      const t = Math.max(0, Math.min(1, (now - start) / 140));
      if (t >= 1) from = undefined;
      try {
        src.drawImage(movie, 0, 0, side * 2, side);
        // The packed seam can bleed chroma into the transparent margin during scaling.
        src.clearRect(side, 0, 1, side);
        last = src.getImageData(0, 0, side * 2, side);
        unpackJoi(last.data, side, from?.data, t * t * (3 - 2 * t));
        out.putImageData(last, 0, 0, 0, 0, side, side);
      } catch {
        fail();
        return;
      }
      if (!canvas.dataset.ready) canvas.dataset.ready = '1';
      if (!stopped) id = movie.requestVideoFrameCallback(draw);
    };
    let id = movie.requestVideoFrameCallback(draw);
    return () => movie.cancelVideoFrameCallback(id);
  };
  const endIdle = observe(idle), endTalk = observe(talk);
  return () => {
    stopped = true;
    endIdle();
    endTalk();
    buffer.width = buffer.height = 0;
    last = from = undefined;
    delete canvas.dataset.ready;
  };
}
