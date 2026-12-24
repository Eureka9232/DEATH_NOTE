import * as T from "three";

// The reference's procedural noise and spiral displacement are baked once
// into textures. The advancing ink samples them in screen space.
const fragmentShader = `
  varying vec2 uvTop;
  uniform sampler2D paper, ink, swirls;
  uniform float cameraY, blur, age, aspect, fruitHeight;
  uniform float rim, proximity;

  // Thin paper fibres stretch into streaks during the fastest part of the fall.
  float streaks(vec2 uv) {
    vec2 grid = uv * vec2(35., 20.);
    vec2 cell = floor(grid);
    vec3 hash = fract(cell.xyx * vec3(.1031, .1030, .0973));
    hash += dot(hash, hash.yzx + 33.33);
    vec3 seed = fract((hash.xxy + hash.yzz) * hash.zyx);
    vec2 delta = abs(fract(grid) - (.1 + .8 * seed.xy));
    float line = 1. - smoothstep(.003, .026, delta.x);
    return line * (1. - smoothstep(.03, .4, delta.y)) * max(0., seed.z - .78);
  }

  float paperTone() {
    vec2 uv = vec2(uvTop.x, (uvTop.y + cameraY) * .25);
    float gray = texture2D(paper, uv).r;
    if (blur > .001) {
      // A vertical exposure up to 12% of the viewport, driven by the core.
      for (int i = 1; i <= 8; i++) {
        float dy = float(i) * blur * .03 / 17.;
        gray += texture2D(paper, uv + vec2(0., dy)).r;
        gray += texture2D(paper, uv - vec2(0., dy)).r;
      }
      gray /= 17.;
      gray -= .6 * blur * streaks(vec2(uvTop.x, uvTop.y + 1.26 * cameraY));
    }
    gray += blur * (.65 * (gray - .733) - .075);
    return mix(1., clamp(gray, 0., 1.), .35 + .26 * blur);
  }

  float field(vec2 point) {
    return (texture2D(ink, (point + .5) / 1536.).r * 255. - 128.) / 84.;
  }

  float coverage() {
    float curl = smoothstep(0., .10, age);
    // Crop the sides in portrait so the vortices retain their proportions.
    vec2 xy = (uvTop - vec2(.5, rim)) * vec2(min(960., 540. * aspect), 540.);
    vec2 flowUV = (xy + vec2(480., 395.)) / vec2(960., 540.);
    vec2 flow = (texture2D(swirls, flowUV).rg * 255. - 128.) / 1.3;
    // Start at the edge of the solid part of the moving shadow. Its outer
    // contour is at d = 1.16, so no separate opacity ramp is needed.
    vec2 radius = vec2(.462, .12) * (.68 / 1.16) * fruitHeight * vec2(min(540., 960. / aspect), 540.)
                + vec2(710., 595.) * (1. - pow(vec2(1. - age), vec2(1.37, 1.32)));
    float d = length(xy / radius);
    if (d > 2.65) return 0.;
    vec2 point = 760. + (xy + flow * curl) * (1.19 - .53 * age);
    float n = field(point);
    float m = field(vec2(1320., 170.) + point.yx * vec2(-.83, .86));
    float q = d + curl * (.29 - .16 * age) * (n + .28 * m) * smoothstep(.24, .72, d);
    float cloud = smoothstep(.96, 1.44, q + .13 * m * curl);
    float body = smoothstep(.95, 1.16, q);
    float core = smoothstep(.84, 1.01, q - .09 * curl * m);
    float veil = smoothstep(1.05, 1.63, d + .16 * m);
    float light = mix(1., veil, .23 * curl) * mix(1., cloud, .66 * curl)
                * mix(1., body, .91) * core;
    return 1. - light;
  }

  void main() {
    float tone = paperTone();
    if (age > 0.) tone *= 1. - coverage();
    // Composite the core here instead of repainting a viewport-sized CSS
    // gradient as the landing point moves. It stays solid under the swirls.
    if (proximity > 0.) {
      vec2 radius = fruitHeight * mix(vec2(.54,.158), vec2(.462,.12), proximity);
      float d = length((uvTop - vec2(.5, rim)) * vec2(aspect, 1.) / radius);
      tone *= mix(1., smoothstep(.68, 1., d), proximity);
    }
    gl_FragColor = vec4(vec3(tone), 1.);
  }
`;

export async function makeDescent(canvas, idleGap) {
  const loader = new T.TextureLoader();
  const maps = await Promise.all(["paper", "ink", "swirls"].map(name =>
    loader.loadAsync("/descent/" + name + ".webp")
  ));
  await Promise.all(maps.map(map => map.image.decode()));
  await idleGap();
  const renderer = new T.WebGLRenderer({canvas, alpha: false});
  for (const map of maps) {
    await idleGap();
    map.flipY = false;
    map.generateMipmaps = false;
    map.minFilter = T.LinearFilter;
    renderer.initTexture(map);
  }
  const scene = new T.Scene();
  const camera = new T.Camera();
  const uniforms = {
    paper: {value: maps[0]}, ink: {value: maps[1]}, swirls: {value: maps[2]},
    cameraY: {value: 0}, blur: {value: 0}, age: {value: 0}, rim: {value: 0},
    aspect: {value: 1}, fruitHeight: {value: 0}, proximity: {value: 0},
  };
  const geometry = new T.PlaneGeometry(2, 2);
  const material = new T.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: `
      varying vec2 uvTop;
      void main() {
        uvTop = vec2(uv.x, 1. - uv.y);
        gl_Position = vec4(position.xy, 0., 1.);
      }
    `,
    fragmentShader,
  });
  const quad = new T.Mesh(geometry, material);
  quad.frustumCulled = false;
  scene.add(quad);
  await idleGap();
  await renderer.compileAsync(scene, camera);
  await idleGap();
  renderer.render(scene, camera);
  return {
    resize(width, height, size) {
      const ratio = Math.min(devicePixelRatio, 1280 / width, 1080 / height);
      renderer.setSize(Math.round(width * ratio), Math.round(height * ratio), false);
      uniforms.aspect.value = width / height;
      uniforms.fruitHeight.value = size / height;
    },
    draw(cameraY, blur, age, rim, proximity) {
      uniforms.proximity.value = proximity;
      uniforms.rim.value = rim;
      uniforms.cameraY.value = cameraY;
      uniforms.blur.value = blur;
      uniforms.age.value = age;
      renderer.render(scene, camera);
    },
    dispose() {
      maps.forEach(map => map.dispose());
      geometry.dispose();
      material.dispose();
      renderer.dispose();
    },
  };
}
