import { smooth } from "./apple-physics";

// Coordinates of the paper study. Only the thin curled rim is rasterized.
// The type, artwork and WebGL cards stay live at the viewport's resolution.
const width = 1440, height = 810;
const clamp = (x: number) => Math.max(0, Math.min(1, x));

function paperProfile() {
  let seed = 317;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  function noise(period: number, strength: number) {
    const knots = Array.from({ length: Math.ceil(height / period) + 2 }, () => strength * (random() * 2 - 1));
    return (y: number) => {
      const i = Math.floor(y / period);
      return knots[i] + (knots[i + 1] - knots[i]) * (y / period - i);
    };
  }
  const bands = [[86, 14], [42, 8], [18, 6], [9, 4], [4, 2.8], [2, 1.9], [1, 1]]
    .map(([period, amplitude]) => noise(period, amplitude));
  const pulp = noise(10, 3.8);
  return Array.from({ length: height }, (_, y) => ({
    ridge: bands.reduce((sum, sample) => sum + sample(y), 0),
    fiber: (random() - .5) * 3.2 - (random() > .94 ? random() * 6 : 0),
    thickness: 6.7 + pulp(y) + 3 * (random() - .5),
    split: (random() - .5) * 4 + 2.7 * Math.sin(y * .086),
    grain: .84 + .16 * random(),
  }));
}

// A reusable cross-section, from the shadow on the page below to the raised fold.
function foldStrip(side: number) {
  const strip = document.createElement("canvas");
  strip.width = 208;
  strip.height = 1;
  const ctx = strip.getContext("2d")!;
  const gradient = ctx.createLinearGradient(0, 0, strip.width, 0);
  gradient.addColorStop(0, "transparent");
  gradient.addColorStop(64/208, "rgba(22,12,6,.57)");
  gradient.addColorStop(65/208, side < 0 ? "rgba(38,38,38,.82)" : "rgba(255,250,235,.96)");
  gradient.addColorStop(108/208, side < 0 ? "rgba(20,20,20,.4)" : "rgba(255,250,235,.22)");
  gradient.addColorStop(129/208, "rgba(28,12,10,.16)");
  gradient.addColorStop(1, "transparent");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, strip.width, 1);
  return strip;
}

export function createPaperTear(duel: HTMLElement) {
  const rim = duel.querySelector<HTMLCanvasElement>(".paper-rim")!;
  const sheets = [-1, 1].map(side => ({
    side,
    background: duel.querySelector<HTMLElement>(side < 0 ? ".power-bg" : ".law-bg")!,
  }));
  let materials: { profile: ReturnType<typeof paperProfile>; strips: HTMLCanvasElement[] } | undefined;

  return function draw(t: number) {
    // Start at the seam immediately and reach the bottom at the original release time.
    const f = clamp(t / .63);
    const tip = f * (1.17 - .17 * f) + .008 * Math.sin(41 * f) * Math.sin(Math.PI * f);
    const free = clamp((t - .603) / .397);
    const fling = smooth(free);
    const angle = .042 * tip * tip + .145 * fling;
    // The card pivot is at 38% of the height. Both renderers use the
    // same screen-space displacement and opposite rotations about that pivot.
    const slide = 825 * fling;
    const travel = (84 * tip * tip + slide) / width;
    const drop = sheets.map(({ side }) => fling * (66 + side * 57) / height);
    const pose = { travel, angle, drop };
    if (!tip || t >= 1) {
      if (!rim.hidden) {
        rim.hidden = true;
        for (const { background } of sheets) background.style.clipPath = "";
        for (const key of ["--pull", "--sheet-x", "--turn", "--left-y", "--right-y"]) duel.style.removeProperty(key);
      }
      return pose;
    }

    if (!materials) {
      materials = { profile: paperProfile(), strips: sheets.map(({ side }) => foldStrip(side)) };
      rim.width = width;
      rim.height = height;
    }
    const { profile, strips } = materials;
    rim.hidden = false;
    duel.style.setProperty("--pull", travel * 100 + "vw");
    duel.style.setProperty("--sheet-x", slide / width * 100 + "vw");
    duel.style.setProperty("--left-y", drop[0] * 100 + "dvh");
    duel.style.setProperty("--right-y", drop[1] * 100 + "dvh");
    duel.style.setProperty("--turn", angle + "rad");
    const ctx = rim.getContext("2d")!;
    ctx.clearRect(0, 0, width, height);
    const release = smooth((t - .605) / .05);
    for (const [index, { side, background }] of sheets.entries()) {
      const outer = side < 0 ? 0 : 100;
      const inner = 100 - outer;
      const path = [outer + "% 0"];
      ctx.save();
      ctx.translate(width / 2, 0);
      ctx.scale(side, 1);
      ctx.fillStyle = "#fff2db";
      for (let row = 0; row < height; row++) {
        const y = row / height;
        const gap = Math.max(0, tip - y);
        if (!gap && !release) {
          path.push(inner + "% " + y * 100 + "%", inner + "% 100%");
          break;
        }
        const { ridge, fiber, thickness, split, grain } = profile[row];
        const broken = clamp(smooth(gap / .075) + release);
        const depth = broken * clamp(.28 + gap * 2.7 + fling);
        const flex = depth * (.98 + .095 * Math.sin(y * 13 + side * 1.6) + .1 * Math.cos(y * 29));
        const radius = 65 + 9 * side + 9 * Math.sin(y * 14);
        const curl = radius * (flex - Math.sin(flex));
        const z = radius * (1 - Math.cos(flex)) + depth * 14 + fling * 84;
        const rough = (side * ridge + fiber) * smooth((gap + free) / .047);
        const edge = Math.max(0, (156 * gap ** 1.26 + 840 * fling + curl + rough) * 1350 / (1350 - z));
        // Clip the live sheet and shade its torn edge from the same sample.
        const inset = 100 * (edge - slide) / (width / 2);
        path.push((inner + side * inset).toFixed(3) + "% " + (100 * row / (height - 1)).toFixed(3) + "%");
        if (edge >= width / 2 + 70) continue;
        ctx.globalAlpha = depth * (1 - .25 * fling);
        ctx.drawImage(strips[index], edge - 64, row);
        ctx.globalAlpha = grain * broken;
        ctx.fillRect(edge - 1, row, Math.max(1.3, thickness + side * split) + 1, 1);
      }
      ctx.restore();
      path.push(outer + "% 100%");
      background.style.clipPath = "polygon(" + path.join(",") + ")";
    }
    return pose;
  };
}
