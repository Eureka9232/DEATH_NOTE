import "./finale.css";
import { acceptanceClock, acceptanceTime } from "./acceptance-time";
import { hoverSound, soundPan } from "./sound";
import { AscensionText, ascension, createAscensionText, createFlatAscension, lastNameMs, rosesMs, yesStills } from "./ascension";
import { beginningMs, createLifeEnding, LifeEnding } from "./life-ending";
import { PrintGallery, createPrintGallery } from "./print-gallery";
import { createGlass, glassMs, splitAt } from "./glass";
import { createDuelSmoke } from "./duel-smoke";
import { createPaperTear } from "./paper-tear";
import { smooth } from "./apple-physics";
import type { StoryProgress } from "./story-progress";

const questions = [
  ["What is justice?", "Punish those who escape the law.", "Prove guilt before passing judgment."],
  ["Can fear create peace?", "One example can stop a thousand crimes.", "Silence under threat is not peace."],
  ["Who has the right to judge?", "Someone must do what the courts cannot.", "No one should be beyond the law."],
  ["Can a murderer become a god?", "A new world needs someone to rule it.", "A killer is still a killer."],
];
const conflictStart = 7;
export const choiceStep = conflictStart + questions.length;
const tearMs = 1850, landingMs = 1640;
const revealMs = 3350, writingMs = 8500;
const eyesClosedMs = 9750;
export const acceptMs = acceptanceTime(rosesMs + revealMs), declineMs = beginningMs + revealMs;
export const acceptStills = [...yesStills.map(acceptanceTime), acceptMs];
export const finaleDurations = [3250, ...questions.slice(1).map(() => 1160), tearMs + landingMs, acceptMs, glassMs, 920, 920];
// Time in milliseconds on the last inscription. Positive offsets move the book down
// as the viewer lifts their head. The exhale takes longer than the inhale.
const breathing = [
  [1900, 0], [2980, .011], [4410, -.011], [5490, .019],
  [6860, -.017], [7780, .016], [eyesClosedMs, -.023],
] as const;
const vision = [
  [4650, 0], [5580, .42], [6340, .11],
  [7370, .68], [8050, .32], [eyesClosedMs, 1],
] as const;

function sampleCurve(keys: readonly (readonly [number, number])[], ms: number) {
  for (let i = 1; i < keys.length; i++) {
    const [end, to] = keys[i];
    if (ms > end) continue;
    const [start, from] = keys[i - 1];
    return from + (to - from) * smooth((ms - start) / (end - start));
  }
  return keys[keys.length - 1][1];
}

export function isConflictStep(stage: number) {
  return stage >= conflictStart && stage <= choiceStep - 1;
}

export const finaleLabels = [...questions.map(([question]) => question), "The Verdict", "The End", "Credits — Eureka", "Credits — Mr Enstab", "3D Prints"];

