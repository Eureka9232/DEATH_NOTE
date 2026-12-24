import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

export async function makePrints(canvas, names, reduced) {
  const loader = new GLTFLoader();
  const models = await Promise.all(names.map(async name => {
    const { scene } = await loader.loadAsync("/3d/prints/" + name + ".glb");
    const bounds = new T.Box3().setFromObject(scene);
    const size = bounds.getSize(new T.Vector3());
    scene.traverse(node => {
      if (!node.isMesh) return;
      node.geometry.computeVertexNormals();
      node.castShadow = node.receiveShadow = true;
      node.material.transparent = true;
      if (node.material.name === "Black") {
        node.material.color.setHex(0x191b21);
        node.material.roughness = .46;
      }
    });
    scene.scale.setScalar(1 / Math.max(size.x, size.y));
    const group = new T.Group();
    group.add(scene);
    return group;
  }));
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-1, 1, .5, -.5, .1, 12);
  camera.position.z = 4;
  scene.add(...models, new T.HemisphereLight(0xe2efff, 0xabacc5, .88));
  function light(color, intensity, x, y, z) {
    const source = new T.DirectionalLight(color, intensity);
    source.position.set(x, y, z);
    scene.add(source);
    return source;
  }
  // A nearby soft highlight moves across the relief when the print turns.
  const softbox = new T.PointLight(0xe5f2ff, .95);
  softbox.position.set(-.46, .41, 1.17);
  scene.add(softbox);
  const key = light(0xfff5e5, 1.65, -3.6, 4.6, 4);
  light(0xb9dfff, 5.4, 4, 1, -1.8);
  light(0xfff8ed, 1.5, -2, -1, -3);
  key.castShadow = true;
  key.shadow.mapSize.set(1536, 1536);
  Object.assign(key.shadow.camera, { left: -.7, right: .7, bottom: -.7, top: .7, near: .5, far: 12 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.normalBias = .0007;
  key.shadow.bias = -.00008;

  const resting = new T.Quaternion().setFromEuler(new T.Euler(-.16, -.335, -.045));
  const rotation = resting.clone(), goal = resting.clone();
  let width = 0, height = 0, current = 0, target = 0, frame = 0, last = 0;
  function draw() {
    if (!width || !height) return;
    const aspect = width / height;
    const narrow = width < window.innerHeight;
    const spacing = narrow ? .391 : .317;
    const large = Math.min(.855, aspect * (narrow ? .565 : .392));
    const small = Math.min(.398, aspect * (narrow ? .173 : .195));
    models.forEach((group, i) => {
      const d = i - current - models.length * Math.round((i - current) / models.length);
      const distance = Math.abs(d);
      group.visible = distance < 1.8;
      if (!group.visible) return;
      const prominence = 1 - T.MathUtils.smoothstep(distance, 0, 1);
      group.position.set(d * spacing * aspect, -.028 * (1 - prominence), prominence * .46);
      group.scale.setScalar(T.MathUtils.lerp(small, large, prominence));
      group.rotation.set(-.08, -Math.sign(d) * .48, .04 * d);
      group.quaternion.slerp(rotation, prominence);
      const fade = (.62 + .38 * prominence) * (1 - T.MathUtils.smoothstep(distance, 1.05, 1.7));
      group.traverse(node => {
        if (node.isMesh) {
          node.material.opacity = fade;
          node.castShadow = distance < .7;
        }
      });
    });
    renderer.render(scene, camera);
  }
  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height) return;
    camera.right = width / height / 2;
    camera.left = -camera.right;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    draw();
  }
  function tick(now) {
    frame = 0;
    const dt = Math.min(50, Math.max(0, now - last));
    last = now;
    const blend = reduced.matches ? 1 : 1 - Math.exp(-dt / 105);
    current += (target - current) * blend;
    if (Math.abs(target - current) < .0007) current = target;
    rotation.slerp(goal, reduced.matches ? 1 : 1 - Math.exp(-dt / 48));
    const turning = rotation.angleTo(goal) > .0009;
    if (!turning) rotation.copy(goal);
    draw();
    if (turning || current !== target) frame = requestAnimationFrame(tick);
  }
  function animate() {
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }
  return {
    resize,
    show(index) {
      target = current = index;
      rotation.copy(resting);
      goal.copy(resting);
      resize();
    },
    move(direction) {
      target += direction;
      goal.copy(resting);
      animate();
    },
    rotate(dx, dy) {
      const delta = new T.Quaternion().setFromEuler(new T.Euler(dy, dx, 0));
      goal.premultiply(delta).normalize();
      animate();
    },
    reset() {
      goal.copy(resting);
      animate();
    },
    dispose() {
      cancelAnimationFrame(frame);
      scene.traverse(node => {
        if (!node.isMesh) return;
        node.geometry.dispose();
        node.material.dispose();
      });
      key.shadow.dispose();
      renderer.dispose();
    },
  };
}
