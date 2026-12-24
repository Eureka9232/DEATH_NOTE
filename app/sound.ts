import { createFinaleScore, fadeMusic } from "./finale-score";

const layers = ["theme", "abyss_loop", "exile_choir_loop"] as const;
const effects = [
  "stroke", "erase", "click", "hover", "tick", "back", "ink_pen", "name_seal",
  "apple_drift", "bite_1", "bite_2", "bite_3", "bite_4", "descent", "black_ink",
  "reverse_cathedral", "cover", "page_1", "page_2", "id_flip", "tear", "excommunication",
  "quill", "scratch", "glass",
] as const;
type Effect = typeof effects[number];
type Sample = Effect | typeof layers[number];

// Theme, low air, distant choir, high-frequency cutoff.
const moods = {
  entry: [.62, .045, .025, 5200],
  apple: [.68, .08, .12, 6600],
  core: [.55, .14, .19, 4800],
  fall: [.32, .19, .09, 2800],
  black: [0, 0, 0, 600],
  cover: [.54, .08, .18, 6200],
  reading: [.53, .045, .055, 4600],
  archive: [.65, .055, .07, 7200],
  justice: [.60, .10, .14, 5800],
  conflict: [.54, .16, .23, 6400],
  decision: [.39, .09, .085, 3600],
  crown: [.56, .18, .30, 7600],
  life: [.70, .02, .035, 8500],
  credits: [.55, .035, .075, 6200],
} as const;
type Mood = keyof typeof moods;
type Active = { source: AudioBufferSourceNode; gain: GainNode };

function makeMixer() {
  const context = new AudioContext({ latencyHint: "interactive" });
  const master = context.createGain();
  const filter = context.createBiquadFilter();
  const balance = context.createStereoPanner();
  const limiter = context.createDynamicsCompressor();
  limiter.threshold.value = -7;
  limiter.knee.value = 5;
  limiter.ratio.value = 12;
  limiter.attack.value = .003;
  limiter.release.value = .22;
  master.gain.value = 0;
  master.connect(limiter).connect(context.destination);
  // Ease the sustained cello and sub-bass without thinning out object sounds.
  const bass = context.createBiquadFilter();
  bass.type = "lowshelf";
  bass.frequency.value = 145;
  bass.gain.value = -6;
  filter.Q.value = -.5;
  filter.connect(bass).connect(balance).connect(master);
  const tracks = layers.map(() => {
    const gain = context.createGain();
    gain.gain.value = 0;
    gain.connect(filter);
    return gain;
  });
  const buffers = new Map<Sample, AudioBuffer>();
  const active = new Set<Active>();
  const controller = new AbortController();
  const finale = createFinaleScore(context, master, controller.signal);
  const origin = context.currentTime;
  const fade = (param: AudioParam, value: number, duration: number) => {
    param.setTargetAtTime(value, context.currentTime, duration / 4);
  };
  function mix(mood: Mood, seconds: number) {
    // Keep the existing score audible until the selected cue is decoded.
    const solo = finale.select(mood, seconds, sceneTime, () => mix(mood, seconds));
    if (solo) {
      tracks.forEach(track => fadeMusic(context, track.gain, 0, seconds));
      if (quiet) finale.duck(true);
      return;
    }
    const [theme, low, choir, cutoff] = moods[mood];
    const gains = [theme, low, choir];
    tracks.forEach((track, i) => fadeMusic(context, track.gain, gains[i], seconds));
    fade(filter.frequency, cutoff, seconds);
  }
  async function load(name: Sample) {
    const response = await fetch("/audio/veil/" + name + ".wav", { signal: controller.signal });
    if (!response.ok) throw new Error(name);
    const buffer = await context.decodeAudioData(await response.arrayBuffer());
    if (controller.signal.aborted) return;
    buffers.set(name, buffer);
    const i = layers.findIndex(layer => layer === name);
    if (i < 0) return;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const intro = context.createGain();
    intro.gain.value = 0;
    source.connect(intro).connect(tracks[i]);
    source.start(0, (context.currentTime - origin) % buffer.duration);
    fade(intro.gain, 1, 1.4);
  }
  function play(name: Effect, volume: number, speed: number, pan: number, offset: number) {
    const buffer = buffers.get(name);
    if (!buffer || context.state !== "running") return;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = speed;
    const gain = context.createGain();
    gain.gain.value = 0;
    const paper = name === "page_1" || name === "page_2";
    fade(gain.gain, volume, paper ? .044 : .007);
    const panner = context.createStereoPanner();
    panner.pan.value = pan;
    if (paper) {
      const soften = context.createBiquadFilter();
      soften.type = "lowpass";
      soften.frequency.value = name === "page_1" ? 4200 : 3700;
      soften.Q.value = -.8;
      source.connect(soften).connect(gain);
    } else source.connect(gain);
    gain.connect(panner).connect(master);
    const voice = { source, gain };
    active.add(voice);
    source.onended = () => active.delete(voice);
    source.start(0, offset);
  }
  function release() {
    for (const voice of active) {
      fade(voice.gain.gain, 0, .12);
      voice.source.stop(context.currentTime + .15);
    }
    active.clear();
  }
  const queue = new Set<Sample>(["click", "stroke", "quill", "scratch", "hover", ...layers, ...effects]);
  for (const name of queue) {
    load(name).catch(() => {
      if (!controller.signal.aborted) console.warn("Audio unavailable", name);
    });
  }
  return {
    mix, play, release, duck: finale.duck, stopFinale: finale.stop,
    pan: (value: number) => fade(balance.pan, value, .6),
    level: (value: number) => fade(master.gain, value, .09),
    resume: () => context.state === "running" ? Promise.resolve() : context.resume(),
    suspend: () => context.suspend(),
    dispose() {
      controller.abort();
      void context.close();
    },
  };
}

