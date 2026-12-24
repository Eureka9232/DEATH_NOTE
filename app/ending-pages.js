import * as T from "three";
import { drawRegister, layoutRegister, writingDuration, writingStart } from "./register";

function registerPage(index) {
  const page = document.createElement("canvas");
  const scale = index === 0 ? 2 : 1;
  page.width = 512 * scale;
  page.height = 1440 * scale;
  const ctx = page.getContext("2d");
  ctx.fillStyle = "black";
  ctx.fillRect(0, 0, page.width, page.height);
  ctx.scale(scale, scale);
  drawRegister(ctx, layoutRegister(ctx, index));
  return new T.CanvasTexture(page);
}

const width = 1024, height = 1440;

// Fit the complete inscription once. Previously written letters never reflow.
function layout(ctx, name) {
  const glyphs = [];
  const words = name.trim().split(/\s+/);
  const font = 'Hand, "Segoe Print", cursive';
  ctx.font = "104px " + font;
  const rows = ctx.measureText(name).width < width - 144 ? [name] : words;
  const max = Math.max(...rows.map(row => ctx.measureText(row).width), 1);
  ctx.font = Math.min(104, 104 * (width - 144) / max) + "px " + font;
  const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
  rows.forEach((row, i) => {
    const x = (width - ctx.measureText(row).width) / 2;
    const y = height / 2 + (i - (rows.length - 1) / 2) * 144 + 28;
    for (const { segment, index } of segmenter.segment(row)) {
      if (segment.trim()) glyphs.push({ segment, x: x + ctx.measureText(row.slice(0, index)).width, y });
    }
  });
  return glyphs;
}

export function endingPages(name) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  const glyphs = layout(ctx, name);

  // Bake the inscription once. Green stores ink coverage, red stores the
  // letter's place in the sequence multiplied by that same coverage.
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, width, height);
  glyphs.forEach(({ segment, x, y }, i) => {
    ctx.fillStyle = `rgb(${Math.round(255 * i / glyphs.length)},255,0)`;
    ctx.fillText(segment, x, y);
  });
  const ink = new T.CanvasTexture(canvas);
  const progress = { value: 0 };
  const strength = { value: 0 }, time = { value: 0 };
  const pages = new Map();
  // Reuse the register textures once a leaf is buried in the stack.
  const sheetFaces = 6;
  function record(index) {
    if (!pages.has(index)) pages.set(index, registerPage(index));
    return pages.get(index);
  }
  let nextFace = 1;
  function side(sheet, reverse = false) {
    const index = (sheet === 0 ? 0 : 1 + (sheet - 1) % sheetFaces) * 2 + Number(reverse);
    return { shade(shader) {
      shader.uniforms.record = { value: record(index) };
      shader.uniforms.recordTime = time;
      shader.uniforms.strength = strength;
      shader.uniforms.firstSheet = { value: index === 0 ? 1 : 0 };
      shader.uniforms.inscription = { value: ink };
      shader.uniforms.written = progress;
      shader.fragmentShader = `
        uniform sampler2D record;
        uniform float recordTime, strength, firstSheet;
        uniform sampler2D inscription;
        uniform float written;
      ` + shader.fragmentShader.replace("#include <map_fragment>", `
        #include <map_fragment>
        vec2 uv = vMapUv * vec2(1., .5);
        vec2 letters = texture2D(record, uv + vec2(0., .5)).rg;
        vec2 strike = texture2D(record, uv).rg;
        vec2 opacityMask = vec2(letters.g, strike.g);
        vec2 born = vec2(letters.r, strike.r) / max(vec2(.001), opacityMask);
        vec2 amount = smoothstep(vec2(0.), vec2(.006), recordTime - born) * opacityMask * strength;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.96,.87,.79), amount.x);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.95,.012,.022), amount.y);
        vec2 stroke = texture2D(inscription, vMapUv).rg;
        float start = stroke.r / max(stroke.g, 0.001);
        float opacity = smoothstep(0.0, 2.0, written * ${glyphs.length + 1}.0 - start * ${glyphs.length}.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.97, .945, .90), stroke.g * opacity * firstSheet);
      `);
    }};
  }
  return {
    side, leaves: [],
    // Stagger uploads during the first inscription so that the accelerating
    // fan never has to rasterize two new handwriting textures on one turn.
    prepare(renderer, ms) {
      if (nextFace >= (sheetFaces + 1) * 2 || ms > 6500 || ms < 2600 + nextFace * 235) return;
      renderer.initTexture(record(nextFace++));
    },
    write(amount, ascent) {
      this.leaves = ascent.leaves;
      progress.value = amount;
      time.value = (ascent.ms - writingStart) / writingDuration;
      strength.value = ascent.ink;
    },
    dispose() {
      ink.dispose();
      for (const page of pages.values()) page.dispose();
    },
  };
}