export function Finale({ name, restart }: { name?: string; restart: () => void }) {
  return <div className="finale" hidden>
    <section className="verdict" hidden>
      <div className="book-shadow" aria-hidden="true" />
      <div className="book-aura" aria-hidden="true" />
      <div className="verdict-scene" inert>
        <h3>If the Death Note<br />belonged to you,<br /><strong>would you use it?</strong></h3>
        <div className="decision">
          <button type="button" data-choice="yes" aria-label="Take" />
          <button type="button" data-choice="no" aria-label="Go away" />
          <span className="choice-hint" aria-hidden="true" hidden />
        </div>
      </div>
      <div className="ending-fallback" hidden>
        <div className="signature">{name || "You"}</div>
      </div>
      <div className="blackout" aria-hidden="true"><span /></div>
      <AscensionText />
      <div className="credits">
        <div className="roses" role="img" aria-label="The Death Note among blue roses and green leaves"><canvas /></div>
        <LifeEnding />
        <h3>The End</h3>
        <button type="button" data-authors aria-label="Start again — reveal credits">Start again</button>
      </div>
      <section className="authors" aria-label="Credits" hidden>
        <div className="authors-content" tabIndex={-1}>
          <h3>Credits</h3>
          <div className="author author-dev">
            <span>Lead developer</span>
            <strong>Eureka</strong>
            <a href="https://github.com/Eureka9232" target="_blank" rel="noopener noreferrer" aria-label="Eureka9232 on GitHub">
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 .7a11.6 11.6 0 0 0-3.67 22.6c.58.1.79-.25.79-.56v-2.17c-3.23.7-3.9-1.37-3.9-1.37-.53-1.34-1.3-1.7-1.3-1.7-1.05-.72.08-.71.08-.71 1.17.08 1.78 1.2 1.78 1.2 1.04 1.78 2.73 1.26 3.4.96.1-.75.4-1.26.73-1.55-2.58-.3-5.29-1.29-5.29-5.74 0-1.27.46-2.31 1.2-3.12-.11-.3-.51-1.48.12-3.08 0 0 .98-.32 3.2 1.19a11 11 0 0 1 5.82 0c2.22-1.51 3.2-1.19 3.2-1.19.63 1.6.23 2.78.12 3.08.74.81 1.2 1.85 1.2 3.12 0 4.46-2.72 5.44-5.3 5.74.42.36.79 1.06.79 2.14v3.2c0 .31.21.67.8.56A11.6 11.6 0 0 0 12 .7Z"/>
              </svg>
              Eureka9232
            </a>
          </div>
          <div className="author author-print">
            <span>3D Printing Support</span>
            <strong>Mr Enstab</strong>
            <button type="button" data-prints>
              <svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" fill="none">
                <path d="m12 1 9.5 5.5v11L12 23l-9.5-5.5v-11zM2.5 6.5 12 12l9.5-5.5M12 12v11" />
              </svg>
              View models
            </button>
          </div>
          <button type="button" className="credits-restart" onClick={restart} hidden>Restart story</button>
          <div className="tools-used">Next.js <i /> React <i /> TypeScript <i /> Three.js</div>
        </div>
        <PrintGallery restart={restart} />
      </section>
      <canvas className="glass" aria-hidden="true" hidden />
    </section>
    <section className="conflict" hidden>
      <div className="power-bg" aria-hidden="true"><div className="duel-art" /></div>
      <div className="law-bg" aria-hidden="true"><div className="duel-art" /></div>
      <canvas className="duel-smoke" hidden aria-hidden="true" />
      <canvas className="paper-rim" hidden aria-hidden="true" />
      {["Light", "L"].map((person, i) => (
        <div key={person} className={i ? "law" : "power"}>
          <h3>{person}</h3>
          <div className="still-card" />
          <div className="justice">Justice<span>through {i ? "law" : "power"}</span></div>
          <div className="argument" />
        </div>
      ))}
      <div className="dilemma">
        <span className="question-left" />
        <span className="question-right" aria-hidden="true" />
      </div>
    </section>
  </div>;
}

const glyphs = "acdefhklmnorstuvxyz";

function createLetterRun(node: HTMLElement, column: number, lines = questions) {
  let index = -1;
  const letters: HTMLElement[] = [];
  return (question: number, amount: number) => {
    if (question !== index) {
      index = question;
      letters.length = 0;
      const text = lines[question][column];
      const line = document.createElement("span");
      line.setAttribute("aria-hidden", "true");
      for (const char of text) {
        if (char === " ") {
          line.append(" ");
          continue;
        }
        const letter = document.createElement("span");
        letter.textContent = char;
        letters.push(letter);
        line.append(letter);
      }
      node.replaceChildren(line);
      if (!node.hasAttribute("aria-hidden")) {
        const spoken = document.createElement("span");
        spoken.className = "spoken-line";
        spoken.textContent = text;
        node.append(spoken);
      }
    }
    const trail = Math.max(3, Math.round(letters.length * .16));
    const head = amount * (letters.length + trail);
    const tick = Math.floor(amount * 17);
    for (let i = 0; i < letters.length; i++) {
      const letter = letters[i];
      if (i + trail < head) {
        if (letter.hasAttribute("data-glyph")) letter.removeAttribute("data-glyph");
      } else {
        const glyph = i < head ? glyphs[(tick * 7 + i * 11 + question) % glyphs.length] : "";
        if (letter.dataset.glyph !== glyph) letter.dataset.glyph = glyph;
      }
    }
  };
}

