import "./story-nav.css";
import { scorePosition, scoreTransition } from "./story-score";
import { releaseSounds } from "./sound";
import { acceptStills, declineMs, Finale } from "./finale";
import { lifeStills } from "./life-ending";
import NextImage from "next/image";
import { freeFall, inkDuration, smooth } from "./apple-physics";
import { createNotebookStory, notebookDurations } from "./notebook-story";
import { createPlayback } from "./story-playback";
import { saveProgress, type StoryProgress } from "./story-progress";
import { useId, useLayoutEffect, useRef } from "react";

const captions = ["What is God?", "the Price of Justice.", "the Price of Sin.", "Who Was on God’s Side?", "No One Knows."];
// Figma centres in the 1918 × 1079 artboards, then camera yaw, pitch and GLB mesh.
const poses = [
  [33.66, 0, -1.72, .07, 0],
  [33.66, 57.05, -.24, .4, 0],
  [63.0, 39.25, -.24, .4, 1],
  [50, 50, -2.35, .27, 2],
  [36.2, 66.59, 1.62 - Math.PI*2, .2, 3],
  [50, 50, -.56, .13, 4],
];
const ease = (n: number) => 1 - (1 - Math.max(0, Math.min(1,n))) ** 3;
const mix = (a:number,b:number,t:number) => a+(b-a)*t;
const appleDuration = 1430;
const impactLead = .22;
const blackoutStep = poses.length;
const galleryStep = blackoutStep + notebookDurations.length;
const printCreditStep = galleryStep - 1;
const authorsStep = printCreditStep - 1;
const finalStep = authorsStep - 1;
const sections = [
  [0, "Start"], [1, "The Apple"], [blackoutStep + 1, "Chapter I"],
  [blackoutStep + 2, "The Rules"], [blackoutStep + 5, "The Card"],
  [blackoutStep + 6, "The Archive"], [blackoutStep + 7, "Justice"],
  [finalStep - 1, "The Verdict"],
] as const;
type Renderer = Awaited<ReturnType<typeof import("./apple-renderer").makeApple>>;

// The canvas survives the switch from name entry to the story. Compile the
// apple's shader and upload the first mesh before the first wheel gesture.
export function createAppleLoader() {
  async function prepare() {
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    const { makeApple } = await import("./apple-renderer");
    const view = await makeApple(canvas);
    view.draw(0, poses[0][2], poses[0][3]);
    return { canvas, view };
  }
  let task: Promise<Awaited<ReturnType<typeof prepare>> | undefined> | undefined;
  return {
    load() {
      return task ??= prepare().catch(error => {
        console.warn("Apple WebGL fallback", error);
        for (let i = 0; i < 5; i++) new Image().src = '/3d/apple-' + i + '.webp';
        return undefined;
      });
    },
    dispose() {
      task?.then(result => result?.view.dispose());
      task = undefined;
    },
  };
}

