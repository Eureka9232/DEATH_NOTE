import * as T from "three";
import { cue, hoverSound } from "./sound";

const people = [
  {
    name: "Light Yagami", alias: "Kira", role: "Protagonist", color: "#dc8290", art: "light",
    stance: "Light believes a world ruled by fear can be just if the guilty are the only ones afraid.",
    question: "Who gets to decide what guilt means when even questioning the judge becomes a crime?",
  },
  {
    name: "L Lawliet", alias: "Ryuzaki", role: "Detective", color: "#87adea", art: "ryuzaki",
    stance: "For L, every suspicion deserves a test, even when the test puts another person at risk.",
    question: "How much of someone else’s freedom would you trade for the certainty that you were right?",
  },
  {
    name: "Ryuk", alias: "—", role: "Shinigami", color: "#cb9ee5", art: "ryuk",
    stance: "Ryuk values the freedom to watch human choices unfold without taking sides.",
    question: "Can you still call yourself a spectator if you set events in motion for your own amusement?",
  },
  {
    name: "Misa Amane", alias: "Misa-Misa", role: "Second Kira", color: "#eba3b5", art: "misa",
    stance: "Misa measures love by how much of herself she is willing to give up.",
    question: "If devotion gives your life meaning, what part of that life would you keep for yourself?",
  },
  {
    name: "Rem", alias: "—", role: "Shinigami", color: "#eee1c6", art: "rem",
    stance: "Rem believes that loving someone means protecting their right to a future, even at the cost of her own.",
    question: "How far does a duty to protect one life extend when other lives stand in the way?",
  },
  {
    name: "Near", alias: "N", role: "SPK leader", color: "#c8d2de", art: "near",
    stance: "Near insists that each person must judge right and wrong for themselves, even if the whole world agrees with Kira.",
    question: "Would you trust your own conscience if everyone around you called murder justice?",
  },
  {
    name: "Mello", alias: "M", role: "Near’s rival", color: "#f1b458", art: "mello",
    stance: "Mello measures his worth against the one person he cannot bear to lose to.",
    question: "If beating a rival becomes your purpose, who really chooses what you live for?",
  },
  {
    name: "Teru Mikami", alias: "X-Kira", role: "Kira’s proxy", color: "#b5b3bc", art: "mikami",
    stance: "For Mikami, mercy toward the guilty makes you complicit in the harm they may do next.",
    question: "What chance does a person have to change if forgiveness itself is a moral failure?",
  },
];
const ease = (t) => T.MathUtils.smoothstep(t, 0, 1);
const vec = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);