function bindDecision(scene: HTMLElement, reduced: MediaQueryList, signal: AbortSignal) {
  const hint = scene.querySelector<HTMLElement>(".choice-hint")!;
  const write = createLetterRun(hint, 0, [["Take"], ["Go away"]]);
  let active = "", frame = 0;

  function clear() {
    cancelAnimationFrame(frame);
    active = "";
    hint.hidden = true;
    scene.removeAttribute("data-take");
    scene.removeAttribute("data-away");
  }

  function show(target: EventTarget | null, pointer?: PointerEvent) {
    if (scene.inert || !(target instanceof HTMLButtonElement) || !target.dataset.choice) return;
    hint.classList.toggle("keyboard", !pointer);
    if (pointer) {
      const x = pointer.clientX, y = pointer.clientY;
      const dx = x > innerWidth - 160 ? "calc(-100% - 18px)" : "18px";
      const dy = y > innerHeight - 76 ? "calc(-100% - 14px)" : "16px";
      hint.style.transform = `translate3d(calc(${x}px + ${dx}), calc(${y}px + ${dy}), 0)`;
    } else {
      hint.style.transform = "";
    }
    if (active === target.dataset.choice) return;
    active = target.dataset.choice;
    scene.toggleAttribute("data-take", active === "yes");
    scene.toggleAttribute("data-away", active === "no");
    hint.hidden = false;
    cancelAnimationFrame(frame);
    const start = performance.now();
    function tick() {
      const progress = reduced.matches ? 1 : Math.min(1, (performance.now() - start) / 340);
      write(active === "yes" ? 0 : 1, progress);
      if (progress < 1) frame = requestAnimationFrame(tick);
    }
    tick();
  }

  function follow(event: PointerEvent) {
    if (event.pointerType !== "touch") show(event.target, event);
  }
  scene.addEventListener("pointerover", follow, { signal });
  scene.addEventListener("pointermove", follow, { signal });
  scene.addEventListener("pointerleave", clear, { signal });
  scene.addEventListener("focusin", event => {
    if (event.target instanceof Element && event.target.matches(":focus-visible")) show(event.target);
  }, { signal });
  scene.addEventListener("focusout", clear, { signal });
  signal.addEventListener("abort", clear, { once: true });
  return clear;
}

