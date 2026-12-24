import { cue } from "./sound";

const prints = [
  ["skull", "Skull Medallion", "64 × 71.7 × 3.6"],
  ["wings", "Wings Medallion", "64 × 71.7 × 3.6"],
  ["keyring", "Keyring", "50.43 × 55.12 × 3.6"],
  ["rotten", "This World Is Rotten", "36 × 75.4 × 3.6"],
  ["coin-k", "K Coin", "38 × 38 × 3.6"],
  ["coin-l", "L Coin", "38 × 38 × 3.6"],
];
const wrap = (n: number) => ((n % prints.length) + prints.length) % prints.length;

export function PrintGallery({ restart }: { restart: () => void }) {
  return <section className="print-gallery" aria-label="3D prints" aria-roledescription="carousel" tabIndex={-1} hidden>
    <h3>3D Prints</h3>
    <button type="button" data-credits>Credits</button>
    <div className="print-stage">
      <canvas aria-hidden="true" />
      <div className="print-rotate" tabIndex={0} role="group" aria-label="Drag to rotate. Use Shift and arrow keys to rotate or Home to reset." />
      {[-1, 1].map(dir => <button key={dir} type="button" data-print-dir={dir}>
        <span aria-hidden="true" />
      </button>)}
    </div>
    <div className="print-label" aria-live="polite" aria-atomic="true">
      <span className="print-counter" />
      <strong />
      <span className="print-size" />
    </div>
    <div className="print-hint">
      <svg aria-hidden="true" width="24" height="18" viewBox="0 0 24 18" fill="none" stroke="currentColor" strokeWidth="1.4">
        <path d="M9 14C-3 13-1 4 12 4s15 9 3 10m3-3-3.5 3 3.5 3M12 0v8" />
      </svg>
      Drag to rotate
    </div>
    <div className="print-status" role="status" />
    <button type="button" className="prints-restart" onClick={restart} hidden>Restart story</button>
  </section>;
}

type Viewer = Awaited<ReturnType<typeof import("./print-renderer").makePrints>>;

export function createPrintGallery(root: HTMLElement, signal: AbortSignal) {
  const get = (s: string) => root.querySelector<HTMLElement>(s)!;
  const canvas = root.querySelector("canvas")!;
  const surface = get(".print-rotate");
  const restart = get(".prints-restart");
  const complete = (1 << prints.length) - 1;
  let seen = (Number(root.dataset.seen) || 0) & complete;
  restart.hidden = seen !== complete;
  const buttons = root.querySelectorAll<HTMLButtonElement>("[data-print-dir]");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let index = wrap(Number(root.dataset.index) || 0);
  let viewer: Viewer | undefined;
  let loading = false;
  let pointer: { id: number; x: number; y: number } | undefined;

  function markViewed() {
    if (root.hidden || root.inert) return;
    seen |= 1 << index;
    root.dataset.seen = String(seen);
    restart.hidden = seen !== complete;
    root.dispatchEvent(new Event("printchange"));
  }

  function label() {
    const [slug, name, size] = prints[index];
    get(".print-counter").textContent = `0${index + 1}  /  0${prints.length}`;
    get(".print-label strong").textContent = name;
    get(".print-size").textContent = size + " mm";
    surface.style.backgroundImage = `url("/3d/prints/${slug}.svg")`;
    for (const button of buttons) {
      const dir = Number(button.dataset.printDir);
      const [key, title] = prints[wrap(index + dir)];
      button.setAttribute("aria-label", (dir < 0 ? "Previous model, " : "Next model, ") + title);
      button.style.setProperty("--preview", `url("/3d/prints/${key}.svg")`);
    }
  }
  function select(dir: number) {
    cue("id_flip", .35, 1.28, dir * .4);
    index = wrap(index + dir);
    root.dataset.index = String(index);
    label();
    viewer?.move(dir);
    // Fast navigation can interrupt the slide before the model stops moving.
    markViewed();
    if (!reduced.matches) get(".print-label").animate([
      { transform: `translateX(${dir * 16}px)`, opacity: .15 },
      { transform: "none", opacity: 1 },
    ], { duration: 460, easing: "cubic-bezier(.16,1,.3,1)" });
  }
  for (const button of buttons) {
    button.addEventListener("click", () => select(Number(button.dataset.printDir)), { signal });
  }
  window.addEventListener("keydown", e => {
    if (e.target instanceof HTMLInputElement) return;
    if (root.hidden || root.inert || e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.key === "Home") viewer?.reset();
    else if (e.shiftKey && e.key.startsWith("Arrow")) {
      const dx = Number(e.key === "ArrowRight") - Number(e.key === "ArrowLeft");
      const dy = Number(e.key === "ArrowDown") - Number(e.key === "ArrowUp");
      viewer?.rotate(dx * .26, dy * .26);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      if (!e.repeat) select(e.key === "ArrowLeft" ? -1 : 1);
    } else return;
    e.preventDefault();
  }, { signal });
  surface.addEventListener("pointerdown", e => {
    if (!viewer || !e.isPrimary || e.button !== 0) return;
    cue("tick", .22);
    surface.setPointerCapture(e.pointerId);
    pointer = { id: e.pointerId, x: e.clientX, y: e.clientY };
  }, { signal });
  surface.addEventListener("pointermove", e => {
    if (!pointer || pointer.id !== e.pointerId) return;
    const scale = Math.PI / surface.clientWidth;
    viewer?.rotate((e.clientX - pointer.x) * scale, (e.clientY - pointer.y) * scale);
    pointer.x = e.clientX;
    pointer.y = e.clientY;
  }, { signal });
  surface.addEventListener("lostpointercapture", () => { pointer = undefined; }, { signal });
  surface.addEventListener("dblclick", () => viewer?.reset(), { signal });
  async function load() {
    loading = true;
    label();
    try {
      const { makePrints } = await import("./print-renderer");
      if (signal.aborted) return;
      const view = await makePrints(canvas, prints.map(([key]) => key), reduced);
      if (signal.aborted) return view.dispose();
      viewer = view;
      viewer.show(index);
      root.dataset.ready = "";
    } catch (error) {
      console.warn("3D prints unavailable", error);
      root.dataset.fallback = "";
      get(".print-status").textContent = "3D unavailable · Front views only";
    }
  }
  const observer = new ResizeObserver(() => viewer?.resize());
  observer.observe(canvas);
  signal.addEventListener("abort", () => {
    observer.disconnect();
    viewer?.dispose();
  }, { once: true });
  return (progress: number, preload: boolean) => {
    if (preload && !loading) void load();
    const entered = root.inert && progress === 1;
    root.inert = progress !== 1;
    if (root.hidden !== (progress === 0)) {
      root.hidden = progress === 0;
      if (!root.hidden) viewer?.show(index);
    }
    if (entered || (progress === 1 && !seen)) markViewed();
  };
}
