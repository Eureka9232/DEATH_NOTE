import { cue, endingPosition, releaseSounds, soundMood } from "./sound";
import { archiveStepMs, fallMs, insertionMs } from "./card-timing";
import { choiceStep } from "./finale";
import { recoilMs } from "./glass";
import { acceptanceClock } from "./acceptance-time";
import { pageStarts, rosesMs } from "./ascension";
import type { StoryProgress } from "./story-progress";

type Verdict = StoryProgress["verdict"];

// Alternate paper textures, speed and contact point. A fast fan needs
// less gain per leaf as several tails are audible at once.
let paperIndex = 0;
function paperTurn(direction: number, speed = 1, volume = .21) {
  const i = paperIndex++ % 6;
  const rate = [.91, 1.06, .99, .89, 1.08, .96][i];
  const layered = i === 2 || i === 5;
  const pan = direction * .26;
  cue(i % 2 ? "page_2" : "page_1", volume * (layered ? .76 : 1), rate * speed, pan, .006 * (i % 3));
  // A second, slower rustle trails the leading edge on heavier turns.
  if (layered) cue(i === 2 ? "page_2" : "page_1", volume * .34, .79 * speed, -pan, .038);
}

// Position is relative to blackout: apple poses are negative, the book starts at 1.
export function scorePosition(position: number, verdict: Verdict) {
  if (position <= -6) soundMood("entry");
  else if (position < -2) soundMood("apple");
  else if (position < 0) soundMood("core");
  else if (position === 0) soundMood("black", .7);
  else if (position === 1) soundMood("cover");
  else if (position <= 4) soundMood("reading");
  else if (position <= 6) soundMood("archive");
  else if (position < choiceStep - 2) soundMood("justice");
  else if (position < choiceStep) soundMood("conflict");
  else if (position === choiceStep) soundMood("decision");
  else if (position === choiceStep + 1) soundMood(verdict === "yes" ? "crown" : "life", undefined, Infinity);
  else soundMood("credits");
}

export function scoreTransition(from: number, to: number, duration: number,
  start: number, verdict: Verdict, impact: number, reduced: boolean) {
  const backwards = from > to;
  const clock = Math.max(from, to);
  const accepting = !backwards && to === choiceStep + 1 && verdict === "yes";
  const sceneTime = (elapsed: number) => accepting ? acceptanceClock(elapsed) : elapsed;
  let previous = start ? sceneTime(start * duration) : -1;
  if (backwards) {
    releaseSounds();
    scorePosition(to, verdict);
    if (!start && (clock <= 1 || clock > 5)) cue("back", .33);
  } else if (to === 0) soundMood("fall", 1.3);
  else if (to === choiceStep + 1) soundMood(verdict === "yes" ? "crown" : "life", undefined, start * duration / 1000);
  else if (to === choiceStep + 2) {
    if (start * duration >= recoilMs || reduced) soundMood("credits");
  } else scorePosition(to, verdict);

  // Use the actual visual clock. Scroll acceleration, restores and skips never queue timers.
  return (progress: number) => {
    const elapsed = progress * duration;
    const now = sceneTime(elapsed);
    const crossed = (ms: number) => previous < ms && now >= ms;
    const hit = (ms: number) => crossed(ms) && (now - ms < 320 || duration < 1800);
    if (clock >= 2 && clock <= 5 && crossed(0)) {
      if (clock === 2) cue("cover", .54, backwards ? 1.18 : 1);
      else paperTurn(backwards ? -1 : 1, backwards ? 1.06 : 1);
    }
    if (backwards) {
      if (clock < -1 && crossed(duration * .39)) cue("erase", .27, .68);
    } else if (to < 0) {
      const bites = ["bite_1","bite_2","bite_3","bite_4"] as const;
      if (to === -5 && crossed(0)) cue("apple_drift", .44);
      if (to >= -4 && crossed(duration * .39 - 32)) cue(bites[to + 4], .82);
    } else if (to === 0) {
      if (!reduced && hit(0)) cue("descent", .58);
      if (crossed(impact)) {
        cue("black_ink", .85);
        soundMood("black", 2.5);
      }
    } else if (to === 1 && crossed(380)) {
      cue("reverse_cathedral", .55, 1, 0, reduced ? 2.24 : 0);
    } else if (to === 5 && crossed(duration * .7)) cue("id_flip", .34);
    else if (to === 6) {
      if (hit(0)) cue("apple_drift", .4, .55);
      if (hit(fallMs)) cue("id_flip", .55, .84);
      if (hit(fallMs + insertionMs)) cue("cover", .42);
      if (crossed(archiveStepMs - 110)) cue("click", .36, .62);
    } else if (to >= 7 && to < choiceStep) {
      if (crossed(duration * (to === 7 ? .69 : .55))) cue("ink_pen", .27, .82);
      if (to === 7 && hit(0)) cue("name_seal", .5);
    } else if (to === choiceStep) {
      if (hit(240)) cue("tear", .42, .66, -.35);
      if (hit(880)) cue("page_2", .36, .91, .35);
      if (hit(1250)) cue("excommunication", .67);
      if (crossed(2840)) cue("tick", .42, .62);
    } else if (to === choiceStep + 1) {
      endingPosition(elapsed, verdict === "yes" && now >= 29600 && now < rosesMs);
      if (verdict === "yes") {
        if (hit(430)) cue("cover", .45);
        pageStarts.forEach((ms, index) => {
          if (hit(ms)) paperTurn(1, 1 + index * .021, .185 / (1 + index * .14));
        });
        if (hit(8750)) cue("excommunication", .66);
        if (hit(19850)) cue("reverse_cathedral", .43);
        for (const ms of [22400,22850,23250,23850,24250]) {
          if (hit(ms)) cue("ink_pen", .18, .85);
        }
        for (const ms of [24900,27600,29300]) if (hit(ms)) cue("name_seal", .46);
      } else {
        if (hit(300)) cue("back", .36, .58);
        for (let ms = 4750; ms < 16200; ms += 1000) {
          if (hit(ms)) cue("tick", .33, ms % 2000 === 750 ? 1.15 : .86);
        }
        if (hit(16950)) cue("apple_drift", .36);
        if (hit(17750)) cue("tick", .5, .58);
        if (hit(19300)) cue("reverse_cathedral", .19, 1.5);
      }
    } else if (to === choiceStep + 2) {
      if (crossed(110)) {
        cue("glass", .51, .89);
        cue("back", .45, .65);
      }
      if (crossed(recoilMs)) soundMood("credits");
    } else if (to > choiceStep + 2 && crossed(0)) cue("id_flip", .32);
    previous = now;
  };
}
