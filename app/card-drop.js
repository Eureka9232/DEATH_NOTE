import * as T from "three";
import { smooth } from "./apple-physics";
import { cardTiming, fallMs, insertionMs } from "./card-timing";

const characters = ["ryuzaki", "ryuk", "misa", "rem", "near", "mello", "mikami"];
const release = .2;
// A slow initial lean flows into the quarter turn without stopping at release.
const rollProgress = t => smooth((t / .5) ** 2.1);
// Distance along Slot_01 from the first contact with the lip to the seat.
const entry = .058;

export async function loadHolder(loader) {
  const [{ scene: holder, animations }, ...cards] = await Promise.all(
    ["cardholder", ...characters].map(name => loader.loadAsync("/3d/" + name + ".glb"))
  );
  cards.forEach(({ scene }, i) => holder.getObjectByName("Slot_0" + (i + 2)).add(scene));
  holder.visible = false;
  return { holder, animations, cards: cards.map(c => c.scene) };
}

// A single draw call for sparse paper fibres moving past the tracking camera.
function makeFibres() {
  const count = 84;
  const geometry = new T.BufferGeometry();
  const positions = new T.Float32BufferAttribute(new Float32Array(count * 6), 3);
  geometry.setAttribute("position", positions);
  const lines = new T.LineSegments(geometry, new T.LineBasicMaterial({
    transparent: true, depthWrite: false, color: 0xbfb8ae,
  }));
  lines.frustumCulled = false;
  lines.visible = false;
  const seeds = Array.from({length: count}, (_, i) => ({
    x: (i * .618034 % 1) - .5,
    y: i * .35753 % 1,
    depth: .4 + .6 * (i * .8127 % 1),
  }));
  function update(distance, speed, frame, aspect) {
    lines.visible = speed > .02;
    if (!lines.visible) return;
    lines.material.opacity = .14 * speed;
    seeds.forEach(({x, y, depth}, i) => {
      const top = ((y + distance * 3 * depth) % 1 - .5) * 1.35 * frame;
      const length = (.003 + speed * speed * .053) * depth * frame;
      positions.setXYZ(i * 2, x * frame * aspect * 1.2, top, -.12);
      positions.setXYZ(i * 2 + 1, x * frame * aspect * 1.2, top - length, -.12);
    });
    positions.needsUpdate = true;
  }
  return { lines, update };
}

export function cardDrop({ holder, animations }, card, scene) {
  // Seek the GLB directly so scroll reversal and reload also move the slot bones.
  const mixer = new T.AnimationMixer(holder);
  const clip = T.AnimationClip.findByName(animations, "Close");
  const action = mixer.clipAction(clip).play();
  action.paused = true;
  const fibres = makeFibres();
  scene.add(fibres.lines);
  const first = holder.getObjectByName("Slot_01");
  const start = new T.Vector3(), scale = new T.Vector3(), rotation = new T.Quaternion();
  const target = new T.Vector3(), axis = new T.Vector3(), seated = new T.Quaternion();
  const flat = new T.Vector3(1, 1, 1);

  return (progress, anchor, book, span, aspect, open) => {
    const { fall, braking, closing } = cardTiming(progress);
    const t = .64 * fall; // The flip reaches the slot at .64 on the pose curve.
    anchor.matrixWorld.decompose(start, rotation, scale);

    // Keep the card parallel to the page and just inside the bottom of the
    // viewport. The book has to clear the top before the camera follows it.
    const exit = Math.min(t / release, 1);
    book.position.y = (.14 + span / 2) * exit ** 2;
    book.visible = t < release;
    const initialAngle = 2 * Math.atan2(rotation.z, rotation.w);
    const tilt = initialAngle * rollProgress(release);
    const halfHeight = .0428 * scale.x * Math.cos(tilt) + .02699 * scale.y * Math.sin(tilt);
    const slide = T.MathUtils.clamp(span / 2 + start.y - halfHeight - .001, 0, .012);
    start.y -= slide * smooth(exit);
    const center = smooth((t - release) / .265);
    card.position.copy(start).multiplyScalar(1 - center);
    card.scale.copy(scale).lerp(flat, center);

    // Compensate for page scale, then hold the same framing through closure.
    const settle = smooth(1 - (1 - braking) ** 1.5);
    const trackingSpan = span / scale.x;
    const frame = trackingSpan * card.scale.x;

    // Match the incoming velocity at the lip even when insertion time changes.
    const travel = Math.max(.32, .94 * trackingSpan);
    const impact = 2 * travel * insertionMs / (entry * fallMs);
    const fast = .21, slow = 1.5;
    const power = (impact - (1 - fast) * slow) / fast;
    const tail = 1 - braking;
    const insertion = fast * tail ** power + (1 - fast) * tail ** slow;
    const remaining = travel * (1 - fall * fall) + entry * insertion;
    const distance = 1 - remaining / (travel + entry);
    const speed = fall * (fast * power * tail ** (power - 1) +
      (1 - fast) * slow * tail ** (slow - 1)) / impact;

    holder.visible = t > release;
    action.time = clip.duration * closing * (1 - open);
    mixer.update(0);
    // Keep the shell centred and let the rig alone fold the two halves.
    holder.position.set(0, -.03325, 0);
    first.getWorldPosition(target);
    first.getWorldQuaternion(seated);
    axis.set(0, 1, 0).applyQuaternion(seated);
    card.position.addScaledVector(target, settle);
    holder.position.sub(target).add(card.position).addScaledVector(axis, -remaining);

    const turn = smooth((t - .16) / .46);
    card.rotation.set(2 * Math.PI * turn, .24 * Math.sin(2 * Math.PI * turn),
      initialAngle * (1 - rollProgress(t)), "ZXY");
    card.quaternion.slerp(seated, smooth((t - .49) / .14));
    fibres.update(distance, speed, frame, aspect);
    return { frame, distance };
  };
}
