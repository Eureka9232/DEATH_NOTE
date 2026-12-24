"use client";

import AppleStory, { createAppleLoader } from "./apple-story";
import { cue, releaseSounds, soundMood } from "./sound";
import { clearProgress, readProgress, saveProgress, type StoryProgress } from "./story-progress";
import { useEffect, useRef, useState } from "react";

const fullName = /^[\p{L}][\p{L}\p{M}'’-]*(?:\s+\p{L}[\p{L}\p{M}'’-]*){2}$/u;
type Screen = { stage: "loading" | "intro" }
  | { stage: "entry"; restored?: boolean }
  | { stage: "final"; name?: string; resume?: StoryProgress };

export default function Home() {
  const [run, setRun] = useState(0);
  function restart() {
    releaseSounds();
    soundMood("entry");
    clearProgress();
    setRun(current => current + 1);
  }
  return <Experience key={run} restart={restart} />;
}

function Experience({ restart }: { restart: () => void }) {
  const [screen, setScreen] = useState<Screen>({ stage: "loading" });
  const { stage } = screen;
  const [apple] = useState(createAppleLoader);
  const [name, setName] = useState("");
  const [attempted, setAttempted] = useState(false);
  const [engaged, setEngaged] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const ready = fullName.test(name.trim());
  const showHint = attempted && !ready && stage === "entry";

  useEffect(() => {
    let timer: number | undefined;
    const frame = requestAnimationFrame(() => {
      const saved = readProgress();
      if (saved?.stage === "story") {
        setScreen({ stage: "final", resume: saved });
      } else if (saved?.stage === "entry") {
        soundMood("entry");
        setScreen({ stage: "entry", restored: true });
      } else {
        soundMood("entry");
        setScreen({ stage: "intro" });
        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        timer = window.setTimeout(() => {
          saveProgress({ stage: "entry" });
          setScreen({ stage: "entry" });
        }, reduced ? 0 : 1750);
      }
    });
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (stage === "intro" || stage === "entry") void apple.load();
  }, [apple, stage]);
  useEffect(() => () => apple.dispose(), [apple]);

  useEffect(() => {
    if (stage === "entry" && window.matchMedia("(pointer: fine)").matches) {
      input.current?.focus({ preventScroll: true });
    }
  }, [stage]);

  return (
    <main className={stage} data-restored={screen.stage === "final" ? !!screen.resume : screen.stage === "entry" && !!screen.restored}>
      <div className="paper" aria-hidden="true" />
      <div className="logo" role="img" aria-label="Death Note" />
      <div className="masthead" aria-hidden="true">
        <div className="emblems" />
        <div className="ornaments" />
      </div>
      <form
        inert={stage !== "entry"}
        onSubmit={(event) => {
          event.preventDefault();
          if (stage !== "entry") return;
          if (!ready) {
            setAttempted(true);
            input.current?.focus({ preventScroll: true });
            return;
          }
          cue("name_seal", .65);
          input.current?.blur();
          saveProgress({ stage: "story", step: 0, name: name.trim() });
          setScreen({ stage: "final", name: name.trim() });
          setName("");
        }}
      >
        <label htmlFor="name" onClick={() => setEngaged(true)}>Enter your full name</label>
        <input
          id="name"
          ref={input}
          value={name}
          onPointerDown={() => setEngaged(true)}
          onBlur={() => setEngaged(false)}
          onChange={(event) => {
            setEngaged(true);
            setName(event.target.value);
          }}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="go"
          aria-invalid={showHint}
          aria-describedby={showHint ? "name-hint" : undefined}
        />
        <div className="underline" data-hidden={engaged || !!name || stage === "final"} aria-hidden="true" />
        <div id="name-hint" role="status">
          {showHint && <span>Use three words, like <em>Aki No Yoru</em>.</span>}
        </div>
        <button type="submit" data-ready={ready}>Enter to start</button>
      </form>
      <div className="ink" aria-hidden="true" />
      <div className="prompt-window">
        <div className="end" aria-hidden={stage !== "final"}>
          <span>scroll</span>
        </div>
      </div>
      {screen.stage === "final" && <AppleStory apple={apple} restart={restart} resume={screen.resume} name={screen.name ?? screen.resume?.name} />}
    </main>
  );
}