let mixer: ReturnType<typeof makeMixer> | undefined;
let mood: Mood = "entry";
let sceneTime = 0;
let quiet = false;
let enabled = false;
let volume = .68;
let lastHover = -Infinity;
let pan = 0;
let suspendTimer: number | undefined;

// Remember the position even if the listener enables audio mid-scene.
export function endingPosition(ms: number, blackout: boolean) {
  sceneTime = ms / 1000;
  if (quiet === blackout) return;
  quiet = blackout;
  mixer?.duck(quiet);
}

export function soundMood(next: Mood, seconds = 2.6, offset = 0) {
  sceneTime = offset;
  quiet = false;
  if (next === mood) return;
  mood = next;
  if (enabled) mixer?.mix(next, seconds);
}

export function soundPan(value: number) {
  if (pan === value) return;
  pan = value;
  mixer?.pan(value);
}

export function cue(name: Effect, gain = .45, speed = 1, side = 0, offset = 0) {
  if (enabled && !document.hidden) mixer?.play(name, gain, speed, side, offset);
}

export function hoverSound(side = 0, rate = 1, card = false) {
  const now = performance.now();
  if (now - lastHover < 110) return;
  lastHover = now;
  cue("hover", card ? .37 : .18, rate, side);
}

export function releaseSounds() {
  mixer?.release();
  soundPan(0);
}

export function setVolume(value: number) {
  volume = value;
  if (enabled) mixer?.level(volume);
}

export async function soundEnabled(on: boolean) {
  window.clearTimeout(suspendTimer);
  enabled = on;
  if (!on) {
    mixer?.level(0);
    mixer?.stopFinale(.09);
    mixer?.release();
    suspendTimer = window.setTimeout(() => void mixer?.suspend(), 160);
    return;
  }
  mixer ??= makeMixer();
  mixer.mix(mood, 1);
  mixer.pan(pan);
  mixer.level(volume);
  await mixer.resume();
}

// Autoplay can leave a context suspended until a real user gesture.
export function resumeSound() {
  if (enabled && !document.hidden) void mixer?.resume().catch(() => {});
}

export function visibility() {
  if (!mixer) return;
  if (document.hidden) {
    mixer.release();
    void mixer.suspend();
  } else resumeSound();
}

export function disposeSound() {
  window.clearTimeout(suspendTimer);
  mood = "entry";
  sceneTime = 0;
  quiet = false;
  enabled = false;
  mixer?.dispose();
  mixer = undefined;
}
