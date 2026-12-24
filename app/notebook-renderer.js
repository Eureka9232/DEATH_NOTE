import { createArchive } from "./archive";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { cardDrop, loadHolder } from "./card-drop";
import { endingPages } from "./ending-pages";
import { nameCrown } from "./name-crown";
import { bindPages } from "./notebook-pages";

export async function makeNotebook(canvas, control, redraw, signal, idleGap) {
  const loader = new GLTFLoader();
  const images = new T.TextureLoader();
  const [{ scene: book }, { scene: card }, ...maps] = await Promise.all([
    loader.loadAsync("/3d/death-note.glb"),
    loader.loadAsync("/3d/card.glb"),
    ...["rules", "one", "two", "power", "humanity", "border"].map(name =>
      images.loadAsync("/3d/pages/" + name + ".webp")),
  ]);
  await Promise.all(maps.map(map => map.image.decode()));
  await idleGap();
  for (const map of maps) {
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
  }
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(33, 1, .001, 25);
  const pmrem = new T.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const env = pmrem.fromScene(room);
  room.dispose();
  pmrem.dispose();
  scene.environment = env.texture;
  scene.environmentIntensity = .23;
  scene.add(book);
  const bounds = new T.Box3().setFromObject(book);
  const anchor = new T.Group();
  const turnPages = bindPages(book, anchor, maps);
  scene.add(card);
  let holder, drop, archive, inscription, crown, disposed = false;
  async function prepareHolder() {
    const rig = await loadHolder(loader);
    const model = rig.holder;
    if (disposed) return;
    scene.add(model);
    // Compile all rig materials while the holder is still off screen.
    await idleGap();
    if (disposed) return;
    await renderer.compileAsync(model, camera, scene);
    const textures = new Set();
    model.traverse(node => {
      if (!node.isMesh) return;
      for (const texture of Object.values(node.material)) {
        if (texture?.isTexture) textures.add(texture);
      }
    });
    for (const texture of textures) {
      await idleGap();
      if (disposed) return;
      texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      renderer.initTexture(texture);
    }
    holder = model;
    drop = cardDrop(rig, card, scene);
    archive = createArchive(holder, [card, ...rig.cards], camera, canvas, control, redraw, signal);
  }
  // Upload the printed faces before a page is first lifted.
  for (const map of maps) {
    await idleGap();
    renderer.initTexture(map);
  }
  await idleGap();
  card.traverse(node => {
    if (!node.isMesh) return;
    node.material.color.multiplyScalar(.8);
    if (node.material.map) renderer.initTexture(node.material.map);
  });
  const projected = new T.Box3();
  const projection = new T.Matrix4();
  const center = new T.Vector3();

  // A low key light picks up the embossed grain even before the title appears.
  const key = new T.DirectionalLight(0xfffaf3, 2.5);
  key.position.set(-3, 2, 1);
  const fill = new T.DirectionalLight(0xfffdfa, 0);
  fill.position.set(.35, .1, 1);
  const edge = new T.DirectionalLight(0xfff6e8, 2.35);
  edge.position.set(2, -1, -.65);
  scene.add(key, fill, edge, new T.HemisphereLight(0xfffdfa, 0x918579, .35));

  // Include the hidden page backs and the insert in the warm-up.
  await idleGap();
  await renderer.compileAsync(scene, camera);
  await idleGap();
  return {
    prepareHolder,
    resetArchive() { archive?.reset(); },
    get hasHolder() { return !!holder; },
    resize(width, height) {
      const ratio = Math.min(devicePixelRatio, 2, 2160 / Math.max(width, height));
      renderer.setSize(width * ratio, height * ratio, false);
      camera.aspect = width / height;
    },
    drawEnding(ending) {
      const { open, lift, t, yes, breath = 0, retreat = 0 } = ending;
      const ease = T.MathUtils.smoothstep;
      const reach = yes ? ease(t, 0, .25) : 0;
      const read = ending.ascent?.read ?? 0;
      const fan = ending.ascent?.fan ?? 0;
      const away = ending.ascent?.away ?? 0;
      const rest = Math.max(.46, .255 / camera.aspect);
      const spread = Math.max(.325, .374 / camera.aspect);
      const closeUp = Math.max(.236, .201 / camera.aspect);
      const span = T.MathUtils.lerp(T.MathUtils.lerp(rest, spread, reach), closeUp, read);
      if (!crown && ending.ascent && ending.ascent.ms >= 4800 && ending.ascent.ms < 21100) {
        crown = nameCrown();
      }
      // Move the viewpoint toward the right leaf as the first letters appear.
      this.draw({
        span: span * (1 + .13 * fan) * (1 - .22 * lift) / (1 - .85 * retreat) * (1 + 4 * away),
        x: .5 - read * .083 / (closeUp * camera.aspect),
        y: .5 + .002 * open - lift * .91 + breath + .6 * away + .132 * fan,
        pitch: T.MathUtils.lerp(-.38, -.04, reach) - .91 * away - .96 * fan,
        yaw: -.82 * retreat,
        roll: .49 * retreat,
        reveal: 1, slide: 0, position: 1, center: open, ending,
      });
      // Project the closed book at rest, including its visible lower edge.
      // CSS uses this same outline for both pointer hits and the red glow.
      if (lift === 0 && t === 0) {
        const { min, max } = bounds;
        const corner = (x, y, z) => {
          const p = new T.Vector3(x, y, z).applyMatrix4(book.matrixWorld).project(camera);
          return `${50 * (1 + p.x)}% ${50 * (1 - p.y)}%`;
        };
        const outline = [
          corner(min.x, max.y, max.z), corner(max.x, max.y, max.z),
          corner(max.x, min.y, max.z), corner(max.x, min.y, min.z),
          corner(min.x, min.y, min.z), corner(min.x, min.y, max.z),
        ];
        canvas.parentElement.style.setProperty("--book-outline", `polygon(${outline.join(",")})`);
      }
    },
    draw({ span, x, y, pitch, yaw, roll, reveal, slide, position, center: centering, inspect, duel, ending = undefined }) {
      book.position.y = 0;
      book.visible = true;
      if (holder) holder.visible = false;
      if (ending && centering > 0) {
        inscription ??= endingPages(ending.name);
        inscription.write(ending.written, ending.ascent);
        inscription.prepare(renderer, ending.ascent.ms);
      }
      turnPages(Math.min(position, 5), centering, ending && centering > 0 ? inscription : null);
      card.visible = anchor.visible;
      const flight = Math.max(0, position - 5);
      let distance = 0;
      if (card.visible) {
        anchor.updateWorldMatrix(true, false);
        if (drop && position >= 5) {
          // Only the hinge opens during extraction. The camera keeps its starting pose.
          const lid = T.MathUtils.lerp(inspect?.open ?? 0, 1, duel ? T.MathUtils.smoothstep(duel.progress, 0, .28) : 0);
          const motion = drop(flight, anchor, book, span, camera.aspect, lid);
          span = motion.frame;
          distance = motion.distance;
        } else anchor.matrixWorld.decompose(card.position, card.quaternion, card.scale);
      }
      // Dolly back as the cover opens to keep the raised edge inside the
      // viewport. Hold this camera steady through all subsequent turns.
      const openFov = T.MathUtils.clamp(1.8 + (1.33 - camera.aspect) * 18, 1.8, 11);
      camera.fov = openFov + (33 - openFov) * (1 - centering) ** 6;
      // The GLB is in metres. The front surface is 5 mm above its origin.
      camera.position.set(0, 0, .005 + span / (2 * Math.tan(camera.fov * Math.PI / 360)));
      // Keep enough depth precision to distinguish adjacent 0.11 mm leaves.
      camera.near = camera.position.z * .24;
      // The near-orthographic pullback can put the book beyond 50 metres.
      camera.far = Math.max(25, camera.position.z + 1);
      camera.rotation.set(0, 0, 0);
      book.rotation.set(pitch, yaw, roll, "ZXY");
      // A tilted cover projects asymmetrically. Keep its visible centre on
      // the intended path instead of letting perspective pull it up or down.
      book.updateMatrixWorld();
      camera.clearViewOffset();
      camera.updateMatrixWorld();
      projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(book.matrixWorld);
      if (flight || (ending && centering === 1)) center.set(0, 0, 0);
      else {
        projected.copy(bounds).applyMatrix4(projection).getCenter(center);
        if (ending) center.set(0, center.y * (1 - centering), 0);
      }
      camera.setViewOffset(canvas.width, canvas.height,
        (.5 - x + center.x / 2) * canvas.width, (.5 - y - center.y / 2) * canvas.height,
        canvas.width, canvas.height);
      // Keep the specular highlight away from the face as the cover turns.
      key.position.set(-3, 2 - 7 * yaw, .4 + 1.55 * reveal);
      key.intensity = 2.5 - 2.37 * slide;
      fill.intensity = 2.15 * slide;
      scene.environmentIntensity = .23 + .28 * Math.min(flight * 2, 1);
      if (ending) {
        key.position.set(-3, 2, .6);
        key.intensity = 1.2;
        fill.intensity = .35;
        scene.environmentIntensity = .12;
      }
      if (inspect) archive?.render(inspect, duel);
      renderer.render(scene, camera);
      if (ending?.ascent?.crown) crown.render(renderer, camera, ending.ascent.ms, y, span);
      return distance;
    },
    dispose() {
      disposed = true;
      const textures = new Set();
      const skeletons = new Set();
      scene.traverse(node => {
        if (node.isSkinnedMesh) skeletons.add(node.skeleton);
        if (!node.isMesh) return;
        node.geometry.dispose();
        for (const value of Object.values(node.material)) {
          if (value?.isTexture) textures.add(value);
        }
        node.material.dispose();
      });
      skeletons.forEach(skeleton => skeleton.dispose());
      inscription?.dispose();
      crown?.dispose();
      textures.forEach(texture => texture.dispose());
      env.dispose();
      renderer.dispose();
    },
  };
}
