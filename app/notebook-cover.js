import * as T from "three";

// The GLB uses a few long triangles across each flat panel. Cut them into
// narrow strips once, interpolating both UV sets and the embossed logo's
// tangent frame along the original edges.
function splitPanel(geometry) {
  const attributes = Object.entries(geometry.attributes);
  const vertices = Array.from({ length: geometry.attributes.position.count }, (_, i) =>
    attributes.map(([, a]) => Array.from({ length: a.itemSize }, (_, j) => a.getComponent(i, j))));
  const positionIndex = attributes.findIndex(([name]) => name === "position");
  const x = i => vertices[i][positionIndex][0];
  const indices = [];
  const step = .184 / 48;

  function triangulate(poly) {
    for (let i = 2; i < poly.length; i++) indices.push(poly[0], poly[i - 1], poly[i]);
  }

  const source = geometry.index.array;
  for (let i = 0; i < source.length; i += 3) {
    let face = [source[i], source[i + 1], source[i + 2]];
    const first = Math.floor(Math.min(...face.map(x)) / step) + 1;
    const limit = Math.max(...face.map(x));
    for (let cut = first * step; cut < limit; cut += step) {
      const left = [], right = [];
      for (let j = 0; j < face.length; j++) {
        const a = face[j], b = face[(j + 1) % face.length];
        const da = x(a) - cut, db = x(b) - cut;
        if (da <= 0) left.push(a);
        if (da >= 0) right.push(a);
        if (da * db >= 0) continue;
        const t = da / (da - db);
        const id = vertices.length;
        vertices.push(vertices[a].map((attr, k) =>
          attr.map((v, l) => v + (vertices[b][k][l] - v) * t)));
        left.push(id);
        right.push(id);
      }
      triangulate(left);
      face = right;
    }
    triangulate(face);
  }

  const panel = new T.BufferGeometry();
  attributes.forEach(([name, a], i) => {
    panel.setAttribute(name, new T.Float32BufferAttribute(vertices.flatMap(v => v[i]), a.itemSize));
  });
  panel.setIndex(indices);
  geometry.dispose();
  return panel;
}

export function flexibleCover(cover, lining) {
  const panels = [];
  cover.traverse(mesh => {
    if (!mesh.isMesh) return;
    // The endpaper already uses the finer grid of the inner leaves.
    if (mesh !== lining) mesh.geometry = splitPanel(mesh.geometry);
    const { position, normal, tangent } = mesh.geometry.attributes;
    const vectors = [normal, tangent].filter(Boolean).map(a => ({ a, rest: a.array.slice() }));
    const rest = position.array.slice();
    const offset = mesh.position;
    mesh.frustumCulled = false;

    panels.push(flex => {
      for (let i = 0; i < position.count; i++) {
        const x = rest[i * 3] + offset.x;
        const y = rest[i * 3 + 1];
        const z = rest[i * 3 + 2] + offset.z;
        // Integrate a linearly varying tangent over the width. The board
        // bends about 60% as much as a leaf, with less corner twist.
        const start = flex * (.30 - .10 * y / .26);
        const halfArc = flex * .36 * x / .184;
        const chord = halfArc ? x * Math.sin(halfArc) / halfArc : x;
        const mid = start - halfArc;
        const angle = mid - halfArc;
        const c = Math.cos(angle), s = Math.sin(angle);
        position.setXYZ(i, chord * Math.cos(mid) - z * s - offset.x, y,
          chord * Math.sin(mid) + z * c - offset.z);
        for (const vector of vectors) {
          const j = i * vector.a.itemSize;
          const nx = vector.rest[j], nz = vector.rest[j + 2];
          vector.a.setX(i, c * nx - s * nz);
          vector.a.setZ(i, s * nx + c * nz);
        }
      }
      position.needsUpdate = true;
      for (const vector of vectors) vector.a.needsUpdate = true;
    });
  });

  // The dark lining uses baked ink lighting, so add the moving reflection
  // to its sheen channel. Always start from the unbent material.
  const light = lining.geometry.attributes.color;
  const base = light.array.slice();
  const uv = lining.geometry.attributes.uv;
  let last = 0;
  return open => {
    const flex = open > 0 && open < 1 ? Math.sin(Math.PI * open) : 0;
    if (flex === last) return;
    for (const deform of panels) deform(flex);
    const peak = .16 + .72 * open;
    for (let i = 0; i < light.count; i++) {
      const u = 1 - uv.getX(i);
      const distance = (u - peak + .06 * (uv.getY(i) - .5)) / .27;
      light.setY(i, base[i * 3 + 1] + .016 * flex * Math.exp(-distance * distance));
    }
    light.needsUpdate = true;
    last = flex;
  };
}
