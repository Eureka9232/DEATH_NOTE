// Only stretch the page fan. Visuals and paper sounds share the same scene clock.
const start = 6500;
const end = 11050;
const stretch = 1.8;
export const extraReadingMs = Math.round((end - start) * (stretch - 1));

export function acceptanceClock(elapsed: number) {
  if (elapsed <= start) return elapsed;
  if (elapsed >= end + extraReadingMs) return elapsed - extraReadingMs;
  return start + (elapsed - start) / stretch;
}

export function acceptanceTime(sceneMs: number) {
  if (sceneMs <= start) return sceneMs;
  if (sceneMs >= end) return sceneMs + extraReadingMs;
  return start + (sceneMs - start) * stretch;
}
