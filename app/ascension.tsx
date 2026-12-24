import { alias, tracery } from "./coronet";
import { drawRegister, layoutRegister, writingDuration, writingStart } from "./register";
import { smooth } from "./apple-physics";

// Scene times before stretching the page turns.
export const lastNameMs = 22100;
export const epitaphMs = 30100;
export const rosesMs = 33100;
export const yesStills = [5310, 7160, 8235, 9305, 10445, 15700, 19250, 25300, 31500];
// Successive leaves release faster than they can land. The final group
// crosses the spine together, with a gap of roughly one tenth of a turn.
export const pageStarts = [6500, 7400, 7930, 8290, 8550, 8750, 8910, 9040,
  9150, 9245, 9330, 9410, 9485, 9555, 9620, 9680];

const declarations = [
  [6620, 7700, "Justice."],
  [7700, 8770, "Order."],
  [8770, 9840, "Peace."],
  [9840, 11050, "Power."],
] as const;

export function ascension(ms: number) {
  const ease = (start: number, end: number) => smooth((ms - start) / (end - start));
  const away = ease(10100, 14600) - ease(18000, 21650);
  const read = ease(1850, 3410) - ease(5250, 6980) + ease(lastNameMs, lastNameMs + 2630);
  const fan = ease(7120, 9410) * (1 - ease(9740, 11050));
  const leaves = pageStarts.map((start, i) => {
    const duration = 870 + 200 * Math.exp(-i * .4);
    const turn = ease(start, start + duration);
    const back = 19850 + (pageStarts.length - 1 - i) * 104;
    return turn * (1 - ease(back, back + 540));
  });
  return {
    ms, away, read, fan, leaves, turns: leaves.reduce((a, b) => a + b, 0),
    ink: 1 - ease(10700, 13100) + ease(18700, 20800) - ease(20900, 21950),
    darkness: ease(9700, 13300) - ease(19450, 22100),
    crown: ms > 10300 && ms < 21100,
  };
}

// A still projection of the same lettering when no WebGL context is available.
export function createFlatAscension(host: HTMLElement) {
  const sheet = host.querySelector<HTMLElement>(".ending-fallback")!;
  const ledger = document.createElement("canvas");
  ledger.width = 512;
  ledger.height = 720;
  const pen = ledger.getContext("2d")!;
  ledger.className = "flat-ledger";
  sheet.prepend(ledger);
  const crown = document.createElement("canvas");
  crown.className = "flat-crown";
  crown.width = 1600;
  crown.height = 1000;
  host.append(crown);
  const ctx = crown.getContext("2d")!;
  ctx.textAlign = "center";
  ctx.font = "28px Hand, serif";
  tracery().forEach(([angle, height, tilt, width, weight], i) => {
    const depth = Math.cos(angle);
    ctx.save();
    ctx.translate(800 + Math.sin(angle) * (630 + height * 140), 865 - height * 675 + depth * 65);
    ctx.scale(Math.max(.22, Math.abs(depth)), weight);
    ctx.rotate(tilt + (Math.cos(tilt) < 0 ? Math.PI : 0));
    ctx.fillStyle = depth < 0 ? "#70162077" : "#ed2937";
    ctx.fillText(alias(i % 128), 0, 0, width * 680);
    ctx.restore();
  });
  let previous = -1, previousTime = -1;
  let entries: ReturnType<typeof layoutRegister>;
  return (state?: ReturnType<typeof ascension>) => {
    const ms = state?.ms ?? 0;
    const page = Math.round(state?.turns ?? 0);
    const elapsed = Math.min(writingDuration, Math.max(0, ms - writingStart));
    if (previous !== page || previousTime !== elapsed) {
      if (previous !== page) entries = layoutRegister(pen, page * 2);
      pen.clearRect(0, 0, ledger.width, ledger.height);
      drawRegister(pen, entries, elapsed);
      previous = page;
      previousTime = elapsed;
    }
    ledger.style.opacity = String(state?.ink ?? 0);
    sheet.style.opacity = String(1 - (state?.darkness ?? 0));
    crown.hidden = !state?.crown;
    crown.style.opacity = String(state?.darkness ?? 0);
  };
}

export function AscensionText() {
  return <>
    <div className="declarations" hidden>
      {declarations.map(([, , word]) => <span key={word}>{word}</span>)}
    </div>
    <div className="god-claim" hidden>I am the God of the new world.</div>
    <div className="god-epitaph" hidden>Even gods must die.</div>
  </>;
}

export function createAscensionText(host: HTMLElement) {
  const words = host.querySelector<HTMLElement>(".declarations")!;
  const labels = words.querySelectorAll("span");
  const claim = host.querySelector<HTMLElement>(".god-claim")!;
  const epitaph = host.querySelector<HTMLElement>(".god-epitaph")!;
  return (ms: number, reduced: boolean) => {
    const reveal = (el: HTMLElement, start: number, end: number, fade: number) => {
      el.hidden = ms < start || ms >= end;
      if (el.hidden) return;
      const t = (ms - start) / (end - start);
      el.style.opacity = reduced ? "1" : String(smooth((ms - start) / fade) * smooth((end - ms) / fade));
      el.style.transform = reduced ? "" : `translateY(${.1 - .2 * t}em) scale(${.96 + .08 * t})`;
    };
    const first = declarations[0][0], last = declarations[declarations.length - 1][1];
    words.hidden = ms < first || ms >= last;
    if (!words.hidden) {
      words.style.opacity = reduced ? "1" : String(smooth(Math.min(ms - first, last - ms) / 240));
      declarations.forEach(([start, end], i) => reveal(labels[i], start, end, 165));
    }
    reveal(claim, 14100, 18500, 780);
    reveal(epitaph, epitaphMs, rosesMs, 820);
  };
}
