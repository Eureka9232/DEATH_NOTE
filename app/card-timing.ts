export const fallMs = 3520;
export const insertionMs = 1400;
const closeMs = 1100;
export const archiveStepMs = fallMs + insertionMs + closeMs;

// Both the 3D card and the archive titles follow the same reversible clock.
export function cardTiming(progress: number) {
  const elapsed = Math.max(0, progress * archiveStepMs);
  const fall = Math.min(1, elapsed / fallMs);
  const braking = Math.max(0, Math.min(1, (elapsed - fallMs) / insertionMs));
  const closing = Math.max(0, (elapsed - fallMs - insertionMs) / closeMs);
  return { fall, braking, closing };
}
