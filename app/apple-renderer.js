import { appleDistance, appleFov } from "./apple-physics";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

export async function makeApple(canvas) {
  const renderer = new T.WebGLRenderer({canvas, alpha:true, antialias:true});
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(appleFov, 1, .001, 2);
  const pmrem = new T.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const env = pmrem.fromScene(room);
  room.dispose();
  pmrem.dispose();
  scene.environment = env.texture;
  scene.environmentIntensity = .26;
  for (const [x,y,z,power,color] of [[2,5,1,2.35,0xffeee6],[-1,3,-2,2.3,0xffdaee],[-1,-1,1,.36,0xff94a4]]) {
    const light = new T.DirectionalLight(color, power);
    light.position.set(x,y,z);
    scene.add(light);
  }
  scene.add(new T.HemisphereLight(0xfff9f0,0xffedde,.45));
  const {scene:model} = await new GLTFLoader().loadAsync("/3d/apple-jaw.glb").catch(error=>{
    env.dispose();
    renderer.dispose();
    throw error;
  });
  // Rotate around the apple centre rather than the GLB origin at its base.
  const pivot = new T.Group();
  pivot.position.y = .045;
  model.position.y -= .045;
  pivot.add(model);
  scene.add(pivot);
  const tumbleAxis = new T.Vector3(.55, .4, -.83).normalize();
  const fruit = ["Whole","AfterBite1","AfterBite2","AfterBite3","AfterBite4"].map(name=>model.getObjectByName(name));
  fruit.forEach(part=>part.scale.setScalar(1));
  await renderer.compileAsync(scene, camera);
  function draw(index, yaw, pitch, tumble = 0) {
    pivot.setRotationFromAxisAngle(tumbleAxis, tumble);
    // The core spins more slowly about its own axis as it tumbles.
    if (tumble) pivot.rotateY(tumble * .29);
    fruit.forEach((part,i)=>part.visible=i===index);
    const r = appleDistance;
    camera.position.set(r*Math.sin(yaw)*Math.cos(pitch), .045+r*Math.sin(pitch), r*Math.cos(yaw)*Math.cos(pitch));
    camera.lookAt(0,.045,0);
    renderer.render(scene,camera);
  }
  return {
    draw,
    resize(size) {
      const px = Math.min(1400,Math.ceil(size*devicePixelRatio));
      if (canvas.width !== px || canvas.height !== px) renderer.setSize(px,px,false);
    },
    dispose() {
      model.traverse(part=>{
        if (!part.isMesh) return;
        part.geometry.dispose();
        part.material.map?.dispose();
        part.material.dispose();
      });
      env.dispose();
      renderer.dispose();
    }
  };
}
