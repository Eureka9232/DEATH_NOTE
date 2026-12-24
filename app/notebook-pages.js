import * as T from "three";
import { flexibleCover } from "./notebook-cover";

const width = .1818, height = .255;
const columns = 96, rows = 24;
const clamp = n => Math.min(1, Math.max(0, n));

// A restrained highlight at the shoulder of the fold and a narrow, dark
// gutter. Keep the reflection separate from the printed ink: multiplying a
// near-black texel by a light colour alone would leave it almost black.
function lightPaper(material, inscription) {
  if (inscription) material.customProgramCacheKey = () => "ending-ink";
  material.onBeforeCompile = shader => {
    inscription?.shade(shader);
    shader.fragmentShader = shader.fragmentShader.replace("#include <color_fragment>", `
      diffuseColor.rgb = diffuseColor.rgb * vColor.r + vec3(vColor.g);
    `);
  };
}

const profile = Array.from({ length: columns + 1 }, (_, i) => {
  const u = i / columns;
  // Integrate the exact rise between adjacent samples so both edges sit
  // flush on the stack, even when the leaf is almost flat.
  const arch = x => .009 * (1 - Math.exp(-x * 18)) * (1 - x) ** 2;
  const rise = i ? (arch(u) - arch((i - 1) / columns)) * columns / width : 0;
  return {
    u, rise, gutter: 1 - Math.exp(-u * 30),
    shoulder: Math.exp(-(((u - .089) / .068) ** 2)),
    edge: Math.exp(-((1 - u) * 42)),
  };
});

// A few offset, rounded layers show the cut edges of the paper block.
function stack(parent, side, z) {
  const group = new T.Group();
  parent.add(group);
  const colors = [0x191919, 0x454443, 0x161616, 0x363535];
  for (const [i, color] of colors.entries()) {
    const w = width + .0016 - i * .00055;
    const h = height / 2 + .001 - i * .00034;
    const outline = new T.Shape();
    outline.moveTo(0, -h);
    outline.lineTo(w - .003, -h);
    outline.quadraticCurveTo(w, -h, w, -h + .003);
    outline.lineTo(w, h - .003);
    outline.quadraticCurveTo(w, h, w - .003, h);
    outline.lineTo(0, h);
    outline.closePath();
    const layer = new T.Mesh(new T.ShapeGeometry(outline),
      new T.MeshBasicMaterial({ color, side: T.DoubleSide }));
    layer.position.z = z + side * i * .00035;
    group.add(layer);
  }
  return group;
}

// One grid, two print surfaces. The reverse side must read left to right
// after the sheet has been turned over the spine.
function face(map, reverse, inscription) {
  const geometry = new T.PlaneGeometry(width, height, columns, rows);
  const { uv, position } = geometry.attributes;
  if (reverse) {
    for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
  }
  geometry.setAttribute("color", new T.BufferAttribute(new Float32Array(position.count * 3), 3));
  const material = new T.MeshBasicMaterial({
    map, color: map ? 0xffffff : 0x030303, side: reverse ? T.BackSide : T.FrontSide, vertexColors: true,
  });
  lightPaper(material, inscription);
  const mesh = new T.Mesh(geometry, material);
  mesh.frustumCulled = false;
  return mesh;
}

