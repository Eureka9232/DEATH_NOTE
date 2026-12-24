import { smooth } from "./apple-physics";
import "./life-ending.css";

export const beginningMs = 29400;
const impactMs = 17750;
const seedEnd = impactMs + 180;
const closeScale = 1.23;
const numerals = ["XII", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI"];
const lines = [
  [21400, 24100, "You chose to be human."],
  [24100, 27100, "And to be human is to have an end."],
  [27100, beginningMs + 200, "But life goes on."],
] as const;

export const lifeStills = lines.map(([start, end]) => (start + end) / 2);

function ClockFace() {
  return <svg className="life-clock" viewBox="-400 -400 800 800" fill="currentColor">
    <g fill="none" stroke="currentColor">
      {[266, 270, 346, 356, 360, 387].map(r => <circle key={r} r={r} />)}
      <circle r="374" strokeWidth="11" pathLength="600" strokeDasharray="1 1" opacity=".46"/>
      {Array.from({ length: 60 }, (_, i) => <path key={i} transform={`rotate(${6 * i})`}
        d={i % 5 ? "M0 -346v-10" : "M0 -338v-46 M-4 -370l4 -7 4 7 -4 7Z"} />)}
    </g>
    {numerals.map((n, i) => <text key={n} textAnchor="middle" y="-286" transform={`rotate(${30 * i})`}>{n}</text>)}
    <path className="hour" fillRule="evenodd" d="M0-283L18-216 6-185 7 60 0 82-7 60-6-185-18-216ZM0-251L-8-216 0-199 8-216Z"/>
    <path className="minute" d="M0-358L9-292 4-266 4 100-4 100-4-266-9-292Z"/>
  </svg>;
}

// Each fixed drawing is uncovered from its point of attachment, in SVG units.
const growth = [
  { part: "stem", x: 600, y: 504, radius: 350, start: 17980, duration: 2420 },
  { part: "lower", x: 602, y: 394, radius: 300, start: 18960, duration: 1600 },
  { part: "middle", x: 587, y: 313, radius: 350, start: 19330, duration: 1700 },
  { part: "upper", x: 597, y: 251, radius: 280, start: 19670, duration: 1540 },
  { part: "tip", x: 612, y: 196, radius: 144, start: 19950, duration: 1490 },
];

const blooms = [
  { part: "left-bloom", x: 425, y: 468, radius: 287, start: 18100, duration: 3340 },
  { part: "right-bloom", x: 763, y: 493, radius: 287, start: 18100, duration: 3340 },
];
const reveals = [...growth, ...blooms];

export function LifeEnding() {
  return <div className="life-ending" aria-hidden="true" hidden>
    <ClockFace />
    <svg className="growth soil" viewBox="0 0 1200 680">
      <use href="/ending-sprout.svg#soil-back" />
    </svg>
    <div className="decay"><canvas /></div>
    <svg className="growth shoot" viewBox="0 0 1200 680">
      <defs>
        {reveals.map(({ part, x, y }) => (
          <radialGradient key={part} id={`growth-${part}`} gradientUnits="userSpaceOnUse" cx={x} cy={y} r="0">
            <stop offset={part === "stem" ? .93 : .79} stopColor="white" />
            <stop offset="1" stopColor="white" stopOpacity="0" />
          </radialGradient>
        ))}
        {growth.map(({ part }) => (
          <mask key={part} id={`show-${part}`} maskUnits="userSpaceOnUse" x="330" y="60" width="540" height="450">
            <rect x="330" y="60" width="540" height="450" fill={`url(#growth-${part})`} />
          </mask>
        ))}
        <mask id="show-blooms" maskUnits="userSpaceOnUse" x="160" y="270" width="880" height="360">
          {blooms.map(({ part, x }) => (
            <rect key={part} x={x - 290} y="270" width="580" height="360" fill={`url(#growth-${part})`} />
          ))}
        </mask>
      </defs>
      {growth.map(({ part }) => (
        <g key={part} mask={`url(#show-${part})`}>
          <use href={`/ending-sprout.svg#rose-${part}`} />
        </g>
      ))}
      <use href="/ending-sprout.svg#soil-front" />
      <use href="/ending-sprout.svg#garland" mask="url(#show-blooms)" />
      <g className="grains">
        {Array.from({ length: 18 }, (_, i) =>
          <path key={i} d="M-2 1L-1-2 2-1 3 1 0 2Z" fill={["#33241b", "#79523a", "#523b2c"][i % 3]} />)}
      </g>
    </svg>
    <div className="life-lines">{lines.map(([, , line]) => <span key={line}>{line}</span>)}</div>
  </div>;
}

function createGrowth(scene: HTMLElement) {
  const shoot = scene.querySelector<SVGSVGElement>(".shoot")!;
  const masks = reveals.map(({ part, ...timing }) => ({
    ...timing, gradient: shoot.querySelector<SVGRadialGradientElement>(`#growth-${part}`)!,
  }));
  const grains = shoot.querySelectorAll<SVGPathElement>(".grains path");
  return (ms: number) => {
    const at = (start: number, duration: number) => smooth((ms - start) / duration);
    const pull = at(21440, 3460);
    scene.style.setProperty("--camera", String(closeScale + (1 - closeScale) * pull));
    scene.style.setProperty("--soil", String(at(15400, 1140)));
    const hit = ms - impactMs;
    grains.forEach((grain, i) => {
      const t = (hit + 48 - (i % 4) * 16) / (310 + (i * 73) % 220);
      if (t <= 0 || t >= 1) {
        grain.style.display = "none";
        return;
      }
      grain.style.display = "";
      const side = i % 2 ? 1 : -1;
      const x = 600 + side * (14 + t * (26 + (i * 31) % 68));
      const y = 493 + 14 * t - (15 + (i * 19) % 31) * 4 * t * (1 - t);
      grain.setAttribute("transform", `translate(${x} ${y}) rotate(${side * 410 * t}) scale(${(.5 + i % 5 * .21) * (1 - smooth((t - .72) / .28))})`);
    });

    for (const { gradient, radius, start, duration } of masks) {
      const r = String(radius * at(start, duration));
      if (gradient.getAttribute("r") !== r) gradient.setAttribute("r", r);
    }
  };
}

export function createLifeEnding(credits: HTMLElement, signal: AbortSignal) {
  const scene = credits.querySelector<HTMLElement>(".life-ending")!;
  const clock = scene.querySelector<SVGSVGElement>(".life-clock")!;
  const hour = clock.querySelector(".hour")!, minute = clock.querySelector(".minute")!;
  const fruit = scene.querySelector<HTMLElement>(".decay")!;
  const canvas = fruit.querySelector("canvas")!;
  type Decay = Awaited<ReturnType<typeof import("./apple-decay").makeDecay>>;
  let viewer: Decay | undefined;
  let loading = false;
  async function prepareFruit() {
    loading = true;
    try {
      const { makeDecay } = await import("./apple-decay");
      if (signal.aborted) return;
      const model = await makeDecay(canvas);
      if (signal.aborted) return model.dispose();
      viewer = model;
      viewer.draw(0, 0, 0);
      fruit.dataset.ready = "";
    } catch (error) {
      console.warn("Apple decay unavailable", error);
    }
  }
  signal.addEventListener("abort", () => viewer?.dispose(), { once: true });
  const growSprout = createGrowth(scene);
  const text = scene.querySelectorAll<HTMLElement>(".life-lines span");

  // Sample the story clock directly so a reload restores the pose, including the hands.
  return function draw(ms: number, reduced: boolean) {
    const ramp = (start: number, duration: number) => smooth((ms - start) / duration);
    if (!loading && ms < seedEnd && !reduced) void prepareFruit();
    if (ms >= seedEnd && viewer) {
      viewer.dispose();
      viewer = undefined;
      loading = false;
      delete fruit.dataset.ready;
    }
    const flowers = ramp(beginningMs, 1850);
    credits.style.setProperty("--paper-light", String(ramp(3200, 1950)));
    credits.style.setProperty("--flowers", String(flowers));
    scene.hidden = ms < 2250 || flowers === 1;
    if (scene.hidden) return;
    // One linear clock from the first visible skin to the seed close-up.
    const time = Math.min(1, Math.max(0, (ms - 2400) / 14550));
    clock.style.opacity = String(.23 * ramp(4450, 1150) * (1 - ramp(15800, 900)));
    minute.setAttribute("transform", `rotate(${-110 + 12 * 360 * time})`);
    hour.setAttribute("transform", `rotate(${122 + 360 * time})`);

    growSprout(ms);
    fruit.hidden = ms >= seedEnd;
    if (!fruit.hidden) {
      const drop = Math.max(0, (ms - impactMs + 800) / 800);
      const stage = time * 6;
      const landing = stage > 5.27;
      fruit.toggleAttribute("data-landing", landing);
      const unit = landing ? scene.querySelector<SVGSVGElement>(".shoot")!.getBoundingClientRect().width / 1200 : 0;
      if (!viewer && landing) fruit.style.setProperty("--seed-y", (255 * drop * drop - 110) * unit + "px");
      fruit.style.opacity = String(ramp(2400, 1380));
      viewer?.draw(stage, 3.7 * time, drop, unit);
    }
    text.forEach((line, i) => {
      const [start, end] = lines[i];
      const enter = ramp(start, 610), exit = ramp(end - 510, 510);
      line.style.opacity = String(reduced ? Number(ms >= start && ms < end) : enter - exit);
      line.style.transform = reduced ? "" : `translateY(${(1 - enter - exit) * .34}em)`;
    });
  };
}
