import { smooth } from "./apple-physics";
import { makeSmokeShader } from "./smoke-shader";

function noiseTile() {
  let seed = 851;
  return Float32Array.from({ length: 256 * 256 }, () => {
    seed = seed * 16807 % 2147483647;
    return 2 * seed / 2147483647 - 1;
  });
}

// Lighter fallback for browsers without hardware canvas support.
function createPlume(ctx: CanvasRenderingContext2D, tile: Float32Array) {
  const noise = (x: number, y: number) => {
    const ix = Math.floor(x), iy = Math.floor(y);
    const u = smooth(x - ix), v = smooth(y - iy);
    const top = (iy & 255) << 8, bottom = ((iy + 1) & 255) << 8;
    const left = ix & 255, right = (ix + 1) & 255;
    return (1 - v) * (tile[top + left] * (1 - u) + tile[top + right] * u)
      + v * (tile[bottom + left] * (1 - u) + tile[bottom + right] * u);
  };
  const { width, height } = ctx.canvas;
  const image = ctx.createImageData(width, height);
  const pixels = image.data;

  return (time: number, side: number) => {
    pixels.fill(0);
    for (let row = height - 1; row >= 0; row--) {
      const rise = 1 - row / (height - 1);
      const front = smooth((time * 1.9 + .04 - rise) * 6);
      if (!front) break;
      // A pinched source on the seam, then an expanding column. Sample the
      // same field higher up over time so curls travel with the rising smoke.
      const spread = .017 + .09 * rise + .89 * smooth(rise / .79);
      const radius = width * .5 * spread;
      const y = time * .95 - rise * 7;
      const start = Math.floor(width * .5 - radius);
      for (let col = start; col < width - start; col++) {
        const x = side * (col + .5 - width * .5) / radius;
        const q = noise(1.85 * x + time * .17, y);
        const r = noise(2.6 * x - 4, y * 1.18 + q * .88);
        const u = x + q * .41 + r * .29;
        const v = y + q * .63 + noise(x, y * .69) * .58;
        const turbulence = noise(3 * u, 2 * v) + .44 * noise(6.4 * u + .5 * r, 4.2 * v)
          + .18 * noise(13 * u, 10 * v) + .09 * noise(24 * u, 21 * v);
        const distance = x + .31 * turbulence + .1 * q + .13 * r;
        const wisps = 1 - Math.abs(Math.sin(distance * 8 + q * 2));
        const density = Math.min(1, 1 - smooth(.5 + distance * 2.5) + .28 * wisps ** 3);
        // Blend across the actual seam so no straight line shows through.
        const core = 1 - smooth((Math.abs(x) - .04) * 8);
        const alpha = core + (1 - core) * (x > 0 ? density : 1 - density);
        const light = (1 - density) * (x <= 0 ? 1 : core) / Math.max(.001, alpha);
        const value = side > 0 ? light : 1 - light;
        const i = (row * width + col) * 4;
        pixels[i] = 227 * value;
        pixels[i + 1] = 230 * value;
        pixels[i + 2] = 234 * value;
        pixels[i + 3] = 255 * alpha * front * smooth((1 - Math.abs(x)) * 3);
      }
    }
    ctx.putImageData(image, 0, 0);
  };
}

export function createDuelSmoke(canvas: HTMLCanvasElement, signal: AbortSignal) {
  let shader: ReturnType<typeof makeSmokeShader>;
  let fallback: ReturnType<typeof createPlume> | undefined;
  let frame = 0, start = 0, side = 0;
  let cssWidth = 0, cssHeight = 0, dpr = 0;

  function resize() {
    dpr = window.devicePixelRatio || 1;
    if (!cssWidth || !cssHeight) return;
    // Native resolution through 4K. Bound allocation on very large displays.
    const budget = shader ? 2_000_000 : 96_000;
    const scale = Math.min(dpr, Math.sqrt(budget / (cssWidth * cssHeight)));
    const width = Math.max(1, Math.round(cssWidth * scale));
    const height = Math.max(2, Math.round(cssHeight * scale));
    if (width === canvas.width && height === canvas.height) return;
    canvas.width = width;
    canvas.height = height;
    if (fallback) fallback = createPlume(canvas.getContext("2d")!, noiseTile());
  }

  const observer = new ResizeObserver(([entry]) => {
    cssWidth = entry.contentRect.width;
    cssHeight = entry.contentRect.height;
    resize();
  });

  function tick(now: number) {
    if (dpr !== window.devicePixelRatio) resize();
    const seconds = Math.max(0, now - start) / 1000;
    if (shader) shader.render(seconds, side);
    else fallback?.(seconds, side);
    frame = requestAnimationFrame(tick);
  }

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    observer.disconnect();
    canvas.hidden = true;
  }
  signal.addEventListener("abort", () => {
    stop();
    shader?.dispose();
  }, { once: true });
  canvas.addEventListener("webglcontextlost", e => e.preventDefault(), { signal });
  canvas.addEventListener("webglcontextrestored", () => {
    shader = makeSmokeShader(canvas.getContext("webgl2")!, noiseTile());
  }, { signal });

  return (balance: number) => {
    if (!balance) {
      if (frame) stop();
      return;
    }
    side = Math.sign(balance);
    canvas.style.opacity = String(Math.abs(balance));
    if (frame) return;
    if (!shader && !fallback) {
      const gl = canvas.getContext("webgl2", { depth: false, antialias: false });
      if (gl) shader = makeSmokeShader(gl, noiseTile());
      else {
        const ctx = canvas.getContext("2d");
        if (ctx) fallback = createPlume(ctx, noiseTile());
      }
      if (!shader && !fallback) return;
    }
    canvas.hidden = false;
    observer.observe(canvas);
    cssWidth = canvas.clientWidth;
    cssHeight = canvas.clientHeight;
    resize();
    start = performance.now();
    tick(start);
  };
}
