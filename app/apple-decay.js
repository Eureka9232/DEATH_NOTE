import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
// Adapted from models/decay.js. The story controls time, rendering and lifetime.
export async function makeDecay(canvas) {
    const loader = new GLTFLoader();
    const [{ scene: model }, { scene: seed }] = await Promise.all([
        loader.loadAsync("/3d/apple-jaw.glb"), loader.loadAsync("/3d/seed.glb"),
    ]);
    const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(29, 1, .0005, 4);
    const env = new T.PMREMGenerator(renderer), room = new RoomEnvironment();
    const lightMap = env.fromScene(room);
    scene.environment = lightMap.texture;
    room.dispose();
    env.dispose();
    scene.environmentIntensity = .26;
    for (const [x, y, z, p, c] of [[2, 5, 1, 2.35, 0xffeee6], [-1, 3, -2, 2.3, 0xffdaee], [-1, -1, 1, .36, 0xff94a4], [3, 1, -3, 1.2, 0xffba87]]) {
        const l = new T.DirectionalLight(c, p);
        l.position.set(x, y, z);
        scene.add(l);
    }
    scene.add(new T.HemisphereLight(0xfff9f0, 0xffedde, .45));
    const apple = model.getObjectByName("Whole"), stem = model.getObjectByName("Twig");
    scene.add(apple, stem, seed);
    const linear = (a, b, t) => T.MathUtils.clamp((t - a) / (b - a), 0, 1);
    const smooth = (a, b, t) => T.MathUtils.smoothstep(t, a, b), mix = T.MathUtils.lerp;
    let state = 71;
    function rnd() { state = (Math.imul(1664525, state) + 1013904223) >>> 0; return state / 4294967296; }
    const geo = apple.geometry, mat = apple.material;
    mat.side = T.DoubleSide;
    const pos = geo.attributes.position, src = pos.array.slice(), norm = geo.attributes.normal, initialN = norm.array.slice();
    const marks = Array.from({ length: 35 }, (_, i) => {
        const a = i * 2.4 + .28, h = .38 * Math.sin(i * 13.73 + .4);
        return [Math.cos(h) * Math.sin(a), Math.sin(h) * 1.9, Math.cos(h) * Math.cos(a), .085 + rnd() * .18, rnd()];
    });
    const field = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i) * 25, y = pos.getY(i) * 25 - 1.08, z = pos.getZ(i) * 25;
        const a = Math.atan2(z, x), r = Math.hypot(x, z);
        let stain = 0;
        for (const [u, v, w, size, birth] of marks) {
            const d = Math.hypot(x - u, y - v, z - w);
            stain = Math.max(stain, 1.32 - .48 * birth - d / (size * 1.93));
        }
        const swell = Math.sin(5 * x + 4 * y) * Math.sin(6 * z - 3 * y) + .42 * Math.sin(9 * x + 8 * z - 5 * y);
        const ridges = Math.pow(.5 + .5 * Math.sin(33 * a + 5 * y + 2.8 * swell + Math.sin(y * 17)), 3) * Math.min(1, r * 2);
        field.set([stain + .06 * Math.sin(51 * x + 27 * y + 31 * z), ridges, swell], 3 * i);
    }
    geo.setAttribute("aging", new T.BufferAttribute(field, 3));
    geo.setAttribute("original", new T.BufferAttribute(src, 3));
    const age = { value: 0 };
    mat.onBeforeCompile = s => {
        s.uniforms.age = age;
        s.vertexShader = "attribute vec3 aging, original; varying vec3 vAge,vP;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvAge=aging;vP=original*1000.;");
        s.fragmentShader = `uniform float age;
 varying vec3 vAge,vP;
 float hash(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
 float noise3(vec3 p){
 vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 vec2 e=vec2(0,1);
 return mix(mix(mix(hash(i),hash(i+e.yxx),f.x),mix(hash(i+e.xyx),hash(i+e.yyx),f.x),f.y),
 mix(mix(hash(i+e.xxy),hash(i+e.yxy),f.x),mix(hash(i+e.xyy),hash(i+1.),f.x),f.y),f.z);}
 ` + s.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
 float dry=clamp(age/3.,0.,1.),rot=clamp((age-1.85)/2.35,0.,1.);
 float fine=noise3(vP*3.3),n=noise3(vP*.31)*.55+noise3(vP*.88)*.30+fine*.15;
 float wound=vAge.x+.43*(n-.5)+.13*vAge.z;
 float spot=smoothstep(.95,1.1,wound+.37*dry+.64*rot)*smoothstep(.12,1.45,age);
 vec3 skin=diffuseColor.rgb;
 skin=mix(skin,vec3(.34,.078,.012)*(.28+skin.r)*(.62+n),dry*.63);
 skin*=1.-dry*.32*vAge.y;
 skin=mix(skin,vec3(.078,.022,.005)*(.27+n)*(.45+skin.r),spot);
 vec3 rotten=mix(vec3(.013,.004,.002),vec3(.235,.081,.012),smoothstep(.13,1.,n+.23*vAge.z-.29*wound));
 float mold=smoothstep(.59,.8,n+.2*vAge.z+.12*wound)*smoothstep(.42,.97,rot);
 rotten=mix(rotten,vec3(.43,.48,.34)*(.35+fine),mold);
 diffuseColor.rgb=mix(skin,rotten,rot)*mix(1.,.48+fine,dry*.42);
 `);
    };
    function deform(t) {
        const shrivel = linear(0, 3.35, t), rot = linear(2.4, 4, t);
        for (let i = 0; i < src.length; i += 3) {
            const x = src[i], y = src[i + 1], z = src[i + 2];
            const spot = field[i], fold = field[i + 1], wave = field[i + 2];
            const f = 1 - shrivel * (.092 + .068 * fold + .032 * wave + .027 * spot) - rot * (.096 + .126 * spot + .045 * wave);
            pos.array[i] = x * f - rot * y * .07;
            pos.array[i + 1] = Math.max(0, y * (1 - .14 * shrivel - .26 * rot - .08 * rot * spot) + (shrivel * .0014 + rot * .002) * wave * Math.min(1, y * 100));
            pos.array[i + 2] = z * f;
        }
        geo.computeVertexNormals();
        for (let i = 0; i < initialN.length; i++)
            norm.array[i] = mix(initialN[i], norm.array[i], shrivel * .72);
        pos.needsUpdate = true;
    }
    deform(4);
    const broken = geo.toNonIndexed(), bp = broken.attributes.position, base = bp.array.slice();
    const chunks = Array.from({ length: 290 }, () => {
        const i = 3 * Math.floor(rnd() * pos.count);
        return [src[i], src[i + 1], src[i + 2], rnd(), rnd(), rnd()];
    });
    // Assign every triangle to one of the same 290 fragments as the standalone preview.
    const pieces = [];
    for (let k = 0; k < base.length; k += 9) {
        let dist = Infinity, chosen;
        const p = broken.attributes.original.array;
        const x = (p[k] + p[k + 3] + p[k + 6]) / 3, y = (p[k + 1] + p[k + 4] + p[k + 7]) / 3, z = (p[k + 2] + p[k + 5] + p[k + 8]) / 3;
        for (const c of chunks) {
            const d = (c[0] - x) ** 2 + (c[1] - y) ** 2 + (c[2] - z) ** 2;
            if (d < dist) {
                dist = d;
                chosen = c;
            }
        }
        pieces.push(chosen);
    }
    function crumble(t) {
        for (const c of chunks) {
            const [x, y, z, a, b, d] = c, fall = linear(4 + a * .48, 4.96 + a * .61, t), fade = smooth(4.82 + d * .49, 5.4 + d * .47, t);
            const ang = Math.atan2(z, x) + (b - .5) * .88;
            const reach = fall * (.005 + .023 * d);
            const size = (1 - .46 * fall) * (1 - fade);
            c[6] = size;
            c[7] = x * .74 * (1 - size) + Math.cos(ang) * reach;
            c[8] = y * .56 * (1 - size) * (1 - fall) + .004 * Math.sin(fall * Math.PI);
            c[9] = z * .74 * (1 - size) + Math.sin(ang) * reach;
            c[10] = size * (1 - .87 * fall);
        }
        for (let i = 0; i < pieces.length; i++) {
            const c = pieces[i];
            for (let j = i * 9; j < i * 9 + 9; j += 3) {
                bp.array[j] = base[j] * c[6] + c[7];
                bp.array[j + 1] = base[j + 1] * c[10] + c[8];
                bp.array[j + 2] = base[j + 2] * c[6] + c[9];
            }
        }
        bp.needsUpdate = true;
    }
    const shadow = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({
        transparent: true, depthWrite: false, side: T.DoubleSide,
        vertexShader: "varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
        uniforms: { strength: { value: 1 } },
        fragmentShader: "uniform float strength;varying vec2 v;void main(){float r=length(v-.5);gl_FragColor=vec4(.008,.003,.004,strength*.94*exp(-r*r*22.));}"
    }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = -.0001;
    scene.add(shadow);
    seed.rotation.set(.22, .52, -1.24);
    seed.position.y = .00212;
    const crumbs = new T.InstancedMesh(new T.IcosahedronGeometry(1, 0), new T.MeshStandardMaterial({ roughness: .84 }), 540);
    scene.add(crumbs);
    const flecks = Array.from({ length: crumbs.count }, (_, i) => {
        const j = 3 * Math.floor(rnd() * pos.count);
        crumbs.setColorAt(i, new T.Color([0x481e0c, 0x9c5124, 0x4f301d, 0x987455, 0x2b1411][i % 5]));
        return [pos.array[j], pos.array[j + 1], pos.array[j + 2], rnd(), rnd(), rnd()];
    });
    const obj = new T.Object3D();
    function scatter(t) {
        flecks.forEach(([x, y, z, a, b, d], i) => {
            const f = smooth(4 + a * .84, 5.15 + a * .48, t), r = (.00024 + .0012 * b) * Math.sin(Math.PI * f);
            const angle = Math.atan2(z, x) + d * 1.9 - .95, travel = f * (.009 + b * .025);
            obj.scale.set(r, r * .66, r * 1.3);
            obj.rotation.set(a * 13 + f * 7, b * 7, f * 11);
            obj.position.set(x + Math.cos(angle) * travel, y * (1 - f * f) + (.003 + d * .005) * Math.sin(f * Math.PI), z + Math.sin(angle) * travel);
            obj.updateMatrix();
            crumbs.setMatrixAt(i, obj.matrix);
        });
        crumbs.instanceMatrix.needsUpdate = true;
    }
    crumbs.frustumCulled = apple.frustumCulled = false;
    let previous = -1;
    function draw(t, turn, drop, groundScale = 0) {
        const w = canvas.clientWidth, h = canvas.clientHeight;
        if (!w || !h)
            return;
        const dpr = Math.min(devicePixelRatio, 2, 1700 / Math.max(w, h));
        const width = Math.round(w * dpr), height = Math.round(h * dpr);
        if (canvas.width !== width || canvas.height !== height) {
            renderer.setSize(width, height, false);
            camera.aspect = w / h;
            camera.updateProjectionMatrix();
        }
        if (previous !== t) {
            age.value = t;
            apple.visible = t < 5.88;
            apple.geometry = t <= 4 ? geo : broken;
            if (t <= 4) {
                deform(t);
            } else if (apple.visible) {
                crumble(t);
            }
            crumbs.visible = t > 4 && t < 5.66;
            if (crumbs.visible)
                scatter(t);
            const dry = linear(0, 3.35, t), rot = linear(2.4, 4, t), fall = smooth(4, 5.18, t);
            mat.roughness = .32 + .58 * smooth(0, 1, t) - .13 * rot;
            stem.scale.setScalar(1 - smooth(4.85, 5.37, t));
            stem.rotation.z = .17 * rot + 1.27 * fall;
            const pivot = .067 * stem.scale.y;
            stem.position.set(pivot * Math.sin(stem.rotation.z) - .005 * rot - .012 * fall, mix(.067 - .010 * dry - .019 * rot, .003, fall) - pivot * Math.cos(stem.rotation.z), 0);
            stem.visible = t < 5.37;
            seed.visible = t > 4;
            const zoom = smooth(5, 6, t);
            shadow.scale.setScalar(mix(.147 - .037 * rot, .015, zoom));
            previous = t;
        }
        // The camera pulls up to frame the soil. Keep the seed at full size as it falls.
        seed.rotation.set(.22 + .42 * drop, .52 - .7 * drop, -1.24 + .98 * drop);
        shadow.material.uniforms.strength.value = 1 - smooth(5.4, 5.94, t);
        const zoom = smooth(5.27, 6, t), collapse = smooth(4.18, 5.61, t);
        const cy = mix(.043 - .005 * linear(0, 3.35, t) - .01 * linear(2.4, 4, t), .0023, collapse);
        const span = mix(.19 - .022 * smooth(2.4, 4.5, t) + .042 * smooth(4, 4.91, t), .068, zoom);
        const radius = span / (2 * Math.tan(camera.fov * Math.PI / 360)) * Math.max(1, (.76 + .16 * smooth(4, 4.9, t)) / camera.aspect);
        const a = -.2 + turn, b = .16 + .14 * smooth(3.8, 5.3, t) + .15 * zoom;
        camera.position.set(Math.sin(a) * Math.cos(b) * radius, cy + Math.sin(b) * radius, Math.cos(a) * Math.cos(b) * radius);
        camera.lookAt(0, cy, 0);
        if (zoom > 0) {
            const offset = (110 * zoom - 255 * drop * drop) * groundScale;
            camera.setViewOffset(w, h, 0, offset, w, h);
        } else if (camera.view?.enabled) camera.clearViewOffset();
        renderer.render(scene, camera);
    }
    function dispose() {
        const materials = new Set(), geometries = new Set([geo, broken]);
        for (const root of [scene, model])
            root.traverse(mesh => {
                if (!mesh.isMesh)
                    return;
                geometries.add(mesh.geometry);
                materials.add(mesh.material);
            });
        for (const geometry of geometries)
            geometry.dispose();
        for (const material of materials) {
            for (const item of Object.values(material))
                if (item?.isTexture)
                    item.dispose();
            material.dispose();
        }
        crumbs.dispose();
        lightMap.dispose();
        renderer.dispose();
    }
    return { draw, dispose };
}