export function createFinale(
  host: HTMLElement, verdict: StoryProgress["verdict"], signal: AbortSignal, redraw: () => void,
) {
  const get = (selector: string) => host.querySelector<HTMLElement>(selector)!;
  const root = get(".finale"), duel = get(".conflict"), choice = get(".verdict");
  const drawPaper = createPaperTear(duel);
  const smoke = createDuelSmoke(duel.querySelector<HTMLCanvasElement>(".duel-smoke")!, signal);
  const prompts = [
    createLetterRun(get(".question-left"), 0), createLetterRun(get(".question-right"), 0),
  ];
  const argumentsBySide = [
    createLetterRun(get(".power .argument"), 1), createLetterRun(get(".law .argument"), 2),
  ];
  const decision = get(".verdict-scene"), shadow = get(".book-shadow");
  const signature = get(".signature"), eyelids = get(".blackout");
  const credits = get(".credits"), heading = get(".credits h3"), revealButton = get(".credits button");
  const life = createLifeEnding(credits, signal);
  const drawWords = createAscensionText(choice);
  let flat: ReturnType<typeof createFlatAscension> | undefined;
  let returning = false;
  const authors = get(".authors");
  const people = get(".authors-content");
  const creditsRestart = get(".credits-restart");
  const developer = get(".author-dev"), printer = get(".author-print"), tools = get(".tools-used");
  const showPrints = createPrintGallery(get(".print-gallery"), signal);
  const glass = createGlass(credits, host.querySelector<HTMLCanvasElement>(".glass")!);
  const name = signature.textContent || "You";
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const hideHint = bindDecision(decision, reduced, signal);
  let stage = 0, bias = 0, target = 0, frame = 0, last = 0;

  let preparingTear = false;
  const cards = [".power", ".law"].map(selector => ({
    still: get(selector + " .still-card"),
    zoom: 0, pitch: 0, yaw: 0, hovered: false, x: 0, y: 0,
  }));

  function trackCards(side = 0, event?: PointerEvent) {
    // Use the same fixed halves as the background, even as the divider moves.
    const y = event ? event.clientY / innerHeight - .38 : 0;
    for (const [i, card] of cards.entries()) {
      card.hovered = side === (i === 0 ? 1 : -1);
      card.x = card.hovered && event ? (event.clientX / innerWidth * 2 - i - .5) * .28 : 0;
      card.y = card.hovered ? y / (y < 0 ? .38 : .62) * .12 : 0;
    }
  }

  function moveCards(ms: number) {
    let moving = false, changed = false;
    function damp(value: number, goal: number, rate: number) {
      if (value === goal) return goal;
      changed = true;
      const speed = preparingTear ? 22 : rate;
      const next = goal + (value - goal) * Math.exp(-ms * speed / 1000);
      if (reduced.matches || Math.abs(next - goal) < .0005) return goal;
      moving = true;
      return next;
    }
    for (const card of cards) {
      card.zoom = damp(card.zoom, Number(card.hovered), card.hovered ? 13 : 10);
      card.yaw = damp(card.yaw, reduced.matches ? 0 : card.x, card.hovered ? 16 : 9);
      card.pitch = damp(card.pitch, reduced.matches ? 0 : card.y, card.hovered ? 16 : 9);
      if (changed) card.still.style.transform = `perspective(1000px) rotateX(${card.pitch}rad) rotateY(${card.yaw}rad) scale(${1 + card.zoom * .316})`;
    }
    if (changed) redraw();
    return moving;
  }

  // Rasterize the SVG once at display density before the fade. Drawing the
  // nested petals and filters during the first visible frame stalls Chrome.
  const art = host.querySelector<HTMLCanvasElement>(".roses canvas")!;
  const illustration = new Image();
  let painted = "";
  function setArt(light: boolean) {
    const source = light ? "/ending-sprout.svg" : "/ending-roses.svg";
    if (illustration.getAttribute("src") === source) return;
    credits.toggleAttribute("data-life", light);
    heading.textContent = light ? "The Beginning" : "The End";
    art.parentElement!.setAttribute("aria-label", light
      ? "A young rose shoot among white roses" : "The Death Note among blue roses and green leaves");
    illustration.src = source;
  }
  const prepareArt = () => {
    const box = art.getBoundingClientRect();
    if (!box.width || !illustration.complete || !illustration.naturalWidth) return;
    const width = Math.round(box.width * devicePixelRatio);
    const height = Math.round(box.height * devicePixelRatio);
    if (art.width === width && art.height === height && painted === illustration.src) return;
    const ctx = art.getContext("2d", { willReadFrequently: true });
    if (!ctx) {
      art.style.background = `url("${illustration.src}") center / contain no-repeat`;
      return;
    }
    art.width = width;
    art.height = height;
    ctx.drawImage(illustration, 0, 0, width, height);
    painted = illustration.src;
  };
  const artObserver = new ResizeObserver(prepareArt);
  illustration.onload = prepareArt;
  artObserver.observe(art);
  signal.addEventListener("abort", () => {
    illustration.onload = null;
    artObserver.disconnect();
  }, { once: true });

  function setBalance(value: number) {
    duel.style.setProperty("--balance", String(value));
    smoke(reduced.matches ? 0 : value);
  }

  reduced.addEventListener("change", () => setBalance(isConflictStep(stage) ? bias : 0), { signal });

  function follow(now: number, settled?: () => void) {
    frame = 0;
    const dt = Math.max(0, now - last) / 110;
    last = now;
    const delta = target - bias;
    const distance = Math.abs(delta);
    // Keep the hover curve, but finish the last pixels before the tear
    // at a steady speed instead of waiting for a subpixel exponential tail.
    const step = Math.max(distance * (1 - Math.exp(-dt)), preparingTear ? .08 * dt : 0);
    bias = reduced.matches || distance - step < .0005 ? target : bias + Math.sign(delta) * step;
    setBalance(bias);
    const moving = moveCards(dt * 110);
    if (bias === target && !moving) settled?.();
    else frame = requestAnimationFrame(time => follow(time, settled));
  }

  function aim(next: number, event?: PointerEvent) {
    if (preparingTear || !isConflictStep(stage)) return;
    trackCards(next, event);
    if (target !== next) {
      soundPan(-next * .38);
      if (next) hoverSound(-next * .6, next > 0 ? .75 : 1.12);
      target = next;
    }
    if (!frame) {
      last = performance.now();
      frame = requestAnimationFrame(follow);
    }
  }

  // Keep hover locked through the zero-time frame of the tear.
  function prepareTear(next: number) {
    if (next !== choiceStep || stage !== choiceStep - 1 || preparingTear) return;
    soundPan(0);
    preparingTear = true;
    cancelAnimationFrame(frame);
    frame = target = 0;
    trackCards();
    if (!bias && !cards.some(card => card.zoom)) return;
    last = performance.now();
    return new Promise<void>(resolve => follow(last, resolve));
  }

  function center() { aim(0); }
  window.addEventListener("pointermove", event => {
    if (!isConflictStep(stage) || !event.isPrimary) return;
    if (event.pointerType === "touch") return center();
    // Hit-test against the fixed midpoint, independent of the animated divider.
    const x = event.clientX / innerWidth - .5;
    aim(Math.abs(x) < .025 ? 0 : -Math.sign(x), event);
  }, { signal });
  document.documentElement.addEventListener("pointerleave", center, { signal });
  window.addEventListener("blur", center, { signal });
  signal.addEventListener("abort", () => cancelAnimationFrame(frame), { once: true });

  function showChoice(scene: number, landing: number, fallback: boolean) {
    const progress = Math.min(1, scene);
    const shatter = Math.min(1, Math.max(0, scene - 1));
    const contributor = Math.min(1, Math.max(0, scene - 2));
    const gallery = Math.max(0, scene - 3);
    const yes = verdict === "yes" && !returning;
    const declined = verdict === "no";
    setArt(declined);
    const elapsed = yes ? acceptanceClock(progress * acceptMs) : progress * declineMs;
    const ascent = yes ? ascension(elapsed) : undefined;
    const last = yes ? Math.max(0, elapsed - lastNameMs + 2050) : 0;
    const t = Math.min(1, elapsed / (yes ? writingMs : 4500));
    drawWords(yes ? elapsed : 0, reduced.matches);
    choice.style.setProperty("--night", String(ascent?.darkness ?? 0));
    const retreat = declined && !returning ? smooth((elapsed - 200) / 2250) : 0;
    if (declined) life(returning ? declineMs : elapsed, reduced.matches);
    const open = yes ? smooth((t - .045) / .225) : 0;
    const written = yes ? Math.min(1, Math.max(0, (last / writingMs - .27) / .31)) : 0;
    const breath = yes && !reduced.matches ? sampleCurve(breathing, last) : 0;
    const close = yes ? (reduced.matches ? Number(last >= eyesClosedMs) : sampleCurve(vision, last))
      : returning ? smooth(progress / .48) : smooth((elapsed - 630) / 1680);
    const reveal = returning ? smooth((progress - .48) / .52)
      : (elapsed - (yes ? rosesMs : beginningMs)) / revealMs;
    const impact = Math.min(1, landing / .61);
    const settle = Math.max(0, (landing - .61) / .39);
    const rebound = .035 * Math.sin(Math.PI * settle) * (1 - settle) ** 3;
    const lift = reduced.matches ? 0 : 1 - impact * (.52 + .48 * impact) + rebound;
    decision.inert = stage !== choiceStep;
    decision.style.opacity = String(smooth((landing - .54) / .46) * (1 - smooth(t / .095)));
    shadow.style.opacity = String((1 - lift) ** 2 * (1 - smooth(t / .12)));
    shadow.style.transform = `translate(-50%, -50%) perspective(169dvh) rotateX(22deg) scale(${1 + lift * .68})`;
    choice.style.setProperty("--lift", String(lift));
    choice.style.setProperty("--open", String(open));
    if (fallback) {
      if (ascent) flat ??= createFlatAscension(choice);
      flat?.(ascent);
      get(".ending-fallback").style.scale = String(1 - retreat * .85);
      get(".ending-fallback").style.rotate = `${-28 * retreat}deg`;
      choice.style.setProperty("--breath", breath * 100 + "dvh");
      signature.style.clipPath = `inset(0 ${100 * (1 - written)}% 0 0)`;
    }

    // Keep the name legible through the two dips before the lids close.
    eyelids.style.opacity = String(yes ? smooth((last / writingMs - .34) / .23) : close);
    eyelids.style.setProperty("--dim", String(yes ? close : 1));
    eyelids.style.setProperty("--lid", close ** 2 * 51 + "%");
    const title = smooth((reveal - .12) / .76);
    const cover = returning ? reveal : declined ? smooth((elapsed - 2300) / 200) : smooth(reveal / .81);
    credits.style.opacity = String(shatter >= splitAt ? 0 : cover);
    heading.style.setProperty("--title", String(title));
    credits.inert = scene !== 1;
    credits.setAttribute("aria-hidden", String(credits.inert));
    revealButton.style.opacity = String(smooth((reveal - .74) / .26));
    authors.hidden = progress < 1;
    authors.inert = shatter < 1;
    people.inert = gallery > 0 || (contributor > 0 && contributor < 1);
    people.hidden = gallery === 1;
    developer.hidden = tools.hidden = contributor === 1;
    printer.hidden = contributor === 0;
    creditsRestart.hidden = scene !== 3;
    people.style.setProperty("--contributor", String(contributor));
    authors.style.setProperty("--reveal", String(smooth((shatter - splitAt) * glassMs / 1050)));
    authors.style.setProperty("--gallery", String(gallery));
    showPrints(gallery, scene >= 3);
    glass(shatter, scene === 1 && !reduced.matches);
    return { name, written, open, lift, t, yes, close, breath, retreat, ascent };
  }

  function draw(value: number, fallback: boolean) {
    if (!isConflictStep(value)) {
      if (isConflictStep(stage)) {
        trackCards();
        for (const card of cards) {
          card.zoom = card.pitch = card.yaw = 0;
          card.still.style.transform = "";
        }
      }
      preparingTear = false;
      cancelAnimationFrame(frame);
      frame = 0;
      if (value <= conflictStart - 1 || value >= choiceStep) bias = target = 0;
      else target = bias;
    }
    if (stage === choiceStep && value !== choiceStep) hideHint();
    stage = value;
    root.hidden = value <= 6;
    if (value < choiceStep) { glass(0); showPrints(0, false); }
    if (root.hidden) {
      smoke(0);
      return null;
    }
    const progress = Math.min(1, value - 6);
    const elapsed = (value - choiceStep + 1) * (tearMs + landingMs);
    const tear = Math.max(0, Math.min(1, elapsed / tearMs));
    const landing = Math.max(0, Math.min(1, (elapsed - tearMs) / landingMs));
    duel.hidden = tear === 1;
    // Prepare the scene behind the last opaque comparison, before tearing.
    choice.hidden = value < choiceStep - 1;
    const ending = choice.hidden ? null : showChoice(Math.max(0, value - choiceStep), landing, fallback);
    const paper = drawPaper(tear);
    const entrance = smooth((progress - .42) / .5);
    setBalance(bias * entrance);
    if (duel.hidden && ending) return { ending };

    duel.classList.toggle("no-webgl", fallback);
    duel.style.opacity = String(entrance);
    duel.inert = !isConflictStep(value);

    const q = Math.max(0, Math.min(questions.length - 1, value - conflictStart));
    const index = Math.round(q);
    const amount = (1 - Math.abs(q - index) * 2) * smooth((progress - .68) / .32);
    const question = amount * (1 - smooth(tear / .185));
    for (const write of prompts) write(index, question);
    for (const write of argumentsBySide) write(index, amount);
    return { progress, paper, cards };
  }
  return { draw, prepareTear, choose(value: StoryProgress["verdict"], back = false) {
    verdict = value;
    returning = back;
  } };
}