export function createArchive(
  holder,
  cards,
  camera,
  canvas,
  button,
  redraw,
  signal,
) {
  const host = button.parentElement;
  const slots = people.map((_, i) =>
    holder.getObjectByName("Slot_0" + (i + 1)),
  );
  const ui = document.createElement("div");
  ui.className = "archive-ui";
  ui.innerHTML = `<div class="archive-tip" aria-hidden="true"><canvas width="204" height="279"></canvas><span></span></div>
    <div class="archive-detail" hidden>
      <button class="archive-back" type="button">Archive</button>
      <div class="archive-count"><span></span> / ${String(people.length).padStart(2, "0")}</div>
      <button type="button" class="archive-card" aria-label="Flip card"></button>
      <article aria-live="polite" aria-atomic="true">
        <h3></h3>
        <dl><dt>Alias</dt><dd></dd><dt>Role</dt><dd></dd></dl>
        <div class="archive-stance"></div>
        <div class="archive-question"></div>
      </article>
      <nav aria-label="Characters">
        <button type="button" class="archive-previous">Previous</button>
        <button type="button" class="archive-next">Next</button>
      </nav>
    </div>`;
  host.append(ui);
  const [tip, detail] = ui.children;
  const [back, count, face, copy, nav] = detail.children;
  const [previous, next] = nav.children;
  const [title, facts, stance, question] = copy.children;
  const [alias, role] = facts.querySelectorAll("dd");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const on = (el, key, fn) => el.addEventListener(key, fn, { signal });
  const artwork = document.createElement("div");
  artwork.className = "archive-art";
  artwork.setAttribute("aria-hidden", "true");
  canvas.before(artwork);
  const frames = people.map(({ art }) => {
    const image = new Image();
    image.alt = "";
    image.decoding = "async";
    image.className = "art-" + art;
    return image;
  });
  function loadFrame(i) {
    const image = frames[i];
    if (image.src) return;
    image.src = "/archive/" + people[i].art + ".webp";
    image.decode().then(
      () => image.classList.add("ready"),
      () => image.removeAttribute("src"),
    );
  }
  const edges = [],
    lifts = people.map(() => 0);
  let hover = -1,
    selected = -1,
    goal = 0,
    progress = 0,
    flip = 0,
    side = 0,
    frame = 0,
    last = 0;
  let transition = null;
  let enlarged = false, zoom = 0;
  const swapAt = .22; // The two models pass each other while the copy is faded out.
  const hitPadding = 10;
  let dx = 0,
    dy = 0,
    targetX = 0,
    targetY = 0,
    drag = null,
    active = false;
  const portraits = cards.map((card) => {
    let image;
    card.traverse((o) => {
      if (o.material?.map) image = o.material.map.image;
    });
    return image;
  });
  const point = vec();
  const inverse = new T.Quaternion(),
    rotation = new T.Quaternion();
  function wake() {
    if (!frame) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }
  function tick(now) {
    frame = 0;
    const dt = reduced.matches ? 1 : T.MathUtils.clamp((now - last) / 1000, 0, 0.06);
    last = now;
    const approach = (v, t, s) =>
      v + Math.sign(t - v) * Math.min(Math.abs(t - v), dt / s);
    progress = approach(progress, goal, 0.94);
    flip = approach(flip, side, 0.52);
    const zoomGoal = enlarged && goal && !transition ? 1 : 0;
    zoom = reduced.matches || Math.abs(zoom - zoomGoal) < .002
      ? zoomGoal : T.MathUtils.damp(zoom, zoomGoal, zoomGoal ? 13 : 10, dt);
    const rate = drag ? 32 : targetX || targetY ? 16 : 9;
    const follow = (value, target) =>
      reduced.matches || Math.abs(value - target) < 0.0003
        ? target
        : T.MathUtils.damp(value, target, rate, dt);
    dx = follow(dx, targetX);
    dy = follow(dy, targetY);
    if (transition) {
      const was = transition.time;
      transition.time = approach(was, 1, .84);
      if (was < swapAt && transition.time >= swapAt) showProfile(selected);
      if (transition.time === 1) {
        const { exitAfter } = transition;
        transition = null;
        canvas.classList.remove("archive-switching");
        if (exitAfter) exit();
      }
    }
    let more = !!transition || progress !== goal || flip !== side || zoom !== zoomGoal || dx !== targetX || dy !== targetY;
    for (let i = 0; i < people.length; i++) {
      const target = i === hover || (i === selected && goal) ? 1 : 0;
      lifts[i] = approach(lifts[i], target, 0.19);
      more ||= lifts[i] !== target;
    }
    if (!progress && !goal && selected >= 0) {
      selected = -1;
      button.inert = false;
      button.focus({ preventScroll: true });
      detail.hidden = true;
      artwork.replaceChildren();
    }
    redraw();
    if (more && !frame) frame = requestAnimationFrame(tick);
  }
  function preview(i, x, y) {
    if (i !== hover) {
      hover = i;
      tip.classList.toggle("show", i >= 0);
      button.style.cursor = i >= 0 ? "pointer" : "";
      if (i >= 0) {
        hoverSound(x / innerWidth - .5, .87 + i * .045, true);
        loadFrame(i);
        const c = tip.firstChild;
        c.getContext("2d").drawImage(
          portraits[i],
          87,
          158,
          204,
          278,
          0,
          0,
          c.width,
          c.height,
        );
        tip.lastChild.textContent = people[i].name;
        tip.style.setProperty("--accent", people[i].color);
      }
      wake();
    }
    if (i >= 0) {
      tip.style.left = T.MathUtils.clamp(x, 82, innerWidth - 82) + "px";
      tip.style.top = (y > 172 ? y - 18 : y + 184) + "px";
    }
  }
  // Project the unraised edges. Lifting a card must never change its hit area.
  function pick(x, y) {
    if (!active || selected >= 0 || button.dataset.dragging) return -1;
    let best = -1,
      dist = Infinity;
    edges.forEach(([a, b], i) => {
      const u = (x - a.x) / (b.x - a.x);
      if (u < 0 || u > 1) return;
      // The visible strip starts at this edge and ends at the card in front.
      const d = y - (a.y + u * (b.y - a.y));
      if (d < -1) return;
      if (d < dist && d < Math.max(14, (b.x - a.x) * 0.093)) {
        dist = d;
        best = i;
      }
    });
    return best;
  }
  function showProfile(i) {
    const person = people[i];
    loadFrame(i);
    artwork.replaceChildren(frames[i]);
    loadFrame((i + 1) % people.length);
    loadFrame((i + people.length - 1) % people.length);
    detail.style.setProperty("--accent", person.color);
    count.firstElementChild.textContent = String(i + 1).padStart(2, "0");
    title.textContent = person.name;
    alias.textContent = person.alias;
    role.textContent = person.role;
    stance.textContent = person.stance;
    question.textContent = person.question;
    copy.scrollTop = 0;
  }
  function select(i) {
    if (i < 0 || selected >= 0) return;
    cue("id_flip", .55);
    preview(-1);
    selected = i;
    goal = 1;
    artwork.style.opacity = 0;
    showProfile(i);
    button.inert = true;
    detail.hidden = false;
    back.focus({ preventScroll: true });
    wake();
  }
  function changeCard(direction) {
    if (!goal || progress < 1 || transition) return;
    cue("id_flip", .5, 1.12, direction * .4);
    transition = {
      from: selected, direction, time: 0, zoom,
      pitch: dy, yaw: Math.PI * ease(flip) + dx, exitAfter: false,
    };
    canvas.classList.add("archive-switching");
    selected = (selected + direction + people.length) % people.length;
    enlarged = false;
    zoom = 0;
    releaseCard();
    side = flip = dx = dy = 0;
    wake();
  }
  on(previous, "click", () => changeCard(-1));
  on(next, "click", () => changeCard(1));
  function exit() {
    if (transition) {
      transition.exitAfter = true;
      return;
    }
    goal = side = 0;
    enlarged = false;
    releaseCard();
    wake();
  }
  on(back, "click", exit);
  function flipCard() {
    if (goal && progress === 1 && !transition) {
      cue("id_flip", .53, side ? 1.18 : 1);
      side = 1 - side;
      wake();
    }
  }
  function releaseCard() {
    const id = drag?.id;
    drag = null;
    if (id !== undefined && face.hasPointerCapture(id)) face.releasePointerCapture(id);
    targetX = targetY = 0;
    if (dx || dy) wake();
  }
  on(face, "pointerenter", (e) => {
    if (e.pointerType === "touch" || !e.isPrimary || !goal || transition) return;
    enlarged = true;
    wake();
  });
  on(face, "pointerdown", (e) => {
    if (!goal || progress !== 1 || transition || !e.isPrimary || e.button !== 0 || drag) return;
    face.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, dx, dy, moved: false };
    targetX = dx;
    targetY = dy;
  });
  on(face, "pointermove", (e) => {
    if (!goal || progress !== 1 || transition || !e.isPrimary) return;
    if (drag) {
      if (drag.id !== e.pointerId) return;
      const x = e.clientX - drag.x, y = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(x, y) < 6) return;
      drag.moved = true;
      const reach = 2.2 / Math.max(180, face.clientWidth - 2 * hitPadding);
      // Start on the same resistance curve at the current hover angle.
      const resist = (delta, start, limit) => {
        const origin = T.MathUtils.clamp(start / limit, -0.999, 0.999);
        return limit * Math.tanh(delta * reach + Math.atanh(origin));
      };
      targetX = resist(x, drag.dx, 0.68);
      targetY = resist(y, drag.dy, 0.38);
      wake();
      return;
    }
    if (reduced.matches || e.buttons || e.pointerType === "touch") return;
    const r = face.getBoundingClientRect();
    targetX = ((e.clientX - r.left) / r.width - 0.5) * 0.28;
    targetY = ((e.clientY - r.top) / r.height - 0.5) * 0.24;
    wake();
  });
  on(face, "pointerup", (e) => {
    if (drag?.id !== e.pointerId) return;
    const tap = !drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6;
    releaseCard();
    if (tap) flipCard();
  });
  on(face, "click", (e) => {
    if (!e.detail) flipCard();
  });
  on(face, "pointerleave", () => {
    enlarged = false;
    wake();
    if (!drag) releaseCard();
  });
  for (const event of ["pointercancel", "lostpointercapture"]) {
    on(face, event, (e) => {
      if (drag?.id === e.pointerId) releaseCard();
    });
  }
  on(window, "blur", () => {
    if (enlarged) {
      enlarged = false;
      wake();
    }
    releaseCard();
  });
  on(button, "pointermove", (e) => {
    if (!e.buttons && e.pointerType !== "touch")
      preview(pick(e.clientX, e.clientY), e.clientX, e.clientY);
    else preview(-1);
  });
  on(button, "pointerleave", () => preview(-1));
  on(button, "holder-tap", (e) => {
    const i = pick(e.detail.clientX, e.detail.clientY);
    if (i >= 0) {
      e.preventDefault();
      select(i);
    } else preview(-1);
  });
  let lastWheel = -Infinity, wheelDelta = 0, wheelConsumed = false;
  window.addEventListener("wheel", (e) => {
    if (e.target instanceof Element && e.target.closest(".sound-controls")) return;
    if (!goal || e.ctrlKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
    if (copy.contains(e.target) && copy.scrollHeight > copy.clientHeight) return;
    e.preventDefault();
    if (e.timeStamp - lastWheel > 180 || wheelDelta * e.deltaY < 0) {
      wheelDelta = 0;
      wheelConsumed = false;
    }
    lastWheel = e.timeStamp;
    if (transition || wheelConsumed) return;
    wheelDelta += e.deltaY * (e.deltaMode ? 40 : 1);
    if (Math.abs(wheelDelta) >= 36) {
      changeCard(Math.sign(wheelDelta));
      wheelConsumed = true;
    }
  }, { signal, passive: false });
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.target instanceof HTMLInputElement) return;
      if (selected >= 0 && e.key === "Escape") exit();
      if (!active || e.altKey || e.ctrlKey || e.metaKey)
        return;
      if (/^Arrow(Left|Right|Up|Down)$/.test(e.key)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        const forward = e.key === "ArrowUp" || e.key === "ArrowRight";
        if (selected >= 0) {
          if (!e.repeat) changeCard(forward ? 1 : -1);
          return;
        }
        const i = hover < 0 ? (forward ? 0 : people.length - 1)
          : (hover + (forward ? 1 : -1) + people.length) % people.length;
        const [a, b] = edges[i];
        preview(i, (a.x + b.x) / 2, (a.y + b.y) / 2 + 4);
      } else if (hover >= 0 && e.key === "Enter") {
        e.preventDefault();
        select(hover);
      }
    },
    { signal, capture: true },
  );
  function reset() {
    releaseCard();
    cancelAnimationFrame(frame);
    frame = 0;
    active = false;
    enlarged = false;
    zoom = 0;
    artwork.replaceChildren();
    goal = progress = side = flip = dx = dy = 0;
    hover = selected = -1;
    lifts.fill(0);
    button.inert = false;
    button.style.cursor = "";
    tip.classList.remove("show");
    transition = null;
    canvas.classList.remove("archive-switching");
    detail.hidden = true;
    for (const card of cards.slice(1)) {
      card.position.setScalar(0);
      card.quaternion.identity();
      card.scale.setScalar(1);
    }
  }
  signal.addEventListener(
    "abort",
    () => {
      reset();
      artwork.remove();
      ui.remove();
    },
    { once: true },
  );
  function render(pose, duel) {
    const W = canvas.clientWidth,
      H = canvas.clientHeight,
      portrait = W / H <= 1;
    const spread = 0.5 - 0.5 * Math.cos(pose.open * Math.PI);
    const yaw = 0.565 * spread - pose.yaw,
      pitch = 0.69 * spread + pose.pitch;
    const tan = Math.tan((camera.fov * Math.PI) / 360);
    const radius = T.MathUtils.lerp(
      camera.position.z,
      Math.max(0.155, 0.145 / camera.aspect) / (2 * tan),
      spread,
    );
    const aim = 0.009 * spread;
    camera.position
      .set(
        Math.sin(yaw) * Math.cos(pitch),
        Math.sin(pitch),
        Math.cos(yaw) * Math.cos(pitch),
      )
      .multiplyScalar(radius);
    camera.position.y += aim;
    camera.lookAt(0, aim, 0);
    camera.updateMatrixWorld();
    const px = H / (2 * tan * radius);
    button.style.width = Math.min(W, (0.099 + 0.038 * spread) * px) + "px";
    button.style.height = (0.07 + 0.047 * spread) * px + "px";
    host.style.setProperty("--case-width", button.style.width);
    active = !duel && pose.open === 1;
    if (!active && hover >= 0) preview(-1);
    const move = ease((progress - 0.34) / 0.66);
    const lower = ease((progress - 0.26) / 0.64);
    const offset = vec(0, -1, 0)
      .applyQuaternion(camera.quaternion)
      .multiplyScalar(lower * ((H / px) * 0.6 + 0.09));
    const extraction = duel ? T.MathUtils.clamp((duel.progress - .2) / .8, 0, 1) : 0;
    if (duel) {
      const drop = ease(extraction / .73);
      offset.set(0, -(H / px * .52 + .08) * drop, 0).applyQuaternion(camera.quaternion);
    }
    holder.position.add(offset);
    holder.updateMatrixWorld(true);
    const fullWidth = portrait
      ? Math.min(W * 0.84, H * 0.45)
      : Math.min(W * 0.426, H * 0.91);
    const restWidth = fullWidth * (portrait ? .72 : .76);
    const width = T.MathUtils.lerp(restWidth, fullWidth, zoom);
    const cx = portrait ? W * 0.5 : W * 0.279,
      cy = portrait ? H * 0.265 : H * 0.5;
    // Both meshes share a vertical track. Positive direction enters from above.
    const slide = transition ? 1 - (1 - transition.time) ** 2.8 : 1;
    const stride = Math.max(fullWidth * .68, (portrait ? .24 : .5) * H + fullWidth * .2);
    if (selected >= 0) {
      Object.assign(face.style, {
        width: width + 2 * hitPadding + "px",
        height: width * 0.631 + 2 * hitPadding + "px",
        left: cx + "px",
        top: cy + "px",
        pointerEvents: progress === 1 && !transition ? "auto" : "none",
      });
      const show = ease((progress - .56) / .44);
      const time = transition?.time ?? 1;
      const outgoing = time < swapAt;
      const opacity = outgoing ? 1 - ease(time / swapAt) : 1 - ((1 - time) / (1 - swapAt)) ** 3;
      const shift = (transition?.direction ?? 1) * (outgoing ? 1 : -1);
      const reveal = show * opacity;
      const depth = outgoing ? transition.zoom : zoom;
      const x = -T.MathUtils.clamp(dx, -.2, .2) * 5;
      const y = T.MathUtils.clamp(dy, -.2, .2) * 5 + shift * (1 - reveal) * 6;
      artwork.style.opacity = reveal * (1 - depth * .4);
      artwork.style.transform = `translate(${x}%, ${y}%) scale(${.92 + .08 * reveal + .035 * depth})`;
      copy.style.opacity = show * opacity;
      copy.style.transform = `translateY(${(1 - show) * 18 + shift * (1 - opacity) * 24}px)`;
      back.style.opacity = count.style.opacity = ease(progress * 3);
      nav.style.opacity = show;
      nav.inert = progress !== 1;
    }
    cards.forEach((card, i) => {
      const slot = slots[i];
      slot.getWorldPosition(point);
      slot.getWorldQuaternion(rotation);
      const axis = vec(0, 1, 0).applyQuaternion(rotation);
      point.addScaledVector(axis, i * 0.00065 * spread);
      if (active && selected < 0) {
        edges[i] = [-1, 1].map((sign) => {
          const p = vec(0.0428 * sign, 0.02699, 0)
            .applyQuaternion(rotation)
            .add(point)
            .project(camera);
          return { x: ((1 + p.x) * W) / 2, y: ((1 - p.y) * H) / 2 };
        });
      }
      const leaving = transition?.from === i;
      const chosen = i === selected || leaving;
      const lift = chosen
        ? T.MathUtils.lerp(0.009 * ease(lifts[i]), 0.056, ease(progress / 0.42))
        : 0.009 * ease(lifts[i]);
      point.addScaledVector(axis, lift);
      let scale = 1;
      if (duel && i < 2) {
        const sign = i === 0 ? -1 : 1;
        const lift = ease(extraction / .26);
        const travel = ease((extraction - .09) / .66);
        const settle = 1 - (1 - ease(extraction)) ** 1.45;
        const targetWidth = Math.min(.355 * W, .426 * H);
        const horizontal = .5 + sign * (.25 + duel.paper.travel);
        const end = vec(
          (horizontal - .5) * W / px,
          (H / px) * (.12 + .035 * (1 - settle) - duel.paper.drop[i]),
          -radius + .075 * (1 - settle),
        ).applyQuaternion(camera.quaternion).add(camera.position);
        // Release both cards from the moving slots in world space.
        point.sub(offset).addScaledVector(axis, .041 * lift);
        point.lerp(end, travel);
        rotation.slerp(camera.quaternion, travel);
        rotation.multiply(new T.Quaternion().setFromAxisAngle(vec(0, 0, 1), -sign * (.13 * Math.sin(Math.PI * settle) + duel.paper.angle)));
        const { zoom, pitch, yaw } = duel.cards[i];
        rotation.multiply(new T.Quaternion().setFromEuler(new T.Euler(pitch, yaw, 0)));
        scale = T.MathUtils.lerp(1, targetWidth * (1 + zoom * .316) / (px * .0856), settle);
      } else if (chosen) {
        const distance = leaving ? slide : slide - 1;
        const y = cy + (transition?.direction ?? 1) * distance * stride;
        const size = 1 - .42 * ease(Math.abs(distance));
        const end = vec((cx - W / 2) / px, (H / 2 - y) / px, -radius)
          .applyQuaternion(camera.quaternion)
          .add(camera.position);
        point.sub(offset).lerp(end, move);
        rotation.slerp(camera.quaternion, move);
        const pitch = leaving ? transition.pitch : dy;
        const yaw = leaving ? transition.yaw : Math.PI * ease(flip) + dx;
        rotation.multiply(
          new T.Quaternion().setFromEuler(new T.Euler(pitch * move, yaw * move, 0)),
        );
        const cardWidth = leaving ? T.MathUtils.lerp(restWidth, fullWidth, transition.zoom) : width;
        scale = T.MathUtils.lerp(1, size * cardWidth / (px * 0.0856), move);
      }
      card.position.copy(card.parent.worldToLocal(point));
      card.quaternion
        .copy(card.parent.getWorldQuaternion(inverse).invert())
        .multiply(rotation);
      card.scale.setScalar(scale);
    });
  }
  return { render, reset };
}
