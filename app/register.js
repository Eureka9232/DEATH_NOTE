import { alias } from "./coronet";

export const writingStart = 2540;
export const writingDuration = 3850;

// A wider range of surname lengths breaks up repeated word boundaries.
const surnames = ["Ishikawa", "Li", "Bennett", "Kurosawa", "Yu", "Moretti", "Nakamura",
  "Ford", "Moriyama", "Laurent", "Wu", "Takahashi", "Hayashi", "Voss", "Miyamoto"];

function pageName(id) {
  const name = alias(id);
  if (id % 7 !== 1 && id % 7 !== 3 && id % 7 !== 5) return name;
  return name.split(" ")[0] + " " + surnames[id % surnames.length];
}

// Measure once in page coordinates. The same seed restores the same handwriting
// when the sheets turn back or the visitor reloads the scene.
export function layoutRegister(ctx, index) {
  let seed = 7841 + index * 997;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const entries = [];
  const rows = 12 + index, leading = 455 / rows;
  for (let row = 0; row < rows; row++) {
    const baseline = 165 + (row + .78) * leading;
    const slope = (random() - .5) * .225 * leading;
    let x = 47 + random() * 22;
    while (x < 462) {
      const i = entries.length;
      const text = pageName(index * 113 + i);
      const size = leading * (.703 + random() * .143);
      ctx.font = size + "px Hand, serif";
      const width = ctx.measureText(text).width;
      if (x + width > 462) break;
      const y = baseline + slope * (x / 512 - .5) + (random() - .5) * leading * .106;
      const angle = slope / 512 + (random() - .5) * .043;
      entries.push({ text, size, x, y, angle, width, slant: (random() - .5) * size * .16 });
      x += width + size * (.50 + random() * .5);
    }
  }

  // Derive the accelerating cadence from the number of names that actually fit.
  const onset = i => 1890 + 1730 * (1 - ((entries.length - i) / (entries.length - 3)) ** 1.5);
  return entries.map((entry, i) => {
    const start = index ? -1 : i < 3 ? [0, 890, 1470][i] : onset(i);
    const duration = index ? 0 : i < 3 ? [830, 540, 385][i] : Math.max(52, onset(i + 1) - start);
    return { ...entry, start, duration };
  });
}

// The upper half holds the letters, the lower half holds the strike. Each
// layer stores its own reveal time in red and coverage in green. The flat
// fallback paints the same paths directly at the requested time instead.
export function drawRegister(ctx, entries, elapsed) {
  const atlas = elapsed === undefined;
  for (const { text, size, x, y, angle, width, slant, start, duration } of entries) {
    if (!atlas && elapsed < start) break;
    ctx.font = size + "px Hand, serif";
    for (const strike of [false, true]) {
      const begin = start + (strike ? .74 : 0) * duration;
      const end = start + (strike ? 1 : .55) * duration;
      if (!atlas && elapsed < begin) break;
      const left = strike ? -4 : -2, right = width - left;
      ctx.save();
      ctx.translate(x, y + (atlas && strike ? 720 : 0));
      ctx.rotate(angle);
      if (atlas) {
        const gradient = ctx.createLinearGradient(left, 0, right, 0);
        const color = ms => `rgb(${Math.max(0, Math.round(255 * ms / writingDuration))},255,0)`;
        gradient.addColorStop(0, color(begin));
        gradient.addColorStop(1, color(end));
        ctx.fillStyle = ctx.strokeStyle = gradient;
      } else {
        ctx.fillStyle = "#faf2e7";
        ctx.strokeStyle = "#ef2433";
        if (elapsed < end) {
          ctx.beginPath();
          ctx.rect(left, -size, (right - left) * (elapsed - begin) / (end - begin), size * 1.5);
          ctx.clip();
        }
      }
      if (strike) {
        const mid = -size * .28;
        ctx.lineWidth = size * .078;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(left, mid + slant);
        ctx.quadraticCurveTo(width * .48, mid + slant - 1, right, mid - slant - 1);
        ctx.stroke();
      } else {
        ctx.fillText(text, 0, 0);
      }
      ctx.restore();
    }
  }
}
