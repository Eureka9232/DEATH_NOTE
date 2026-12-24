import * as T from "three";
import { alias, tracery } from "./coronet";

// Measure the cuts once so each letter can fall intact in a single instanced draw.
const slots = 12;
function atlas() {
  const canvas = document.createElement("canvas");
  canvas.width = 2048;
  canvas.height = 1024;
  const ctx = canvas.getContext("2d");
  ctx.textAlign = "center";
  ctx.font = "50px Hand, serif";
  ctx.fillStyle = ctx.strokeStyle = "#fff";
  ctx.lineWidth = 1.25;
  const offsets = [];
  for (let i = 0; i < 128; i++) {
    const x = i % 8 * 256 + 128, y = Math.floor(i / 8) * 64 + 48;
    const text = alias(i);
    const width = ctx.measureText(text).width;
    const squeeze = Math.min(1, 246 / width);
    offsets.push(Array.from({ length: slots }, (_, k) => k + 1 >= text.length ? 1 :
      .5 + (ctx.measureText(text.slice(0, k + 1)).width - width / 2) * squeeze / 256));
    ctx.strokeText(text, x, y, 246);
    ctx.fillText(text, x, y, 246);
  }
  const map = new T.CanvasTexture(canvas);
  map.anisotropy = 4;
  return { map, offsets };
}

