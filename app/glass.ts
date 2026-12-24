import { smooth } from "./apple-physics";

type Point = [number, number];
// Cracks spread during the recoil. Panes separate the instant it settles.
const crackMs = 134;
export const recoilMs = 380;
const travelMs = 1625;
export const glassMs = recoilMs + travelMs;
export const splitAt = recoilMs / glassMs;

// One impact, then a short, damped recoil. Sample the story clock so
// scrolling back or restoring mid-transition reproduces the same motion.
function recoil(ctx: CanvasRenderingContext2D, ms: number) {
  if (ms >= recoilMs) return;
  const { width: w, height: h } = ctx.canvas;
  const kick = smooth(ms / 28) * Math.exp(-ms / 139) * smooth((recoilMs - ms) / 120);
  const phase = ms * Math.PI * 2 / 131;
  const dx = -Math.sin(phase) * .012;
  const dy = Math.sin(phase * 1.36 + .25) * .011;
  const zoom = 1 + .03 * kick;
  ctx.translate(w * (.5 + dx * kick), h * (.5 + dy * kick));
  ctx.scale(zoom, zoom);
  ctx.translate(-w / 2, -h / 2);
}

// Each seam is shared by two panes. Map the drawing above and below
// the live button independently, so the outer ends stay off screen.
function fracture(w: number, h: number, center: Point) {
  const impact: Point = [500, 900], fork: Point = [669, 675];
  const left: Point[] = [impact,[476,885],[440,877],[313,804],[284,768],
    [222,703],[187,675],[113,633],[64,615],[-20,579]];
  const down: Point[] = [impact,[519,922],[527,938],[543,970],[566,1020]];
  const right: Point[] = [impact,[537,891],[607,878],[714,855],[781,844],
    [825,821],[879,792],[932,755],[971,745],[1020,723]];
  const diagonal: Point[] = [impact,[545,830],[602,765],[649,702],fork];
  const upperRight: Point[] = [fork,[707,594],[798,474],[848,426],[932,358],[1020,322]];
  const upper: Point[] = [fork,[689,562],[731,410],[789,252],[849,112],[913,-20]];
  const upperLeft: Point[] = [impact,[478,716],[471,538],[432,360],[385,237],[336,102],[299,-20]];
  const [cx, cy] = center;
  const point = ([x,y]: Point): Point => [
    cx + (x - 500) * (x < 500 ? cx : w - cx) / 500,
    cy + (y - 900) * (y < 900 ? cy / 900 : (h - cy) / 100),
  ];
  const pane = (a: Point[], b: Point[], corners: Point[], dx: number, dy: number,
    roll: number, tilt: number, shiftX: number, shiftY: number, zoom: number) => {
    const path = new Path2D();
    const vertices = [...a, ...corners, ...b.slice().reverse()].map(point);
    for (const p of vertices) path.lineTo(...p);
    path.closePath();
    return { path, vertices, dx: dx * w, dy: dy * h, roll, tilt, shiftX: shiftX * w, shiftY: shiftY * h, zoom };
  };
  const shards = [
    pane(left, down, [[-20,1020]], -.56,.32, .34, .89, -.016, .008, 1.057),
    pane(down, right, [[1020,1020]], .55,.35, -.46, -.95, .016,-.009, 1.07),
    pane(right, diagonal.concat(upperRight), [], .8,-.23, -.34, 1.23, -.024, .009, 1.074),
    pane(upperRight, upper, [[1020,-20]], .64,-.92, .45, -1.5, .025,-.016, 1.08),
    pane(diagonal.concat(upper), upperLeft, [], .06,-1.26, .17, 1.1, .013,-.005, 1.045),
    pane(upperLeft, left, [[-20,-20]], -.78,-.51, -.39, -.71, -.022,-.013, 1.065),
  ];
  const seams = [left, down, right, diagonal, upperRight, upper, upperLeft].map(row => row.map(point));
  return { shards, seams, center };
}