export default function AppleStory({ apple, resume, name, restart }: {
  apple: ReturnType<typeof createAppleLoader>; resume?: StoryProgress; name?: string; restart: () => void;
}) {
  const filterId = useId();
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const layer = root.current!;
    const main = layer.closest("main")!;
    const shell = layer.querySelector<HTMLElement>(".fruit")!;
    const paper = main.querySelector<HTMLElement>(".paper")!;
    const blurFilter = layer.querySelector<SVGFEGaussianBlurElement>("feGaussianBlur")!;
    const backdrop = layer.querySelector<HTMLCanvasElement>(".descent")!;
    const shadow = layer.querySelector<HTMLElement>(".apple-shadow")!;
    let verdict = resume?.verdict;
    const gallery = layer.querySelector<HTMLElement>(".print-gallery")!;
    gallery.dataset.index = String(resume?.print ?? 0);
    gallery.dataset.seen = String(resume?.seenPrints ?? 0);
    const notebook = createNotebookStory(layer.querySelector<HTMLElement>(".notebook")!, shadow, verdict);
    const fallArea = layer.querySelector<HTMLElement>(".fall-area")!;
    let descent: Awaited<ReturnType<typeof import("./descent").makeDescent>> | undefined;
    let canvas: HTMLCanvasElement | undefined;
    const lines = layer.querySelectorAll<HTMLElement>("p");
    const prompt = main.querySelector<HTMLElement>(".end")!;
    const promptWindow = main.querySelector<HTMLElement>(".prompt-window")!;
    const bar = main.querySelector<HTMLElement>(".masthead")!;
    const header = main.querySelectorAll<HTMLElement>(".logo,.masthead,.ink");
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let renderer: Renderer | undefined;
    let playback: ReturnType<typeof createPlayback> | undefined;
    let disposed = false, raf = 0, endingTimer = 0, mesh = -1;
    let index = Math.min(resume?.step ?? 0, galleryStep);
    let renderedTransition: StoryProgress["transition"];
    let yaw = poses[0][2], pitch = poses[0][3], tumble = 0;
    let height = bar.offsetHeight;
    let screenHeight = layer.clientHeight;
    let fruitSize = parseFloat(getComputedStyle(shell).width);
    let fall = freeFall(screenHeight, fruitSize);
    const ink = main.querySelector<HTMLElement>(".ink")!;
    let transitionDone = !!resume;
    const nav = main.querySelector<HTMLElement>(".story-nav")!;
    const curtain = main.querySelector<HTMLElement>(".story-curtain")!;
    const stops = nav.querySelectorAll("button");
    const marker = nav.querySelector<HTMLElement>(".story-position")!;
    let jumping = false;
    let advanceScore: (progress: number) => void;

    // Each gap represents all the scroll steps between its two chapter stops.
    function markPosition(step: number) {
      const section = sections.findLastIndex(([start]) => start <= step);
      const start = sections[section][0];
      const end = sections[section + 1]?.[0];
      const fraction = end === undefined ? 0 : (step - start) / (end - start);
      marker.style.setProperty("--position", String(section + fraction));
    }

    function markSection() {
      markPosition(index);
      const current = sections.findLastIndex(([step]) => step <= index);
      stops.forEach((button, i) => {
        if (i === current) button.setAttribute("aria-current", "step");
        else button.removeAttribute("aria-current");
      });
      nav.inert = !transitionDone || index === galleryStep;
      nav.toggleAttribute("data-spread", index >= blackoutStep + 2 && index <= blackoutStep + 5);
      nav.toggleAttribute("data-light", index < blackoutStep ||
        (index >= blackoutStep + 7 && index < finalStep - 1) || (index === finalStep && verdict === "no"));
    }

    function saveCurrentProgress() {
      saveProgress({
        stage: "story", step: index, name, verdict, transition: renderedTransition,
        print: Number(gallery.dataset.index), seenPrints: Number(gallery.dataset.seen),
      });
    }

    function finishStep(next: number) {
      index = next;
      scorePosition(index - blackoutStep, verdict);
      layer.dataset.step = String(index);
      playback = undefined;
      anticipate(index);
      renderedTransition = undefined;
      markSection();
      saveCurrentProgress();
    }

    function setHeader(lift: number, exit: number) {
      header.forEach(el => el.style.translate = `0 calc(-1 * var(--header) * ${lift})`);
      const clip = `inset(calc(var(--header) * ${1 - lift}) 0 0)`;
      layer.style.clipPath = clip;
      promptWindow.style.clipPath = clip;
      prompt.style.translate = `0 ${-100 * exit}%`;
    }

    function paint(id:number, y:number, p:number) {
      if (!renderer && mesh !== id) shell.style.backgroundImage = 'url(/3d/apple-'+id+'.webp)';
      mesh=id; yaw=y; pitch=p;
      renderer?.draw(mesh,yaw,pitch,tumble);
    }
    function resize() {
      height = bar.offsetHeight;
      screenHeight = layer.clientHeight;
      fruitSize = parseFloat(getComputedStyle(shell).width);
      fall = freeFall(screenHeight, fruitSize);
      renderer?.resize(fruitSize);
      notebook.resize(layer.clientWidth, screenHeight);
      descent?.resize(layer.clientWidth, screenHeight, fruitSize);
      if (mesh>=0) paint(mesh,yaw,pitch);
    }
    const observer = new ResizeObserver(resize);
    observer.observe(shell);
    observer.observe(bar);
    observer.observe(layer);
    let appleReady: Promise<void> | undefined;
    function prepareApple() {
      return appleReady ??= apple.load().then(result => {
        if (!result || disposed) return;
        canvas = result.canvas;
        renderer = result.view;
        shell.replaceChildren(canvas);
        resize();
        shell.style.backgroundImage = "none";
        canvas.dataset.ready = "true";
      });
    }

    // Expensive uploads may run between gestures, never in the middle of a
    // caption. Direct jumps and restored chapters bypass the background queue.
    function idleGap() {
      return new Promise<void>(resolve => {
        function check() {
          if (!disposed && playback && index < blackoutStep && !jumping) requestAnimationFrame(check);
          else resolve();
        }
        requestAnimationFrame(check);
      });
    }
    let descentReady: Promise<void> | undefined;
    function prepareDescent() {
      if (reduced.matches || !renderer || disposed) return;
      return descentReady ??= import("./descent").then(({ makeDescent }) =>
        makeDescent(backdrop, idleGap)).then(view => {
          if (disposed) return view.dispose();
          descent = view;
          view.resize(layer.clientWidth, screenHeight, fruitSize);
          backdrop.dataset.ready = "true";
        }).catch(error => console.warn("Descent CSS fallback", error));
    }
    let notebookReady: Promise<void> | undefined;
    function prepareNotebook() {
      return notebookReady ??= notebook.prepare(idleGap);
    }
    function anticipate(step: number) {
      if (step < blackoutStep) void prepareApple();
      if (step >= 1 && step <= blackoutStep) void prepareApple().then(prepareDescent);
      if (step >= 3) void prepareNotebook();
    }
    anticipate(index);
    if (!transitionDone) {
      Promise.allSettled(ink.getAnimations().map(animation => animation.finished)).then(() => {
        if (disposed) return;
        transitionDone = true;
        markSection();
      });
    }

    function dropApple(direction: -1 | 1, durationMs: number, clock: ReturnType<typeof createPlayback>) {
      const last = poses.length - 1;
      const caption = lines[last - 1];
      const pose = poses[last];
      const { inkStart } = fall;
      const duration = durationMs / 1000;
      const clamp = (x: number) => Math.min(1, Math.max(0, x));
      // Limit filtering to the small canvas. In the 2D fallback the parent
      // keeps the blur vertical while the sprite rotates inside it.
      const blurTarget = canvas ?? fallArea;
      let previousSigma = 0;
      caption.style.visibility = "visible";
      caption.setAttribute("aria-hidden", String(direction > 0));
      paper.style.transition = "none";

      function frame(now: number) {
        const elapsed = reduced.matches ? duration : Math.min(duration, clock.advance(now) / 1000);
        renderedTransition = { direction, progress: elapsed / duration };
        advanceScore(elapsed / duration);
        markPosition(index + direction * elapsed / duration);
        const time = direction > 0 ? elapsed : duration - elapsed;
        // The impact adds 220 ms of travel over the first 550 ms, then the
        // original ink curve continues at its usual speed through blackout.
        const sinceImpact = time - inkStart;
        const inkTime = clamp((sinceImpact + impactLead * ease(sinceImpact / .55)) / inkDuration);
        const age = inkTime + .45 * inkTime * (1 - inkTime) ** 4;
        const { progress, depth, camera, drop, rim, blur } = fall.sample(time);
        const effect = reduced.matches ? undefined : descent;
        const proximity = smooth((depth - .73) / .12);
        // The shader travels three screens, the mirrored CSS paper only one.
        const paperOffset = (effect ? camera : camera / 3) * screenHeight;
        caption.style.transform = `translateY(${-paperOffset}px)`;

        if (effect) {
          const blend = smooth(time / .88);
          backdrop.style.opacity = String(blend);
          paper.style.filter = "";
          paper.style.opacity = String(.35 * (1 - blend));
          paper.style.transform = blend < 1 ? caption.style.transform : "";
          if (age < 1) effect.draw(camera, blur, age, rim / screenHeight, proximity);
        } else {
          paper.style.filter = blur ? `blur(${blur * screenHeight * .009}px)` : "";
          paper.style.transform = caption.style.transform;
        }

        // Pull back and tumble throughout the same fall, starting at release.
        tumble = 5.185 * (.26 * progress + .74 * depth);
        const scale = .6 + .4 * (1 - progress) ** 1.6;
        const shade = smooth((drop - screenHeight * .057) / (screenHeight * .174 + fruitSize * .175));
        shell.style.transform = `translate(-50%, -50%) translateY(${drop}px) scale(${scale}) rotate(${renderer ? 0 : tumble}rad)`;
        const trail = fruitSize * .042 * blur / (blurTarget === canvas ? scale : 1);
        const sigma = progress < 1 ? Math.round(trail * 4) / 4 : 0;
        if (sigma !== previousSigma) {
          blurFilter.setAttribute("stdDeviation", `${sigma * .1} ${sigma}`);
          blurTarget.style.filter = sigma > 0 ? `url("#${filterId}")` : "";
          previousSigma = sigma;
        }
        shell.style.filter = shade ? `brightness(${1 - .72 * shade})` : "";
        fallArea.style.clipPath = `inset(0 0 ${Math.max(0, screenHeight - rim - .027 * fruitSize)}px 0)`;
        fallArea.style.visibility = progress >= 1 ? "hidden" : "";
        if (progress < 1) paint(pose[4], pose[2], pose[3]);

        nav.toggleAttribute("data-light", age < .42);
        if (effect) {
          shadow.style.background = "black";
          shadow.style.opacity = String(smooth((age - .86) / .14));
        } else {
          paper.style.opacity = String(.35 * (1 - proximity));
          const spread = ease(age);
          shadow.style.background = "";
          shadow.style.opacity = String(proximity);
          shadow.style.setProperty("--rim", rim + "px");
          shadow.style.setProperty("--radius-x", `calc(${fruitSize * mix(.54, .462, proximity)}px + ${78 * spread}vw)`);
          shadow.style.setProperty("--radius-y", `calc(${fruitSize * mix(.158, .12, proximity)}px + ${120 * spread}dvh)`);
          shadow.style.setProperty("--fill", String(smooth((age - .56) / .44)));
        }
        main.style.setProperty("--grain", String(.045 * (1 - proximity) * (1 - .8 * progress)));
        if (elapsed < duration) {
          raf = requestAnimationFrame(frame);
          return;
        }
        finishStep(index + direction);
        if (direction > 0) {
          caption.style.visibility = "hidden";
        } else {
          fallArea.style.clipPath = "";
          paper.style.transform = "";
          paper.style.filter = "";
          paper.style.opacity = "";
          paper.style.transition = "";
          backdrop.style.opacity = "";
          main.style.removeProperty("--grain");
          caption.style.transform = "";
        }
      }
      frame(clock.start);
    }

    function moveNotebook(direction: -1 | 1, clock: ReturnType<typeof createPlayback>, duration: number) {
      const next = index + direction;
      const from = index - blackoutStep;
      const to = next - blackoutStep;
      const movingCredits = Math.min(index, next) >= authorsStep;
      if (direction === 1 && next === finalStep && reduced.matches) {
        const stills = verdict === "yes" ? acceptStills : [...lifeStills, declineMs];
        const total = stills[stills.length - 1];
        function showStill(i: number) {
          const progress = stills[i] / total;
          renderedTransition = { direction, progress };
          advanceScore(progress);
          notebook.show(from + progress);
          if (progress === 1) finishStep(next);
          else {
            const hold = verdict === "yes" ? Math.min(2300, stills[i + 1] - stills[i]) : 2300;
            endingTimer = window.setTimeout(() => showStill(i + 1), hold);
          }
        }
        const elapsed = clock.advance(clock.start);
        showStill(Math.max(0, stills.findLastIndex(ms => ms <= elapsed)));
        return;
      }
      function frame(now: number) {
        const t = reduced.matches ? 1 : Math.min(1, clock.advance(now) / duration);
        renderedTransition = { direction, progress: t };
        advanceScore(t);
        markPosition(index + direction * t);
        // Give the leaf a short pickup and a soft landing in either direction.
        const turningPage = Math.min(from, to) >= 2 && Math.max(from, to) <= 5;
        const travel = movingCredits ? ease(t)
          : turningPage ? 1 - (1 - t) ** 3 * (1 + 3 * t) : t;
        notebook.show(mix(from, to, travel));
        if (t < 1) {
          raf = requestAnimationFrame(frame);
          return;
        }
        if (next === finalStep - 1 && direction < 0) {
          verdict = undefined;
          notebook.choose(verdict);
        }
        finishStep(next);
        if (next === authorsStep || next === printCreditStep) {
          layer.querySelector<HTMLElement>(".authors-content")?.focus({ preventScroll: true });
        }
        if (next === galleryStep) gallery.focus({ preventScroll: true });
      }
      frame(clock.start);
    }

    function move(direction: -1 | 1, fromWheel = false, startProgress = 0, fromButton = false) {
      const next = index+direction;
      // Start again and View models require activation. Backtracking and resuming stay available.
      if (direction === 1 && (next === authorsStep || next === galleryStep) && !fromButton && !startProgress) return;
      if (direction === 1 && next === finalStep && !verdict) return;
      if (jumping || playback || waitingForNotebook || next < 0 || next > galleryStep || !transitionDone) return;
      const lastStep = Math.max(index, next);
      const preparation = lastStep > blackoutStep && !notebook.readyFor(lastStep - blackoutStep)
        ? prepareNotebook()
        : notebook.prepareTear(next - blackoutStep);
      if (preparation) {
        waitingForNotebook = true;
        renderedTransition = { direction, progress: startProgress };
        preparation.then(() => {
          if (disposed) return;
          waitingForNotebook = false;
          move(direction, fromWheel, startProgress, fromButton);
        });
        return;
      }
      // Return to the question through black without unwriting the name.
      if (index === finalStep && direction < 0) notebook.choose(verdict, true);
      const duration = index === finalStep && direction < 0 ? 1350
        : next === finalStep && direction > 0 && verdict === "no" ? declineMs
        : lastStep > blackoutStep ? notebookDurations[lastStep - blackoutStep - 1]
        : lastStep === blackoutStep ? 1000 * (fall.inkStart + inkDuration - impactLead)
        : appleDuration;
      const clock = createPlayback(direction, fromWheel, startProgress * duration,
        lastStep >= finalStep - 1 ? 40 : Infinity);
      playback = clock;
      advanceScore = scoreTransition(index - blackoutStep, next - blackoutStep, duration,
        startProgress, verdict, fall.inkStart * 1000, reduced.matches);
      if (lastStep >= finalStep) nav.inert = true;
      if (lastStep > blackoutStep) {
        moveNotebook(direction, clock, duration);
        return;
      }
      if (lastStep === blackoutStep) {
        dropApple(direction, duration, clock);
        return;
      }
      const a=poses[index], b=poses[next];
      const first = Math.min(index,next)===0;
      const out = lines[index-1], incoming = lines[next-1];
      shell.style.left = shell.style.top = "0";
      // Start just beyond the viewport so the first frame of motion is visible.
      const entryOffset = incoming
        ? (direction > 0 ? layer.clientHeight : 0) - incoming.offsetTop + direction*incoming.offsetHeight/2
        : 0;
      out?.setAttribute("aria-hidden","true");
      incoming?.setAttribute("aria-hidden","false");
      prompt.setAttribute("aria-hidden",String(next!==0));
      function frame(now:number) {
        const t=reduced.matches ? 1 : Math.min(1, clock.advance(now) / duration);
        advanceScore(t);
        renderedTransition = { direction, progress: t };
        markPosition(index + direction * t);
        const forward = direction>0;
        const progress = ease(t);
        const travel = first && !forward ? 1-progress : progress;
        if(first) {
          const lift = forward ? ease(t/.53) : 1-ease(t/.53);
          const exit = forward ? ease(t/.47) : 1-ease(t/.47);
          setHeader(lift, exit);
        }
        if (out) out.style.transform = `translateY(${-direction*105*progress}dvh)`;
        if(incoming) incoming.style.transform = `translateY(${entryOffset*(1-progress)}px)`;
        const from=first?poses[0]:a, to=first?poses[1]:b;
        const x=mix(from[0],to[0],travel);
        const y=mix(from[1],to[1],travel);
        const angle=mix(from[2],to[2],travel);
        // One bite per scene. Ease into the impulse and damp the return to rest.
        const hit = .39;
        const seconds = Math.max(0, t-hit)*duration/1000;
        const id = t < hit ? a[4] : b[4];
        const sign = Math.max(a[4],b[4]) % 2 ? -1 : 1;
        const envelope = ease(seconds/.05) * ease((1-t)/.18);
        const kick = first ? 0 : sign * Math.sin(16*seconds) * Math.exp(-5.3*seconds) * envelope;
        const lift = first ? (1 - travel) * (height - fruitSize / 2) : 0;
        shell.style.transform = `translate3d(${x}vw, calc(${y}dvh + ${lift}px), 0) translate(${kick*12-50}%,${-kick*kick*7-50}%) rotate(${kick*19}deg)`;
        const roll=first ? 0 : direction*.58*Math.sin(Math.PI*travel);
        paint(id,angle+roll+.21*kick,mix(from[3],to[3],travel)+.11*Math.sin(Math.PI*travel));
        if(t<1) raf=requestAnimationFrame(frame);
        else {
          if (next !== 0) {
            shell.style.left = b[0] + "%";
            shell.style.top = b[1] + "%";
            shell.style.transform = "translate(-50%, -50%)";
          }
          finishStep(next);
          if (out) out.style.visibility = "hidden";
          if(!index) layer.style.visibility="hidden";
        }
      }
      layer.style.visibility="visible";
      if(incoming) incoming.style.visibility="visible";
      frame(clock.start);
    }
    let waitingForNotebook = false;
    let lastWheel = -Infinity, wheelDirection = 0, pixels = 0, consumed = false, touch = 0;
    const controller=new AbortController();
    const {signal}=controller;
    gallery.querySelector("[data-credits]")!.addEventListener("click", () => move(-1), { signal });
    gallery.addEventListener("printchange", saveCurrentProgress, { signal });
    layer.querySelectorAll(".story-next, [data-authors], [data-prints]").forEach(button => {
      button.addEventListener("click", () => move(1, false, 0, true), { signal });
    });
    layer.querySelectorAll<HTMLButtonElement>("[data-choice]").forEach(button => {
      button.addEventListener("click", () => {
        if (jumping || index !== finalStep - 1 || playback || waitingForNotebook) return;
        verdict = button.dataset.choice === "yes" ? "yes" : "no";
        notebook.choose(verdict);
        saveCurrentProgress();
        move(1);
      }, { signal });
    });
    window.addEventListener("wheel",e=>{
      if (e.target instanceof Element && e.target.closest(".sound-controls")) return;
      if (layer.querySelector(".holder-control[inert]")) return;
      if(e.ctrlKey || Math.abs(e.deltaY)<=Math.abs(e.deltaX)) return;
      e.preventDefault();
      const direction = e.deltaY > 0 ? 1 : -1;
      if (e.timeStamp - lastWheel > 160 || direction !== wheelDirection) {
        consumed = false;
        pixels = 0;
      }
      wheelDirection = direction;
      lastWheel = e.timeStamp;
      // Keep the first scroll responsive. Group fine trackpad deltas so they
      // don't boost the animation once per pixel, or queue the next scene.
      const distance = Math.abs(e.deltaY);
      const notch = e.deltaMode !== WheelEvent.DOM_DELTA_PIXEL || distance >= 50;
      pixels += distance;
      if (!notch && pixels < (consumed ? 90 : 12)) return;
      pixels = 0;
      if (playback && index >= finalStep - 1 && verdict) return;
      if (playback) playback.wheel(direction);
      else if (!consumed) move(direction, true);
      consumed = true;
    },{passive:false,signal});
    window.addEventListener("keydown",e=>{
      if (e.target instanceof HTMLInputElement) return;
      if (layer.querySelector(".holder-control[inert]")) return;
      if (e.shiftKey && index === galleryStep) return;
      if(e.key === " " && e.target instanceof HTMLButtonElement) return;
      if(e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
      if(["ArrowDown","PageDown"," "].includes(e.key)) move(1);
      if(["ArrowUp","PageUp"].includes(e.key)) move(-1);
    },{signal});
    window.addEventListener("touchstart",e=>{touch=e.touches[0].clientY},{signal});
    window.addEventListener("touchend",e=>{
      if (e.target instanceof Element && e.target.closest(".sound-controls")) return;
      if (layer.querySelector(".holder-control[inert]")) return;
      if (e.target instanceof Element && e.target.closest(".holder-control, .print-rotate")) return;
      const delta=touch-e.changedTouches[0].clientY;
      if(Math.abs(delta)>42) move(delta > 0 ? 1 : -1);
    },{signal});
    window.addEventListener("pagehide", saveCurrentProgress, {signal});
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") saveCurrentProgress();
    }, {signal});

    // Restoring and jumping must leave the same pose for the next scroll.
    function placeStep(step: number) {
      const onPaper = step < blackoutStep;
      const start = step === 0;
      setHeader(start ? 0 : 1, start ? 0 : 1);
      prompt.setAttribute("aria-hidden", String(!start));
      layer.style.visibility = start ? "hidden" : "visible";
      for (const [i, line] of lines.entries()) {
        const active = i + 1 === step;
        line.style.visibility = active ? "visible" : "hidden";
        line.style.transform = "";
        line.setAttribute("aria-hidden", String(!active));
      }
      const pose = poses[Math.min(step, poses.length - 1)];
      tumble = 0;
      shell.style.left = `${pose[0]}%`;
      shell.style.top = `${pose[1]}%`;
      shell.style.transform = "translate(-50%, -50%)";
      fallArea.style.visibility = onPaper ? "" : "hidden";
      fallArea.style.clipPath = shell.style.filter = fallArea.style.filter = "";
      if (canvas) canvas.style.filter = "";
      paper.style.transform = paper.style.filter = backdrop.style.opacity = "";
      paper.style.transition = onPaper ? "" : "none";
      paper.style.opacity = onPaper ? "" : "0";
      shadow.removeAttribute("style");
      if (onPaper) {
        main.style.removeProperty("--grain");
        notebook.show(0);
        if (!start) paint(pose[4], pose[2], pose[3]);
      } else {
        shadow.style.opacity = "1";
        shadow.style.setProperty("--fill", "1");
        main.style.setProperty("--grain", "0");
        notebook.show(step - blackoutStep);
      }
    }

    async function jump(step: number) {
      if (jumping || nav.inert || waitingForNotebook || (!playback && step === index)) return;
      jumping = true;
      releaseSounds();
      curtain.toggleAttribute("data-active", true);
      const fade = curtain.animate([{ opacity: 0 }, { opacity: 1 }],
        { duration: reduced.matches ? 0 : 190, fill: "forwards" });
      await Promise.all([fade.finished, step >= blackoutStep ? prepareNotebook() : prepareApple()]);
      if (disposed) return;
      cancelAnimationFrame(raf);
      verdict = undefined;
      notebook.choose(verdict);
      placeStep(step);
      finishStep(step);
      fade.cancel();
      await curtain.animate([{ opacity: 1 }, { opacity: 0 }],
        { duration: reduced.matches ? 0 : 380, easing: "ease-out" }).finished;
      jumping = false;
      curtain.removeAttribute("data-active");
    }
    // Touch screens have no hover. The first tap reveals the stops only.
    let peekTimer = 0;
    function dismissPeek() {
      window.clearTimeout(peekTimer);
      nav.removeAttribute("data-peek");
    }
    window.addEventListener("click", event => {
      dismissPeek();
      if (event.target !== nav || !matchMedia("(hover: none)").matches) return;
      nav.toggleAttribute("data-peek", true);
      peekTimer = window.setTimeout(dismissPeek, 3500);
    }, { signal });
    signal.addEventListener("abort", dismissPeek, { once: true });
    stops.forEach((button, i) => {
      button.addEventListener("click", () => jump(sections[i][0]), { signal });
    });

    layer.dataset.step = String(index);
    scorePosition(index - blackoutStep, verdict);
    markSection();
    if (index > 0) placeStep(index);
    if (resume?.transition && resume.step === index) {
      const { direction, progress } = resume.transition;
      move(direction, false, progress);
    }

    return ()=>{
      disposed=true;
      releaseSounds();
      controller.abort();
      observer.disconnect();
      cancelAnimationFrame(raf);
      clearTimeout(endingTimer);
      paper.style.transform = "";
      paper.style.filter = "";
      main.style.removeProperty("--grain");
      paper.style.opacity = "";
      paper.style.transition = "";
      header.forEach(el => { el.style.translate = ""; });
      prompt.style.translate = "";
      promptWindow.style.clipPath = "";
      canvas?.remove();
      for (const element of [layer, shell, fallArea, shadow, backdrop, ...lines]) {
        element.removeAttribute("style");
      }
      lines.forEach(line => line.setAttribute("aria-hidden", "true"));
      prompt.setAttribute("aria-hidden", "false");
      notebook.dispose();
      descent?.dispose();
    };
  },[apple, filterId, resume, name]);
  return <><div ref={root} className="story" aria-live="polite">
    <svg width="0" height="0" aria-hidden="true" style={{ position: "absolute" }}>
      <defs>
        <filter id={filterId} y="-25%" height="150%" colorInterpolationFilters="sRGB">
          <feGaussianBlur stdDeviation="0 0" />
        </filter>
      </defs>
    </svg>
    <canvas className="descent" aria-hidden="true" />
    <section className="notebook" aria-label="Death Note" aria-hidden="true">
      <div className="paper" aria-hidden="true" />
      <h2>
        <span>Chapter <NextImage src="/roman-i.svg" alt="I" width={29} height={70} unoptimized /></span>
        <strong>The <br/>Death <br/>Note</strong>
        <span>A power never meant<br/>for human hands.</span>
      </h2>
      <div className="fall-chapter" role="heading" aria-level={2} aria-hidden="true">
        <span>Chapter</span>
        <NextImage src="/roman-i.svg" alt="I" width={29} height={70} unoptimized />
        <NextImage src="/roman-i.svg" alt="I" width={29} height={70} unoptimized />
      </div>
      <div className="archive-heading" role="heading" aria-level={2} aria-hidden="true">
        The Archive
      </div>
      <button className="holder-control" type="button" disabled aria-expanded="false" aria-label="Click to Open">
        <span>Click to Open</span>
      </button>
      <button type="button" className="story-next archive-continue" hidden>Continue</button>
      <Finale restart={restart} name={name} />
      <div className="cover-fallback" aria-hidden="true" hidden />
      <div className="spread-fallback" hidden>
        <span>WebGL is required to view the 3D card.</span>
      </div>
      <canvas aria-hidden="true" />
    </section>
    <div className="apple-shadow" aria-hidden="true" />
    <div className="fall-area">
      <div className="fruit" />
    </div>
    {captions.map(line => (
      <p aria-hidden="true" key={line}>{line}</p>
    ))}
  </div>
  <nav className="story-nav" aria-label="Story sections" inert>
    <i className="story-position" aria-hidden="true" />
    {sections.map(([step, label], i) => (
      <button type="button" key={step}>
        <svg aria-hidden="true" focusable="false" width="100%" height="100%">
          <line x1="50%" x2="50%" y1={i === 0 ? "50%" : "0%"} y2={i === sections.length - 1 ? "50%" : "100%"} />
          <circle className="stop-ring" cx="50%" cy="50%" />
          <circle className="stop-dot" cx="50%" cy="50%" />
        </svg>
        <span>{label}</span>
      </button>
    ))}
  </nav>
  <div className="story-curtain" aria-hidden="true" />
  </>;
}
