// A repeatable cast of fictional names keeps the same page on both passes.
const given = "Aren Sora Elliot Nao Mila Riku Hina Remi Jun Hana Rina Aki Kaito Asa Mina Kai Rei Ilya Ada Finn Tess Emil Yui Ren Mira Levi Ema Niko Ezra Noa Luca Theo".split(" ");
const family = "Vale Mori Weiss Reed Imai Hale Kido Beck Oda Park Moon Neri Arai Gale Reed Ishii Frost Sato Lane Aoki Ward Finn Soma Kent Kubo Kano Crane Hase Cole Ito Aiba Gray".split(" ");
export const alias = i => given[(i * 13 + 1) % 32] + " " + family[(Math.floor(i / 32) + i * 7) % 32];

// Lay the inscriptions along an unrolled coronet. Each eighth has a pierced
// lancet, a smaller finial, two curled leaves and a cross at the summit.
export function tracery() {
  const items = [];
  const pitch = 2 * Math.PI / 8;
  function thread(offset, path, weight = 1, drift = 0) {
    for (let i = 1; i < path.length; i++) {
      const [x, y] = path[i-1], [end, top] = path[i];
      const dx = end - x, dy = top - y;
      const len = Math.hypot(dx, dy);
      const count = Math.max(1, Math.round(len / (.118 * weight)));
      for (let k = 0; k < count; k++) {
        const u = (k + .5) / count;
        items.push([offset + x + u * dx, y + u * dy, Math.atan2(dy, dx), len / count, weight, drift]);
      }
    }
  }
  for (let s = 0; s < 8; s++) {
    const arc = s * pitch;
    const line = (path, size, drift) => thread(arc, path, size, drift);
    for (const y of [0, .024, .058, .096, .134, .172, .21, .25, .284, .308]) {
      const rim = y === 0 || y === .308;
      line([[0,y],[pitch,y]], rim ? .76 : y === .134 ? 1.5 : 1, rim ? .038 : 0);
    }
    // Fine beading around the lower edge, with a pointed drop under each arch.
    for (let k = 0; k < 6; k++) {
      const x = pitch * k / 6;
      line([[x,0],[x+.033,-.031],[x+.065,-.04],[x+.097,-.031],[x+pitch/6,0]], .43);
    }
    for (const d of [-1, 1]) {
      const stroke = (p, size) => line(p.map(([x,y]) => [x*d,y]), size);
      stroke([[0,-.102],[.06,-.038],[0,.018]], .53);
      stroke([[0,.79],[.048,.845],[.102,.866],[.127,.826],[.095,.804],[.078,.824]], .52);
      stroke([[.055,.846],[.115,.919],[.067,.912],[.035,.89]], .47);
      stroke([[.175,.68],[.114,.733],[.124,.774],[.15,.757]], .46);
      stroke([[0,.29],[.13,.42],[.24,.49],[.33,.6],[pitch/2,.79]], 1.1);
      stroke([[.1,.31],[.24,.44],[.34,.55],[pitch/2,.68]], .62);
      stroke([[.29,.31],[.37,.45],[pitch/2,.57]], .86);
      stroke([[0,.36],[.106,.545],[.08,.697],[0,.91]], 1.2);
      stroke([[0,.44],[.068,.56],[0,.78]], .72);
      stroke([[0,.38],[.185,.55],[.204,.635],[.155,.68],[.118,.64],[.14,.602]], .85);
      stroke([[0,.39],[.173,.53],[.29,.61],[.294,.705],[.227,.73],[.197,.69]], .65);
      stroke([[0,.8],[.035,.981],[0,1.21]], 1.05);
      stroke([[0,.922],[.119,.985],[0,1.033]], .72);
      stroke([[0,.981],[.112,.982]], .9);
      stroke([[pitch/2,.612],[.35,.75],[pitch/2,.87]], .79);
      stroke([[.31,.751],[pitch/2,.747]], .65);
      stroke([[.067,.311],[.18,.36],[.29,.31]], .72);
      stroke([[.185,.36],[.185,.442]], .63);
      stroke([[.18,.32],[.25,.39],[.29,.316]], .52);
      stroke([[0,.517],[.035,.59],[0,.676]], .48);
    }
    line([[0,.8],[0,1.215]], .95);
    line([[pitch/2,.54],[pitch/2,.864]], .76);
    line([[0,.3],[0,.45]], 1.25);
  }
  return items;
}