// Copy the visible artwork once per break, including the live title and
// action. No DOM clones, screen capture permissions or image downloads.
function snapshot(scene: HTMLElement, w: number, h: number, paper: HTMLImageElement) {
  const texture = document.createElement("canvas");
  texture.width = w;
  texture.height = h;
  const ctx = texture.getContext("2d", { willReadFrequently: true })!;
  const box = scene.getBoundingClientRect();
  ctx.scale(w / box.width, h / box.height);
  const light = scene.hasAttribute("data-life");
  const bg = ctx.createRadialGradient(box.width / 2, box.height * .53, 0,
    box.width / 2, box.height * .53, Math.hypot(box.width, box.height) * .52);
  bg.addColorStop(0, "#1c1d23");
  bg.addColorStop(.56, "#0e0e11");
  bg.addColorStop(1, "#080808");
  ctx.fillStyle = light ? "#f0f0ee" : bg;
  ctx.fillRect(0, 0, box.width, box.height);
  if (light && paper.naturalWidth) {
    ctx.drawImage(paper, 0, 0, box.width, box.height);
    ctx.fillStyle = "#ffffffac";
    ctx.fillRect(0, 0, box.width, box.height);
  }
  const art = scene.querySelector<HTMLCanvasElement>(".roses canvas")!;
  const rect = art.getBoundingClientRect();
  ctx.drawImage(art, rect.x - box.x, rect.y - box.y, rect.width, rect.height);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const button = scene.querySelector("button")!;
  const action = button.getBoundingClientRect();
  const center: Point = [
    (action.x - box.x + action.width / 2) * w / box.width,
    (action.y - box.y + action.height / 2) * h / box.height,
  ];
  for (const el of [scene.querySelector("h3")!, button]) {
    const style = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    ctx.font = style.fontSize + " " + style.fontFamily;
    ctx.fillStyle = style.color;
    const y = r.y - box.y + r.height / 2;
    // Keep the action under the impact as the lens expands the lower edge.
    const baseline = el === button ? box.height / 2 + (y - box.height / 2) / 1.14 : y;
    ctx.fillText(el.textContent!.toLowerCase(), r.x - box.x + r.width / 2, baseline);
  }
  ctx.resetTransform();
  return { image: lens(texture), center };
}

// A pair of scanline passes bows straight lines away from the optical
// centre. Bake the lens once and reuse it as the source for all six panes.
function lens(source: HTMLCanvasElement) {
  const { width: w, height: h } = source;
  const temp = document.createElement("canvas");
  temp.width = w;
  temp.height = h;
  const row = temp.getContext("2d", { willReadFrequently: true })!;
  const col = source.getContext("2d")!;
  for (let y = 0; y < h; y++) {
    const extra = w * .075 * (1 - (2 * y / h - 1) ** 2);
    row.drawImage(source, 0, y, w, 1, -extra / 2, y, w + extra, 1);
  }
  for (let x = 0; x < w; x++) {
    const extra = h * .082 * (1 - (2 * x / w - 1) ** 2);
    col.drawImage(temp, x, 0, 1, h, x, -extra / 2, 1, h + extra);
  }
  return source;
}

function glow(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, alpha: number) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, `rgba(255,218,218,${alpha})`);
  gradient.addColorStop(.2, `rgba(255,151,144,${alpha * .49})`);
  gradient.addColorStop(1, "rgba(255,107,126,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

// Paint tapered, interrupted reflections along the broken edges. The dark
// core and bright slivers have different widths even within one seam.
function bevels(ctx: CanvasRenderingContext2D, shape: ReturnType<typeof fracture>, unit: number) {
  ctx.lineJoin = "bevel";
  for (const [i, seam] of shape.seams.entries()) {
    ctx.beginPath();
    for (const [x, y] of seam) ctx.lineTo(x, y);
    ctx.lineWidth = unit * (i === 5 ? 3.2 : 6.5);
    ctx.strokeStyle = "#130d18";
    ctx.stroke();
    ctx.lineWidth *= .56;
    ctx.strokeStyle = "#593641";
    ctx.stroke();
    for (let j = 1; j < seam.length; j++) {
      const [x, y] = seam[j - 1], [ex, ey] = seam[j];
      const length = Math.hypot(ex - x, ey - y);
      const gleam = (i * 7 + j * 11) % 5;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(ey - y, ex - x));
      const thickness = unit * (i === 5 ? 1.1 : gleam === 0 || j === 1 ? 4.4 : 2.25);
      ctx.fillStyle = j === 1 || gleam === 0 ? "#ffc1c8" : gleam < 3 ? "#c88c99" : "#86555e";
      ctx.beginPath();
      ctx.moveTo(0, -thickness * .82);
      ctx.lineTo(length * .26, -thickness);
      ctx.lineTo(length * (gleam === 3 ? .44 : .96), -thickness * .52);
      ctx.lineTo(length * .32, thickness * .55);
      ctx.lineTo(length * .21, thickness);
      ctx.fill();
      if (gleam === 0) glow(ctx, length * .2, 0, 34 * unit, .36);
      ctx.restore();
    }
  }
}

