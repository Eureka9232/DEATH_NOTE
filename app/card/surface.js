import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

// Broad studio panels give foil a moving reflection even on a flat face.
export async function cardSurface(canvas,url,signal) {
  const response=await fetch(url,{signal});
  if(!response.ok) throw Error("Card unavailable");
  const {scene:model}=await new GLTFLoader().parseAsync(await response.arrayBuffer(),"");
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(32,1,.001,4);
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true});
  const w=512,h=256,pixels=new Float32Array(w*h*4);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const u=(x/w-.75)*Math.PI*2,v=(y/h-.5)*Math.PI;
    const panel=(offset,width)=>Math.exp(-(((Math.sin(u)+.38*v-offset)/width)**2)-((v/.86)**4));
    const level=.53+panel(-.21,.09)*2.05+panel(.085,.085)*2.45+panel(.66,.13)*1.65;
    pixels.set([level,level,level,1],(y*w+x)*4);
  }
  const env=new T.DataTexture(pixels,w,h,T.RGBAFormat,T.FloatType);
  env.mapping=T.EquirectangularReflectionMapping;
  env.needsUpdate=true;
  scene.environment=env;
  scene.environmentIntensity=.62;
  scene.add(model,new T.AmbientLight(0xffffff,.82));
  const key=new T.DirectionalLight(0xffffff,1.05);
  key.position.set(-2,3,3);scene.add(key);
  const resources=new Set();
  model.traverse(o=>{
    if(!o.isMesh)return;
    resources.add(o.geometry);resources.add(o.material);
    for(const t of Object.values(o.material))if(t?.isTexture){
      t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
      resources.add(t);
    }
  });
  let width,height;
  function draw(yaw,pitch,size){
    const W=canvas.clientWidth,H=canvas.clientHeight;
    if(!W||!H||!size)return;
    if(width!==W||height!==H){
      width=W;height=H;
      renderer.setPixelRatio(Math.min(2,devicePixelRatio));
      renderer.setSize(W,H,false);
      camera.aspect=W/H;camera.updateProjectionMatrix();
    }
    camera.position.z=.00038+.0428*H/(size*Math.tan(16*Math.PI/180));
    model.rotation.set(pitch,yaw,0,"XYZ");
    renderer.render(scene,camera);
  }
  function dispose(){
    for(const r of resources){r.dispose();r.image?.close?.()}
    env.dispose();renderer.dispose();
  }
  return {draw,dispose};
}
