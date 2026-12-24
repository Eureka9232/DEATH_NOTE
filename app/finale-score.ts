import { extraReadingMs } from "./acceptance-time";

// Interpolate power rather than volume so two overlapping themes don't dip
// in the middle. Short ramps can be interrupted even during a quick reversal.
export function fadeMusic(context: AudioContext, gain: AudioParam, target: number, seconds: number) {
  const now = context.currentTime;
  const start = gain.value;
  gain.cancelScheduledValues(now);
  gain.setValueAtTime(start, now);
  if (start === target) return;
  for (let i = 1; i <= 32; i++) {
    const t = i / 32;
    const angle = t * t * (3 - 2 * t) * Math.PI / 2;
    const level = Math.hypot(start * Math.cos(angle), target * Math.sin(angle));
    gain.linearRampToValueAtTime(i === 32 ? target : level, now + seconds * t);
  }
}

// The first pass follows the scene. Only the coda repeats while the visitor
// lingers on the last frame. Credits have a continuous electronic pulse.
const cues = {
  crown: { file: "crown", repeat: 36.5 + extraReadingMs / 1000, blend: 1.1, level: .58 },
  life: { file: "dawn", repeat: 17.1, blend: 2, level: .58 },
  credits: { file: "signal", repeat: 0, blend: .04, level: .52 },
};
type Cue = keyof typeof cues;

function loopBuffer(input: AudioBuffer, cue: Cue) {
  let buffer = input;
  // Bring the opening choir back after the final cello phrase. Repeating
  // the last two bars alone would make the held end screen sound frantic.
  if (cue === "crown") {
    // Sustain the choir through the longer page fan without changing pitch.
    const extra = Math.round(input.sampleRate * extraReadingMs / 1000);
    const cut = Math.round(input.sampleRate * 10);
    const cross = Math.round(input.sampleRate * 1.3);
    const overlap = Math.round(input.sampleRate * .9);
    const extension = Math.round(input.sampleRate * 13);
    buffer = new AudioBuffer({
      numberOfChannels: input.numberOfChannels, sampleRate: input.sampleRate,
      length: input.length + extra + extension - overlap,
    });
    for (let channel = 0; channel < input.numberOfChannels; channel++) {
      const samples = buffer.getChannelData(channel);
      const original = input.getChannelData(channel);
      samples.set(original.subarray(0, cut));
      samples.set(original.subarray(cut - extra), cut);
      for (let i = 0; i < cross; i++) {
        const angle = i / cross * Math.PI / 2;
        samples[cut + i] = original[cut + i] * Math.cos(angle) + samples[cut + i] * Math.sin(angle);
      }
      const join = input.length + extra - overlap;
      for (let i = 0; i < overlap; i++) {
        const t = i / overlap;
        samples[join + i] = samples[join + i] * (1 - t) + original[i] * t;
      }
      samples.set(original.subarray(overlap, extension), input.length + extra);
    }
  }
  const { repeat, blend } = cues[cue];
  const start = Math.round(repeat * buffer.sampleRate);
  const count = Math.round(blend * buffer.sampleRate);
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const samples = buffer.getChannelData(channel);
    for (let i = 0; i < count; i++) {
      const t = i / count * Math.PI / 2;
      const tail = samples.length - count + i;
      samples[tail] = samples[tail] * Math.cos(t) + samples[start + i] * Math.sin(t);
    }
  }
  return buffer;
}

export function createFinaleScore(context: AudioContext, master: GainNode, signal: AbortSignal) {
  const buffers = new Map<Cue, AudioBuffer>();
  const loading = new Set<Cue>();
  let selected: Cue | undefined;
  let current: { cue: Cue; source: AudioBufferSourceNode; gain: GainNode } | undefined;
  let onReady: (() => void) | undefined;

  async function prepare(cue: Cue) {
    if (loading.has(cue) || buffers.has(cue)) return;
    loading.add(cue);
    try {
      const response = await fetch("/audio/finale/" + cues[cue].file + ".mp3", { signal });
      if (!response.ok) throw new Error(cue);
      const buffer = await context.decodeAudioData(await response.arrayBuffer());
      if (signal.aborted) return;
      buffers.set(cue, loopBuffer(buffer, cue));
      if (selected === cue) onReady?.();
    } catch {
      if (!signal.aborted) console.warn("Finale music unavailable", cue);
    } finally {
      loading.delete(cue);
    }
  }

  function stop(seconds: number) {
    if (current) {
      fadeMusic(context, current.gain.gain, 0, seconds);
      current.source.stop(context.currentTime + seconds + .05);
    }
    current = undefined;
    selected = undefined;
    onReady = undefined;
  }

  function select(mood: string, seconds: number, offset: number, ready: () => void) {
    const cue = mood === "crown" || mood === "life" || mood === "credits" ? mood : undefined;
    if (mood === "decision") {
      void prepare("crown");
      void prepare("life");
    }
    if (cue && cue !== "credits") void prepare("credits");
    if (!cue) {
      stop(seconds);
      return false;
    }
    selected = cue;
    onReady = undefined;
    if (cue === current?.cue) return true;
    const buffer = buffers.get(cue);
    if (!buffer) {
      onReady = ready;
      void prepare(cue);
      return !!current;
    }
    stop(seconds);
    selected = cue;
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = cues[cue].repeat + cues[cue].blend;
    source.loopEnd = buffer.duration;
    gain.gain.value = 0;
    source.connect(gain).connect(master);
    source.onended = () => gain.disconnect();
    current = { cue, source, gain };
    source.start(0, offset >= buffer.duration ? source.loopStart : offset);
    fadeMusic(context, gain.gain, cues[cue].level, seconds);
    return true;
  }

  return {
    select, stop,
    duck(quiet: boolean) {
      if (current?.cue === "crown") {
        fadeMusic(context, current.gain.gain, quiet ? 0 : cues.crown.level, quiet ? 1.2 : 2.3);
      }
    },
  };
}
