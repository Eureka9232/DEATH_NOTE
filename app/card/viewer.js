import { cardSurface } from "./surface";
import { cue, soundMood } from "../sound";
export default function mount(root) {
  const stage = root.querySelector(".id-stage");
  const model = root.querySelector(".id-model");
  const control = key => root.querySelector('[data-action="'+key+'"]');
  const abort = new AbortController();
  const on = (el, type, fn) => el.addEventListener(type, fn, {signal:abort.signal, passive:false});
  const names = {light:"Light Yagami",ryuzaki:"L Lawliet",ryuk:"Ryuk",misa:"Misa Amane",rem:"Rem",near:"Near",mello:"Mello",mikami:"Teru Mikami"};
  const requested = new URLSearchParams(location.search).get("character");
  const character = Object.hasOwn(names,requested) ? requested : "light";
  const file = "/3d/"+(character==="light"?"card":character)+".glb";
  root.querySelector("h1").textContent=names[character];
  model.setAttribute("aria-label","Перевернуть карточку "+names[character]);
  let url, surface, frame, current=[0,0,1];
  const canvas=document.createElement("canvas");
  canvas.className="id-surface";
  stage.append(canvas);
  function paint(){
    if(surface)surface.draw(current[0]*Math.PI/180,current[1]*Math.PI/180,model.offsetWidth*current[2]);
  }
  const resize=new ResizeObserver(paint);
  resize.observe(stage);
  function animate(smooth){
    cancelAnimationFrame(frame);
    const start=performance.now(),from=current,to=[yaw,pitch,scale];
    function tick(now){
      const t=smooth?Math.min(1,(now-start)/550):1;
      const f=1-(1-t)**3;
      current=to.map((v,i)=>from[i]+(v-from[i])*f);
      paint();
      if(t<1)frame=requestAnimationFrame(tick);
    }
    tick(start);
  }
  async function load() {
    try {
      const loaded=await cardSurface(canvas,file,abort.signal);
      if(abort.signal.aborted){loaded.dispose();return}
      surface=loaded;
      paint();
      return;
    } catch {
      canvas.remove();
      if(abort.signal.aborted)return;
    }
    // Static atlas fallback for devices without WebGL.
    const bytes = await (await fetch(file,{signal:abort.signal})).arrayBuffer();
    const length = new DataView(bytes).getUint32(12,true);
    const gltf = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,length)));
    const image = gltf.images[0], view = gltf.bufferViews[image.bufferView];
    const start = 28+length+(view.byteOffset||0);
    if(abort.signal.aborted) return;
    url = URL.createObjectURL(new Blob([bytes.slice(start,start+view.byteLength)],{type:image.mimeType}));
    model.style.setProperty("--atlas","url("+url+")");
    model.style.opacity = "1";
  }
  load().catch(()=>{if(!abort.signal.aborted)root.querySelector("p").textContent="Не удалось загрузить карточку. Обновите страницу."});
  let yaw=0, pitch=0, scale=1, moved=false;
  const pointers=new Map();
  function draw(smooth=true) {
    animate(smooth && !matchMedia("(prefers-reduced-motion: reduce)").matches);
    model.style.transition = smooth && !matchMedia("(prefers-reduced-motion: reduce)").matches ? "transform .55s cubic-bezier(.22,.7,.2,1)" : "none";
    model.style.transform = "scale("+scale+") rotateX("+pitch+"deg) rotateY("+yaw+"deg)";
    model.style.setProperty("--shine", Math.min(.25,Math.abs(pitch)*.003)+"");
    control("zoom").setAttribute("aria-pressed",String(scale>1));
    control("zoom").title=scale>1?"Уменьшить":"Увеличить";
    control("zoom").setAttribute("aria-label",control("zoom").title);
  }
  soundMood("archive");
  function flip(direction=1){
    cue("id_flip", .55, 1, direction * .25);
    yaw=(Math.round(yaw/180)+direction)*180;
    pitch=0;
    draw();
  }
  function reset(){yaw=360*Math.round(yaw/360);pitch=0;scale=1;draw()}
  function zoom(value,smooth=false){scale=Math.max(.65,Math.min(2.2,value));draw(smooth)}
  on(control("flip"),"click",()=>flip());
  on(control("reset"),"click",reset);
  on(control("zoom"),"click",()=>zoom(scale>1?1:Math.min(1.45,(innerHeight-110)/model.offsetHeight,innerWidth/model.offsetWidth*.99),true));
  const full=control("full");
  on(full,"click",async()=>{
    if(!document.fullscreenEnabled){root.classList.toggle("id-focus");return}
    if(document.fullscreenElement) await document.exitFullscreen(); else await root.requestFullscreen();
  });
  on(document,"fullscreenchange",()=>{full.title=document.fullscreenElement?"Выйти из полноэкранного режима":"На весь экран";full.setAttribute("aria-label",full.title)});
  on(window,"keydown",e=>{
    if(e.target instanceof HTMLInputElement)return;
    if(e.key==="ArrowLeft")flip(-1);
    if(e.key==="ArrowRight")flip();
    if(e.key==="Escape"){root.classList.remove("id-focus");reset()}
    if(e.key===" "&&e.target===document.body){e.preventDefault();flip()}
  });
  on(stage,"wheel",e=>{e.preventDefault();zoom(scale*Math.exp(-e.deltaY*.001))});
  const gap=()=>{const [a,b]=pointers.values();return Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)};
  on(stage,"pointerdown",e=>{
    if(e.button!==0)return;
    if(!pointers.size)moved=false;
    pointers.set(e.pointerId,e);
    if(pointers.size>1)moved=true;
    stage.setPointerCapture(e.pointerId);
  });
  on(stage,"pointermove",e=>{
    const old=pointers.get(e.pointerId);
    if(!old)return;
    const dx=e.clientX-old.clientX,dy=e.clientY-old.clientY;
    if(!moved&&Math.hypot(dx,dy)<5)return;
    moved=true;
    const distance=pointers.size===2?gap():0;
    pointers.set(e.pointerId,e);
    if(distance)return zoom(scale*gap()/distance);
    yaw+=dx*240/model.offsetWidth;
    pitch=Math.max(-74,Math.min(74,pitch-dy*160/model.offsetWidth));
    draw(false);
  });
  on(stage,"pointerup",e=>{
    const down=pointers.get(e.pointerId);
    pointers.delete(e.pointerId);
    if(!down||pointers.size)return;
    if(!moved&&model.contains(down.target))flip();
    else if(Math.abs(Math.cos(yaw*Math.PI/180))<.2){yaw=Math.round(yaw/180)*180;draw()}
  });
  on(stage,"lostpointercapture",e=>pointers.delete(e.pointerId));
  on(model,"click",e=>{if(e.detail===0)flip()});
  return ()=>{abort.abort();resize.disconnect();cancelAnimationFrame(frame);canvas.remove();surface?.dispose();if(url)URL.revokeObjectURL(url)};
}
