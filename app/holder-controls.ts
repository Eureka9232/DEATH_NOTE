import { cue } from "./sound";

export function holderControls(button: HTMLButtonElement, redraw: () => void, signal: AbortSignal) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const pose = { yaw: 0, pitch: 0, open: 0 };
  let target = 0, frame = 0, last = 0;
  let visit: "new" | "opened" | "explored" = "new";
  let drag: { id: number; x: number; y: number; moved: boolean } | undefined;
  const horizontal = .68, vertical = .38;

  function tick(now: number) {
    frame = 0;
    const dt = Math.min(.05, Math.max(0, now - last) / 1000);
    last = now;
    if (!drag) {
      const decay = reduced.matches ? 0 : Math.exp(-dt * 9);
      pose.yaw *= decay;
      pose.pitch *= decay;
      if (Math.hypot(pose.yaw, pose.pitch) < .0005) pose.yaw = pose.pitch = 0;
    }
    const delta = target - pose.open;
    pose.open += Math.sign(delta) * Math.min(Math.abs(delta), reduced.matches ? 1 : dt / .8);
    if (!target && pose.open === 0) delete button.dataset.viewing;
    if (visit === "new" && pose.open === 1) visit = "opened";
    if (visit === "opened" && pose.open === 0) visit = "explored";
    redraw();
    if (pose.open !== target || (!drag && (pose.yaw || pose.pitch))) frame = requestAnimationFrame(tick);
  }
  function wake() {
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }
  function toggle() {
    target = 1 - target;
    cue("cover", .45, target ? 1.16 : 1.35);
    button.dataset.viewing = "";
    button.setAttribute("aria-expanded", String(!!target));
    button.setAttribute("aria-label", target ? "Click to Close" : "Click to Open");
    wake();
  }
  function release() {
    if (!drag) return;
    const { id } = drag;
    drag = undefined;
    delete button.dataset.dragging;
    if (button.hasPointerCapture(id)) button.releasePointerCapture(id);
    wake();
  }
  button.addEventListener("pointerdown", e => {
    if (!e.isPrimary || e.button !== 0 || drag) return;
    button.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
  }, { signal });
  button.addEventListener("pointermove", e => {
    if (!drag || drag.id !== e.pointerId) return;
    const x = e.clientX - drag.x, y = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(x, y) < 6) return;
    if (!drag.moved) button.dataset.dragging = 'true';
    drag.moved = true;
    const reach = 2.2 / Math.max(180, button.clientWidth);
    pose.yaw = horizontal * Math.tanh(x * reach);
    pose.pitch = vertical * Math.tanh(y * reach);
    wake();
  }, { signal });
  button.addEventListener("pointerup", e => {
    if (!drag || e.pointerId !== drag.id) return;
    const tap = !drag.moved && Math.hypot(e.clientX-drag.x, e.clientY-drag.y) < 6;
    release();
    if (tap && button.dispatchEvent(new CustomEvent("holder-tap", { detail: e, cancelable: true }))) toggle();
  }, { signal });
  button.addEventListener("click", e => { if (!e.detail) toggle(); }, { signal });
  button.addEventListener("lostpointercapture", release, { signal });
  button.addEventListener("pointercancel", release, { signal });
  window.addEventListener("blur", release, { signal });

  function reset() {
    release();
    cancelAnimationFrame(frame);
    if (visit === "opened") visit = "new";
    delete button.dataset.viewing;
    frame = target = pose.open = pose.yaw = pose.pitch = 0;
    button.setAttribute("aria-expanded", "false");
    button.setAttribute("aria-label", "Click to Open");
  }
  signal.addEventListener("abort", reset, { once: true });
  return {
    pose, reset,
    get showContinue() { return visit === "explored" && !target && pose.open === 0; },
  };
}