// Orthographic projection of a solid pane. Rotate about X and Y before
// the in-plane roll. The projected Z axis connects the two cut contours.
function projectPane(ctx: CanvasRenderingContext2D, vertices: Point[], center: Point,
  yaw: number, pitch: number, thickness: number, unit: number) {
  const sy = Math.sin(yaw), cy = Math.cos(yaw);
  const sx = Math.sin(pitch), cx = Math.cos(pitch);
  const dx = -thickness * sy * cx, dy = thickness * sx;
  const depth = Math.hypot(dx, dy);
  if (depth > .1) {
    const points = vertices.map(([x, y]): Point => [
      cy * (x - center[0]) + sy * sx * (y - center[1]), cx * (y - center[1]),
    ]);
    // Draw the walls first. The front face covers inward-facing facets.
    for (let j = 0; j < points.length; j++) {
      const [x, y] = points[j], [u, v] = points[(j + 1) % points.length];
      const length = Math.hypot(u - x, v - y);
      if (!length) continue;
      const nx = (v - y) / length, ny = (x - u) / length;
      const width = dx * nx + dy * ny;
      if (Math.abs(width) < .15) continue;
      const shine = Math.abs(nx * Math.cos(yaw * 3) + ny * Math.sin(yaw * 3)) ** 6;
      const edge = ctx.createLinearGradient(x, y, x + nx * width, y + ny * width);
      edge.addColorStop(0, "#ffebe5");
      edge.addColorStop(.12, "#ac8093");
      edge.addColorStop(.32, "#2c2436");
      edge.addColorStop(.68, shine > .38 ? "#d7eeff" : "#697686");
      edge.addColorStop(.84, "#202235");
      edge.addColorStop(1, "#d5ecff");
      ctx.fillStyle = edge;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(u, v);
      ctx.lineTo(u + dx, v + dy);
      ctx.lineTo(x + dx, y + dy);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = `rgba(230,246,255,${.25 + shine * .65})`;
      ctx.lineWidth = .8 * unit;
      ctx.stroke();
    }
  }
  ctx.transform(cy, 0, sy * sx, cx, 0, 0);
  ctx.translate(-center[0], -center[1]);
}

