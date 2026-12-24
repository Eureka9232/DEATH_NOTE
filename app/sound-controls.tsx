"use client";

import { useEffect, useState } from "react";
import { cue, disposeSound, hoverSound, resumeSound, setVolume, soundEnabled, visibility } from "./sound";
import "./sound-controls.css";

export default function SoundControls() {
  const [on, setOn] = useState(true);
  const [level, setLevel] = useState(.68);
  const [error, setError] = useState(false);
  useEffect(() => {
    const abort = new AbortController();
    const options = { signal: abort.signal, capture: true };
    void soundEnabled(true).catch(error => {
      if (abort.signal.aborted || error.name === "NotAllowedError") return;
      setError(true);
      setOn(false);
    });
    const unlock = (event: Event) => {
      if (event.target instanceof Element && event.target.closest(".sound-controls button")) return;
      resumeSound();
    };
    document.addEventListener("pointerdown", unlock, options);
    document.addEventListener("touchend", unlock, options);
    document.addEventListener("keydown", unlock, options);
    const target = (event: Event) => {
      if (!(event.target instanceof Element) || event.target.closest(".sound-controls")) return;
      return event.target.closest("button:enabled,a[href],#name,label[for=name],.print-rotate");
    };
    document.addEventListener("pointerover", event => {
      if (event.pointerType === "touch") return;
      const item = target(event);
      if (!item || (event.relatedTarget instanceof Node && item.contains(event.relatedTarget))) return;
      if (item.matches('.holder-control[aria-expanded="true"]')) return;
      const side = event.clientX / innerWidth - .5;
      if (item.matches("[data-choice]")) {
        cue("back", .27, item.matches("[data-choice=yes]") ? .8 : 1.2, side);
      } else hoverSound(side);
    }, options);
    document.addEventListener("focusin", event => {
      if (target(event)?.matches(":focus-visible")) hoverSound();
    }, options);
    document.addEventListener("click", event => {
      const item = target(event);
      if (!item || item.matches("label,[data-ready=false],.holder-control,.archive-card,.id-model,[data-action=flip]")) return;
      cue("click", .24, item.matches("[data-choice=yes]") ? .64 : .92);
    }, options);
    const strokes = ["stroke", "quill", "scratch"] as const;
    let stroke = 0;
    let lastKey = 0;
    document.addEventListener("input", event => {
      if (!(event.target instanceof HTMLInputElement) || event.target.id !== "name") return;
      const erased = event instanceof InputEvent && event.inputType?.startsWith("delete");
      const now = performance.now();
      const gain = now - lastKey < 145 ? .105 : .165;
      lastKey = now;
      stroke = (stroke + 1) % strokes.length;
      cue(erased ? "erase" : strokes[stroke], gain, .84 + Math.random() * .28);
    }, options);
    document.addEventListener("visibilitychange", visibility, options);
    return () => {
      abort.abort();
      disposeSound();
    };
  }, []);
  async function toggle() {
    setError(false);
    setOn(!on);
    try {
      await soundEnabled(!on);
      if (!on) cue("click", .25);
    } catch {
      setError(true);
      setOn(false);
    }
  }
  return <div className="sound-controls" onMouseDown={event => {
    if (document.activeElement?.id === "name" && event.target instanceof Element && event.target.closest("button")) {
      event.preventDefault();
    }
  }}>
    <button type="button" aria-pressed={on} aria-label="Sound"
      onClick={toggle}>
      <svg width="24" height="22" viewBox="0 0 24 22" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
        {[6, 12, 20, 10, 15, 5].map((h, i) =>
          <path key={i} d={`M${2 + i * 4} ${11 - h / 2}v${h}`} />)}
      </svg>
      <span>{error ? "Retry sound" : on ? "Sound on" : "Sound off"}</span>
    </button>
    <div className="sound-volume" hidden={!on}>
      <input aria-label="Sound volume" type="range" min="0" max="1" step=".01" value={level}
        onChange={event => {
          const value = event.currentTarget.valueAsNumber;
          setLevel(value);
          setVolume(value);
        }} />
    </div>
  </div>;
}