function makeSheet(root, front, back, number, inscription, reverseInk) {
  const recto = face(front, false, inscription);
  const verso = back && face(back, true, reverseInk);
  root.add(recto);
  if (verso) {
    verso.geometry.setAttribute("position", recto.geometry.attributes.position);
    verso.geometry.setAttribute("color", recto.geometry.attributes.color);
    root.add(verso);
  }
  const { position, color } = recto.geometry.attributes;
  // Leave room for the 0.76 mm PVC insert below the last moving sheet.
  const restingZ = .00377 - number * (inscription ? .00009 : .00011) - (!inscription && number === 3 ? .001 : 0);
  const landedZ = .0064 + number * (inscription ? .0001 : .00022);

  let previous;
  return function update(turns, opening, leaves) {
    const t = leaves ? (leaves[number] ?? 0) : clamp(turns - number);
    const moving = t > 0 && t < 1;
    recto.visible = moving || (t === 0 && (leaves ? !number || leaves[number - 1] > 0 : turns > number - 1));
    if (verso) verso.visible = moving || (t === 1 && (leaves ? leaves[number + 1] !== 1 : turns < number + 2));
    if (!recto.visible && !verso?.visible) return;
    const release = Math.min(1, opening * 3);
    const state = (leaves ? t : turns) + release;
    if (previous === state) return;
    previous = state;

    const lift = Math.sin(Math.PI * t);
    const baseZ = restingZ + (landedZ - restingZ) * t;
    const shade = moving || leaves ? 0 : Math.abs(Math.sin(turns * Math.PI));
    const curl = release * Math.cos(Math.PI * t);
    for (let row = 0; row <= rows; row++) {
      const v = row / rows;
      // The stiff card flattens the lower half of the last right page.
      const pressure = !inscription && number === 3 ? clamp((v - .26) / .23) : 0;
      let x = 0, z = baseZ;
      for (let col = 0; col <= columns; col++) {
        const { u, rise, gutter, shoulder, edge } = profile[col];
        const bend = (.54 - 1.16 * u + .22 * (v - .5)) * (leaves ? 1.3 : 1);
        // Integrate the tangent along the leaf. The ink follows the same
        // arc as its paper, keeping a constant distance between letters.
        const angle = Math.PI * t + lift * bend +
          Math.asin(rise * curl * (1 - pressure) * (1 + .06 * (v - .5)));
        if (col) {
          x += Math.cos(angle) * width / columns;
          z += Math.sin(angle) * width / columns;
        }
        const i = row * (columns + 1) + col;
        const corner = col === columns && (row === 0 || row === rows);
        position.setXYZ(i, x * (corner ? .994 : 1), (height - (corner ? .002 : 0)) * (.5 - v), z);
        const shadow = (1 - .72 * shade * (1 - u)) * (1 - .4 * Math.sin(angle));
        const sheen = .002 + .007 * shoulder * (1 - pressure) + .003 * edge +
          .014 * lift * Math.exp(-(((u - t) / .23) ** 2));
        color.setXYZ(i, (.34 + .66 * gutter) * shadow,
          sheen * shadow * gutter * (1.15 - .3 * v) +
            (leaves ? lift * (.008 + .05 * edge + .04 * u ** 3) : 0), 0);
      }
    }
    position.needsUpdate = color.needsUpdate = true;
  };
}

export function bindPages(book, model, maps) {
  const root = book.getObjectByName("DeathNote");
  const cover = book.getObjectByName("FrontCover");
  const leftStack = stack(cover, -1, -.00072);
  const rightStack = stack(root, 1, .0011);
  const lining = face(null, true);
  const { position, color } = lining.geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const { gutter, shoulder, edge } = profile[i % (columns + 1)];
    const corner = i % (columns + 1) === columns && (i <= columns || i === position.count - 1);
    if (corner) position.setXY(i, width / 2 - .001, position.getY(i) * .992);
    color.setXYZ(i, gutter, gutter * (.002 + .006 * shoulder + .003 * edge), 0);
  }
  lining.position.set(width / 2, 0, -.00186);
  leftStack.add(lining);
  const bendCover = flexibleCover(cover, lining);
  const block = book.getObjectByName("PageBlock");
  const original = [1, 2, 3, 4].map(i => book.getObjectByName("Page_0" + i));
  // Bridge the different heights of the two stacks with a dark cloth hinge.
  const hinge = new T.Mesh(new T.PlaneGeometry(.004, height),
    new T.MeshBasicMaterial({ color: 0x030303 }));
  hinge.position.z = .0052;
  root.add(hinge, model);
  model.position.set(.044, -.065, .00294);
  model.rotation.z = Math.PI / 2;
  model.scale.set(1.41, 1.54, 1);

  const [rules, one, two, power, humanity, border] = maps;
  const sheets = [
    makeSheet(root, rules, one, 0),
    makeSheet(root, two, power, 1),
    makeSheet(root, humanity, border, 2),
    makeSheet(root, border, null, 3),
  ];
  let finalSheets;
  return (position, center, ending) => {
    // When the book is picked up, the upper stack bends with the cover.
    // Leave the printed rules and the insert in their original chapter.
    if (ending && !finalSheets) {
      const count = ending.leaves.length;
      finalSheets = Array.from({ length: count + 1 }, (_, i) =>
        makeSheet(root, border, i === count ? null : border, i, ending.side(i), ending.side(i, true)));
    }
    const map = ending ? border : null;
    if (lining.material.map !== map) {
      lining.material.map = map;
      lining.material.color.setHex(map ? 0xffffff : 0x030303);
      lining.material.needsUpdate = true;
    }
    const open = center;
    const angle = Math.PI * open;
    root.position.x = -.0915 * (1 - center);
    root.scale.x = 1 - .083 * center;
    cover.rotation.y = -angle;
    // Keep the pale lining above the curled stack at grazing angles.
    lining.position.z = -.00186 - (ending ? .00048 * Math.sin(angle) : 0);
    bendCover(open);
    // The printed black leaves replace the light paper stack under the lid.
    leftStack.visible = rightStack.visible = open > 0;
    block.visible = !open;
    for (const page of original) page.visible = !open;
    const phase = Math.max(0, position - 2);
    hinge.visible = angle > Math.PI / 2;
    model.visible = phase > 2;
    for (const update of sheets) update(ending ? -1 : phase, open);
    if (finalSheets) for (const update of finalSheets) update(-1, open, ending?.leaves);
  };
}