// The same progress drives forward playback, reverse scroll and restoration.
export function createGlass(scene: HTMLElement, canvas: HTMLCanvasElement) {
  const art = scene.querySelector<HTMLCanvasElement>(".roses canvas")!;
  const paper = new Image();
  paper.src = "/gothic-paper.webp";
  let cached: { shape: ReturnType<typeof fracture>; texture: CanvasPattern; artWidth: number } | undefined;
  function prepare() {
    const density = Math.min(devicePixelRatio, 1.6, 1920 / Math.max(innerWidth, innerHeight));
    const w = Math.round(scene.clientWidth * density), h = Math.round(scene.clientHeight * density);
    if (!w || !h || !art.width) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    if (!cached || w !== canvas.width || h !== canvas.height || art.width !== cached.artWidth) {
      canvas.width = w;
      canvas.height = h;
      const { image, center } = snapshot(scene, w, h, paper);
      const texture = ctx.createPattern(image, "no-repeat");
      if (!texture) return;
      cached = { texture, shape: fracture(w, h, center), artWidth: art.width };
    }
    return ctx;
  }
  let idle: number | undefined;
  return function draw(progress: number, ready = false) {
    const active = progress > 0 && progress < 1;
    canvas.hidden = !active;
    if (ready && !active && idle === undefined && !cached) {
      idle = window.setTimeout(() => {
        idle = undefined;
        // Warm up the canvas paths and texture upload while The End is still.
        if (scene.isConnected && !cached) {
          draw(splitAt);
          canvas.hidden = true;
        }
      }, 50);
    }
    if (!active) {
      if (!ready) {
        window.clearTimeout(idle);
        idle = undefined;
        if (cached) {
          cached = undefined;
          canvas.width = canvas.height = 0;
        }
      }
      return;
    }
    const ctx = prepare();
    if (!ctx || !cached) return;
    const { width: w, height: h } = canvas;
    const { texture, shape } = cached;
    const [cx, cy] = shape.center;
    const unit = Math.min(w, h) / 760;
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    const ms = progress * glassMs;
    const shock = smooth(ms / crackMs);
    recoil(ctx, ms);
    const burst = Math.max(0, (progress - splitAt) / (1 - splitAt));
    ctx.lineJoin = "bevel";
    for (const [i, s] of shape.shards.entries()) {
      const t = Math.min(1, Math.max(0, (burst - i % 3 * .027) / (.8 + i * .028)));
      if (t >= 1) continue;
      const travel = 1 - (1 - t) ** 1.6;
      ctx.save();
      ctx.globalAlpha = 1 - smooth((t - .74) / .26);
      ctx.translate(cx + s.dx * travel, cy + s.dy * travel + h * .14 * t * t);
      ctx.rotate(s.roll * travel);
      const spin = 1 - (1 - travel) ** 2;
      projectPane(ctx, s.vertices, shape.center, s.tilt * spin,
        (i % 2 ? -.58 : .72) * spin, 23 * unit, unit);
      // Each face refracts in a different direction, independent of its motion.
      const refraction = new DOMMatrix().translateSelf(w / 2 + s.shiftX, h / 2 + s.shiftY)
        .rotateSelf(s.roll * 1.7).scaleSelf(s.zoom).translateSelf(-w / 2, -h / 2);
      texture.setTransform(refraction);
      ctx.fillStyle = texture;
      ctx.fill(s.path);
      const glint = Math.cos(i * 9 + travel * 5) ** 10;
      ctx.fillStyle = `rgba(173,196,247,${.015 + .03 * (i % 3) + glint * .19 * smooth(t / .22)})`;
      ctx.fill(s.path);
      if (t > 0) {
        const sweep = (1.55 * travel - .28 + .11 * (i % 3)) * w;
        const reflection = ctx.createLinearGradient(sweep, 0, sweep + .24 * w, -.12 * h);
        reflection.addColorStop(0, "#d6edff00");
        reflection.addColorStop(.4, "#d6edff16");
        reflection.addColorStop(.46, "#f4fbff40");
        reflection.addColorStop(.51, "#d6edff14");
        reflection.addColorStop(1, "#d6edff00");
        ctx.fillStyle = reflection;
        ctx.fill(s.path);
        ctx.strokeStyle = `rgba(255,189,193,${.48 + glint * .5})`;
        ctx.lineWidth = unit * 1.75;
        ctx.stroke(s.path);
      }
      ctx.restore();
    }
    if (shock < 1) {
      ctx.save();
      ctx.beginPath();
      const reach = Math.hypot(Math.max(cx, w - cx), Math.max(cy, h - cy));
      ctx.arc(cx, cy, reach * shock, 0, 2 * Math.PI);
      ctx.clip();
    }
    if (!burst) bevels(ctx, shape, unit);
    if (shock < 1) ctx.restore();
    const flash = smooth(ms / 32) * (1 - smooth((ms - 32) / 68));
    if (flash > 0) {
      ctx.fillStyle = `rgba(255,242,238,${flash * .27})`;
      ctx.fillRect(0, 0, w, h);
    }
    const light = 1 - smooth(burst / .28);
    if (light > 0) {
      glow(ctx, cx, cy, 224 * unit, .32 * light);
      glow(ctx, cx, cy, 56 * unit, .83 * light);
      glow(ctx, cx, cy, 15 * unit, light);
      glow(ctx, cx, cy, 340 * unit, .47 * (1 - smooth(progress / .27)));
    }
    ctx.restore();
    if (burst > 0 && burst < .85) {
      for (let i = 0; i < 36; i++) {
        const angle = i * 2.4, t = Math.max(0, Math.min(1, (burst - i % 5 * .015) / .78));
        const size = unit * (4 + i % 9 * 2);
        const travel = t * (.68 + (i % 7) * .1);
        ctx.save();
        ctx.translate(cx + w * Math.cos(angle) * travel, cy + h * (Math.sin(angle) * travel - .38 * t + .41 * t * t));
        ctx.rotate(angle + t * (i % 8 - 3));
        ctx.globalAlpha = Math.sin(t * Math.PI) * (.35 + .65 * Math.cos(i + t * 9) ** 4);
        const spin = i + t * 9;
        const width = size * .24 * Math.cos(spin);
        const depth = size * .13 * Math.sin(spin);
        ctx.fillStyle = "#8496ae";
        ctx.beginPath();
        ctx.moveTo(0, -size);
        ctx.lineTo(depth, -size);
        ctx.lineTo(width + depth, size * .37);
        ctx.lineTo(depth - width * .7, size * .7);
        ctx.lineTo(-width * .7, size * .7);
        ctx.fill();
        ctx.fillStyle = i % 4 ? "#ffbdba" : "#e0eaff";
        ctx.beginPath();
        ctx.moveTo(0, -size);
        ctx.lineTo(width, size * .37);
        ctx.lineTo(-width * .7, size * .7);
        ctx.fill();
        ctx.restore();
      }
    }
  };
}