export function nameCrown() {
  const geo = new T.InstancedBufferGeometry();
  const quad = [], indices = [];
  for (let i = 0; i < slots; i++) {
    const k = i * 4;
    quad.push(i,0,i, i+1,0,i, i+1,1,i, i,1,i);
    indices.push(k,k+1,k+2,k,k+2,k+3);
  }
  geo.setIndex(indices);
  geo.setAttribute("position", new T.Float32BufferAttribute(quad, 3));
  const data = tracery();
  const { map, offsets } = atlas();
  const target = [], details = [], cuts = [[], [], []];
  for (const [i, [phi, height, tilt, width, weight, drift]] of data.entries()) {
    target.push(phi, height, tilt, width);
    const index = (i * 59) % offsets.length;
    details.push(weight, drift, index, (i * .61803398875) % 1);
    offsets[index].forEach((x, j) => cuts[Math.floor(j / 4)].push(x));
  }
  geo.setAttribute("target", new T.InstancedBufferAttribute(new Float32Array(target), 4));
  geo.setAttribute("details", new T.InstancedBufferAttribute(new Float32Array(details), 4));
  geo.instanceCount = data.length;
  cuts.forEach((list, i) => geo.setAttribute("cuts" + i, new T.InstancedBufferAttribute(new Float32Array(list), 4)));
  const uniforms = {
    names: {value:map}, seconds: {value:0}, aspect: {value:1}, source: {value:new T.Vector3()},
  };
  const material = new T.ShaderMaterial({
    uniforms, transparent:true, depthTest:false, depthWrite:false, side:T.DoubleSide,
    vertexShader: `
      attribute vec4 target, details, cuts0, cuts1, cuts2;
      uniform float seconds, aspect;
      uniform vec3 source;
      varying vec2 cell;
      varying vec4 pigment;
      const float tau = 6.28318530718;
      float hash(float n) { return fract(sin(n*31.17)*43758.5453); }
      mat2 spin(float a) { return mat2(cos(a),sin(a),-sin(a),cos(a)); }
      void main(){
        float id=details.w, n=details.z, t=seconds;
        float a=hash(n+id), b=hash(n-id*7.), c=hash(id*84.);
        float arrival=smoothstep(10.35+id*1.65,13.0+id*1.58,t);
        float visitor=sin(arrival*3.14159265);
        float r=target.x+(t-15.9)*(.124+details.y);
        float h=target.y;
        float scale=min(.396,aspect*.393);
        float radius=.898+.214*h;
        float z=cos(r);
        float perspective=1./(1.-.095*z);
        vec2 ring=vec2(sin(r)*radius,h-.59-.115*z)*scale*perspective;
        ring.y+=-.048+.009*sin((t-14.)*1.8);

        // A branching fracture widens through the glyphs before they drop.
        float crack=smoothstep(17.45+h*.55,18.33+h*.45,t);
        float seam=sin(4.*target.x+1.26*sin(h*9.)+.37*sin(h*37.));
        float fissure=crack*(1.-smoothstep(.02,.22,abs(seam)));
        ring.x+=sign(seam)*.025*scale*crack;
        float chip=hash(id*63.+position.z*.37);
        float fall=smoothstep(18.12+b*.93+chip*.26,19.98+b*.87+chip*.21,t);
        float burst=sin(fall*3.14159265);
        vec2 paper=source.xy+vec2(a-.5,c-.5)*source.z*vec2(.31,.19);
        vec2 center=mix(paper,ring,arrival);
        center+=visitor*vec2(sin(tau*b+arrival*3.)*min(.58,aspect*.7),(.78*c-.18));
        // Accelerate into the moving page. Keep scatter tangential near contact.
        center+=burst*vec2((a-.5)*min(.52,aspect*.48)+(chip-.5)*.31, .13*(chip-.5));
        center=mix(center,paper,fall*fall*(1.65-.65*fall));

        int edge=int(position.x)-1;
        float u=edge<0 ? 0. : edge<4 ? cuts0[edge] : edge<8 ? cuts1[edge-4] : cuts2[edge-8];
        vec2 uv=vec2(u,position.y);
        vec2 glyph=(uv-.5)*vec2(target.w*1.04,.039*details.x);
        float reverse=cos(target.z)<0. ? 3.14159265 : 0.;
        glyph=spin(target.z+reverse)*glyph;
        glyph.x*=mix(1.,max(.21,abs(z)),arrival*(1.-fall));
        glyph*=scale*perspective;
        glyph*=1.+visitor*(.45+4.8*pow(c,6.))+burst*.45;
        glyph=spin(visitor*(b-.5)*4.+burst*(chip-.5)*6.)*glyph;
        vec2 projected=(center+glyph)*vec2(2./aspect,2.);
        gl_Position=vec4(projected,0.,1.);
        cell=(vec2(mod(n,8.),15.-floor(n/8.))+uv)/vec2(8.,16.);
        float facing=smoothstep(-.25,.86,z);
        float lit=(.47+.53*facing)*(.8+.28*a)+.25*pow(max(0.,cos(r*3.+t)),9.);
        vec3 ink=mix(vec3(.53,.018,.054),vec3(1.,.16,.19),lit);
        ink=mix(ink,vec3(1.,.65,.52),fissure);
        float opacity=mix(.24,1.,facing)*(.69+.31*c);
        opacity=mix(opacity,.29+.52*c,visitor);
        opacity*=smoothstep(.0,.095,arrival)*(1.-smoothstep(.89,1.,fall));
        pigment=vec4(ink,opacity);
      }`,
    fragmentShader: `
      uniform sampler2D names;
      varying vec2 cell;
      varying vec4 pigment;
      void main() {
        float alpha=texture2D(names,cell).a;
        gl_FragColor=vec4(pigment.rgb,min(1.,alpha*1.8)*pigment.a);
      }`,
  });
  material.forceSinglePass = true;
  const mesh = new T.Mesh(geo,material);
  mesh.frustumCulled = false;
  const scene = new T.Scene();
  scene.add(mesh);
  return {
    render(renderer,camera,ms,y,span) {
      uniforms.seconds.value=ms/1000;
      uniforms.aspect.value=camera.aspect;
      uniforms.source.value.set(0,.5-y,1/span);
      const clear = renderer.autoClear;
      renderer.autoClear=false;
      renderer.render(scene,camera);
      renderer.autoClear=clear;
    },
    dispose() { geo.dispose(); material.dispose(); map.dispose(); },
  };
}
