const progressKey = "death-note:progress:v1";

export type StoryProgress = {
  stage: "story";
  step: number;
  name?: string;
  print?: number;
  seenPrints?: number;
  verdict?: "yes" | "no";
  transition?: { direction: -1 | 1; progress: number };
};
type SavedProgress = StoryProgress | { stage: "entry" };

export function readProgress(): SavedProgress | undefined {
  try {
    const saved: SavedProgress | null = JSON.parse(sessionStorage.getItem(progressKey) ?? "null");
    if (saved?.stage === "entry") return { stage: "entry" };
    if (saved?.stage !== "story" || !Number.isSafeInteger(saved.step) || saved.step < 0) return;
    const name = typeof saved.name === "string" ? saved.name : undefined;
    const verdict = saved.verdict === "yes" || saved.verdict === "no" ? saved.verdict : undefined;
    const story: StoryProgress = { stage: "story", step: saved.step, name, verdict };
    if (Number.isSafeInteger(saved.print)) story.print = saved.print;
    if (Number.isSafeInteger(saved.seenPrints)) story.seenPrints = saved.seenPrints;
    const transition = saved.transition;
    if ((transition?.direction === -1 || transition?.direction === 1)
      && typeof transition.progress === "number" && transition.progress > 0 && transition.progress < 1) {
      return { ...story, transition };
    }
    return story;
  } catch {
    // Storage can be disabled or cleared independently of the page.
  }
}

export function clearProgress() {
  try {
    sessionStorage.removeItem(progressKey);
  } catch {
    // Storage can be disabled.
  }
}

export function saveProgress(progress: SavedProgress) {
  try {
    sessionStorage.setItem(progressKey, JSON.stringify(progress));
  } catch {
    // Allow the story to continue if storage is unavailable.
  }
}
