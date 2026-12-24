import { choiceStep, createFinale, finaleDurations, finaleLabels, isConflictStep } from "./finale";
import type { StoryProgress } from "./story-progress";
import { holderControls } from "./holder-controls";
import { smooth } from "./apple-physics";
import { archiveStepMs, cardTiming } from "./card-timing";

export const notebookDurations = [3200, 1700, 1250, 1250, 1380, archiveStepMs, ...finaleDurations];
const fadeAfterFitMs = 1000;
const spreads = ["Death Note", "Chapter I — The Death Note", "How to use it — Rules",
  "Rules I and II", "The Price of Power", "Light Yagami — ID card",
  "The Archive — Light Yagami, L, Ryuk, Misa, Rem, Near, Mello, Teru Mikami", ...finaleLabels];
type View = Awaited<ReturnType<typeof import("./notebook-renderer").makeNotebook>>;
const previewKey = "death-note:notebook-frame:v8";

export function createNotebookStory(host: HTMLElement, curtain: HTMLElement, verdict: StoryProgress["verdict"]) {
  const canvas = host.querySelector<HTMLCanvasElement>(":scope > canvas")!;
  const paper = host.querySelector<HTMLElement>(".paper")!;
  const heading = host.querySelector("h2")!;
  const chapter = host.querySelector<HTMLElement>(".fall-chapter")!;
  const archive = host.querySelector<HTMLElement>(".archive-heading")!;
  const fallback = host.querySelector<HTMLElement>(".spread-fallback")!;
  const cover = host.querySelector<HTMLElement>(".cover-fallback")!;
  let view: View | undefined;
  let failed = false;
  let holderLoaded = false;
  let preview: HTMLImageElement | undefined;
  let disposed = false;
  let position = 0, stage = 0;
  let origin = { open: 0, yaw: 0, pitch: 0 };
  let width = host.clientWidth;
  let height = host.clientHeight;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const listeners = new AbortController();
  const { signal } = listeners;
  const endingFallback = host.querySelector<HTMLElement>(".ending-fallback")!;
  const control = host.querySelector<HTMLButtonElement>(".holder-control")!;
  const hint = host.querySelector<HTMLButtonElement>(".archive-continue")!;
  const finale = createFinale(host, verdict, signal, () => draw(false));
  const inspect = holderControls(control, () => draw(false), signal);
  let cursorX = 0, cursorY = 0, targetX = 0, targetY = 0;
  let cursorFrame = 0, lastTime = 0;

  function follow(now: number) {
    cursorFrame = 0;
    if (position !== 1 || disposed) return;
    const blend = -Math.expm1(-Math.max(0, now - lastTime) / 115);
    lastTime = now;
    cursorX += (targetX - cursorX) * blend;
    cursorY += (targetY - cursorY) * blend;
    if (Math.hypot(targetX - cursorX, targetY - cursorY) < .001) {
      cursorX = targetX;
      cursorY = targetY;
    } else {
      cursorFrame = requestAnimationFrame(follow);
    }
    draw(false);
  }

  function aim(x: number, y: number) {
    if (position !== 1 || (!view && !failed)) return;
    targetX = x;
    targetY = y;
    if (!cursorFrame) {
      lastTime = performance.now();
      cursorFrame = requestAnimationFrame(follow);
    }
  }

  window.addEventListener("pointermove", event => {
    if (event.pointerType === "mouse" && !reduced.matches) {
      aim(2 * event.clientX / width - 1, 2 * event.clientY / height - 1);
    }
  }, { signal });
  const resetAim = () => aim(0, 0);
  document.documentElement.addEventListener("pointerleave", resetAim, { signal });
  window.addEventListener("blur", resetAim, { signal });
  reduced.addEventListener("change", resetAim, { signal });

  function frameSize() {
    return `${position}:${width}x${height}@${devicePixelRatio}`;
  }

  // Capture the transparent WebGL frame before the browser clears its buffer.
  // Keep the responsive heading and paper live underneath it.
  function saveFrame() {
    const size = frameSize();
    canvas.toBlob(blob => {
      if (!blob || disposed || size !== frameSize()) return;
      const reader = new FileReader();
      reader.onload = () => {
        if (disposed || size !== frameSize()) return;
        try {
          sessionStorage.setItem(previewKey, JSON.stringify({ size, image: reader.result }));
        } catch {
          // With limited storage the first live frame reveals the scene.
        }
      };
      reader.readAsDataURL(blob);
    });
  }

  function restoreFrame() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(previewKey) ?? "null");
      if (saved?.size !== frameSize() || !saved.image?.startsWith("data:image/png;base64,")) return;
      const image = new Image();
      preview = image;
      image.alt = "";
      image.onload = () => {
        if (disposed || view || failed || preview !== image) return;
        canvas.before(image);
        curtain.style.opacity = "0";
      };
      image.src = saved.image;
    } catch {
      // The WebGL renderer also works without a saved frame.
    }
  }

  function draw(cacheFrame = true) {
    const interactive = stage === 6 && !!view?.hasHolder;
    const duel = finale.draw(stage, failed || (stage < choiceStep && !!view && !view.hasHolder));
    hint.hidden = !interactive || !inspect.showContinue;
    if (interactive !== !control.disabled) {
      control.disabled = !interactive;
      if (!interactive) { inspect.reset(); view?.resetArchive(); }
    }
    endingFallback.hidden = !duel?.ending || !failed;
    if (duel?.ending) {
      const { ending } = duel;
      const visible = !!view && ending.close < 1;
      canvas.style.opacity = visible ? "1" : "0";
      if (visible) view?.drawEnding(ending);
      curtain.style.opacity = "0";
      heading.style.opacity = chapter.style.opacity = archive.style.opacity = "0";
      fallback.hidden = cover.hidden = true;
      return;
    }
    const aspect = width / height;
    const portrait = aspect <= 1;
    const reveal = smooth(position / .26);
    const close = Math.min(.047, .06 / aspect);
    const end = portrait ? Math.max(.49, .275 / aspect) : Math.max(.337, .476 / aspect);

    // One monotonically increasing field of view, measured at the cover.
    const zoom = Math.min(1, position);
    const opening = Math.max(0, Math.min(1, position - 1));
    // One progress value drives the spine, camera framing and cover hinge.
    const center = 1 - (1 - opening) ** 3 * (1 + 2.5 * opening);
    const spreadSpan = Math.max(.262, .346 / aspect);
    const revealSpan = end - (end - close) * (1 - zoom ** 3) ** 5;
    const span = revealSpan + (spreadSpan - end) * center;
    const timeAtSpan = (visibleHeight: number) =>
      Math.cbrt(1 - ((end - visibleHeight) / (end - close)) ** .2);
    const fit = Math.max(.26, .185 / aspect);
    // Keep the curtain until a second after the cover fits at normal speed.
    const fadeEnd = Math.min(1, timeAtSpan(fit) + fadeAfterFitMs / notebookDurations[0]);
    const t = Math.min(1, zoom / fadeEnd);
    // Accelerate through most of the fade, easing only the last few frames.
    const curtainFade = t < .92 ? t * t / .92 : 1 - (1 - t) ** 2 / .08;
    // Fade the composited model so its internal surfaces stay opaque.
    canvas.style.opacity = cover.style.opacity = String(curtainFade);
    // Start the shift before the cover fits. Let it gain speed early so the
    // shift is already visible while the camera is still pulling back.
    const slideStart = timeAtSpan(.68 * fit);
    const slideTime = Math.max(0, (zoom - slideStart) / (1 - slideStart));
    const slide = 1 - (1 - slideTime) ** 3 * (1 + 3 * slideTime);
    // Both elements travel the same distance on every frame.
    const shiftX = portrait ? 0 : .208;
    const shiftY = portrait ? -.112 : 0;
    const x = .5 + shiftX * slide * (1 - center);
    const y = .5 + shiftY * slide * (1 - center);
    const tilt = slide * (1 - center) ** 4;
    // Blend out the last mouse pose as the cover starts moving.
    const tracking = 1 - smooth(Math.abs(position - 1) / .12);
    const pitch = -.39 * tilt + cursorY * .085 * tracking;
    const yaw = -.48 * tilt + cursorX * .12 * tracking;
    const roll = -.138 * tilt;

    const { fall, braking } = cardTiming(position - 5);
    // Cross the viewport behind the card, from the book's exit to insertion.
    const flight = Math.max(0, (fall - .28) / .72);
    const offset = .5 - flight * (.8 + .2 * flight);
    const visible = flight > 0 && flight < 1;
    chapter.style.opacity = visible ? "1" : "0";
    // The percentage includes the title's own height at both edges.
    chapter.style.transform = `translate3d(0, calc(${offset * height}px + ${offset * 100}%), 0)`;
    chapter.setAttribute("aria-hidden", String(!visible));
    const title = stage > 6 ? 0 : 1 - (1 - braking) ** 3;
    archive.style.opacity = String(title);
    archive.classList.toggle("archive-done", interactive);
    archive.style.transform = `translateY(${(title - 1) * 2.4}dvh)`;
    archive.setAttribute("aria-hidden", String(title === 0 || interactive));

    // Reuse a render of the seated cards only when WebGL or the rig is unavailable.
    const still = !duel && position >= 5.5 && (failed || (view && !view.hasHolder));
    if (view) fallback.hidden = !still;
    if (still) {
      cover.hidden = true;
      canvas.style.opacity = "0";
      fallback.hidden = false;
      fallback.dataset.spread = "6";
    } else if (duel && !view?.hasHolder) {
      canvas.style.opacity = "0";
      cover.hidden = fallback.hidden = true;
    } else if (view) {
      const inspectPose = duel ? origin : interactive ? inspect.pose : null;
      const distance = view.draw({ span, x, y, pitch, yaw, roll, reveal, slide, position, center, inspect: inspectPose, duel });
      paper.style.transform = distance ? `translate3d(0, ${-100 * distance}%, 0)` : "";
      if (!duel && cacheFrame && !inspect.pose.open && Number.isInteger(position) && position > 0 &&
          (position !== 1 || (!cursorX && !cursorY))) saveFrame();
    } else if (failed) {
      const spread = Math.round(position);
      cover.hidden = spread > 1;
      fallback.hidden = spread < 2;
      if (spread > 1) fallback.dataset.spread = String(spread);
      const unit = height / span;
      cover.style.width = `${.185 * unit}px`;
      cover.style.left = `${x * width}px`;
      cover.style.top = `${y * height}px`;
      cover.style.transform = `translate(-50%, -50%) perspective(${height * 1.68}px) rotateZ(${-roll}rad) rotateX(${-pitch}rad) rotateY(${yaw}rad)`;
    }
    if (position > 0 && (view || failed)) curtain.style.opacity = String(1 - curtainFade);
    const opacity = slide * (1 - smooth(opening / .48));
    heading.setAttribute("aria-hidden", String(opacity === 0));
    heading.style.opacity = String(opacity);
    const offsetX = width * shiftX * (slide - 1 - .5 * center);
    const offsetY = height * shiftY * (slide - 1 - center);
    heading.style.transform = `translate3d(${offsetX}px, ${offsetY}px, 0)`;
  }

  return {
    choose(next: StoryProgress["verdict"], returning = false) {
      verdict = next;
      finale.choose(next, returning);
    },
    prepareTear: finale.prepareTear,
    async prepare(idleGap: () => Promise<void>) {
      try {
        const { makeNotebook } = await import("./notebook-renderer");
        if (disposed) return;
        const loaded = await makeNotebook(canvas, control, () => draw(false), signal, idleGap);
        if (disposed) return loaded.dispose();
        // The verdict only needs the book, even when restoring mid-inscription.
        const holderReady = loaded.prepareHolder().catch(error => {
          console.warn("Cardholder unavailable", error);
        });
        if (position > 5 && stage < choiceStep) await holderReady;
        if (disposed) return loaded.dispose();
        loaded.resize(width, height);
        // On a reload in the comparison, Chapter I never warmed the book's
        // shaders. Prime them before submitting the first visible card frame.
        if (stage > 5 && stage < choiceStep) {
          loaded.drawEnding({ open: 0, lift: 0, t: 0, yes: false });
        }
        view = loaded;
        draw(position > 0);
        canvas.dataset.ready = "true";
        preview?.remove();
        preview = undefined;
        await holderReady;
        holderLoaded = true;
        if (!disposed) canvas.dataset.holderReady = String(loaded.hasHolder);
      } catch (error) {
        if (disposed) return;
        view?.dispose();
        view = undefined;
        failed = true;
        if (position > 0) draw();
        console.warn("Notebook cover fallback", error);
        preview?.remove();
        preview = undefined;
      }
    },
    readyFor(step: number) {
      return failed || (!!view && (step <= 5 || step > choiceStep || holderLoaded));
    },
    resize(w: number, h: number) {
      if (!w || !h || (width === w && height === h)) return;
      width = w;
      height = h;
      if (preview) {
        preview.remove();
        preview = undefined;
        curtain.style.opacity = "1";
      }
      view?.resize(width, height);
      if (position > 0) draw();
    },
    show(value: number) {
      if (stage === 6 && value > 6) origin = { ...inspect.pose };
      if (value >= 7) origin = { open: 0, yaw: 0, pitch: 0 };
      const textOnly = isConflictStep(stage) && isConflictStep(value);
      stage = value;
      position = Math.min(6, value);
      if (Math.abs(value - 1) >= .12) cursorX = cursorY = targetX = targetY = 0;
      if (Number.isInteger(value)) {
        const beginning = value === choiceStep + 1 && verdict === "no";
        host.setAttribute("aria-label", beginning ? "The Beginning" : spreads[value]);
      }
      if (value >= 1 && value <= 6 && Number.isInteger(value) && !view && !failed && !preview) restoreFrame();
      host.style.visibility = value > 0 ? "visible" : "hidden";
      if (value === 0) {
        finale.draw(0, failed);
        control.disabled = true;
        hint.hidden = true;
        curtain.style.opacity = "1";
        canvas.style.opacity = cover.style.opacity = "0";
      }
      host.setAttribute("aria-hidden", String(value === 0));
      if (textOnly) finale.draw(value, failed || (!!view && !view.hasHolder));
      else if (value > 0) draw();
    },
    dispose() {
      disposed = true;
      listeners.abort();
      cancelAnimationFrame(cursorFrame);
      preview?.remove();
      fallback.hidden = cover.hidden = true;
      host.style.visibility = "";
      host.setAttribute("aria-hidden", "true");
      view?.dispose();
    },
  };
}
