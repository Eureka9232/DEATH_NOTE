// Wheel steps affect just the active transition. Integrate the playback rate
// instead of multiplying the whole elapsed time when the target changes.
export function createPlayback(direction: number, fromWheel: boolean, startElapsed = 0, maxFrameMs = Infinity) {
  const start = performance.now();
  let last = start;
  let elapsed = startElapsed;
  let steps = fromWheel ? 1 : 0;
  let rate = 1;
  let target = 1;

  function advance(now: number) {
    // A frame timestamp can precede a wheel event in the same frame.
    // A slow rendering pass should not skip a chunk of the final scene.
    const delta = Math.min(maxFrameMs, Math.max(0, now - last));
    last = Math.max(last, now);
    const smoothingMs = 90;
    const blend = -Math.expm1(-delta / smoothingMs);
    elapsed += target * delta + (rate - target) * smoothingMs * blend;
    rate += (target - rate) * blend;
    return elapsed;
  }

  function wheel(sign: number) {
    advance(performance.now());
    if (sign !== direction) {
      steps = 0;
      target = 1;
      return;
    }
    steps++;
    // Steps 1–3 stay at 1×, then 1.05×, 1.35×, 1.95×, 2.85×, 4×.
    const extra = steps - 4;
    target = extra < 0 ? 1 : Math.min(4, 1.05 + .15 * extra * (extra + 1));
  }

  return { start, advance, wheel };
}
