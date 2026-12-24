// Close-up framing for the 3D model, independent of the vertical travel of the scene.
export const appleFov = 33;
export const appleDistance = .196;
export const flight = 3.25;
export const inkDuration = 4.15;
const gravity = 9.80665;
const rimHeight = 790 / 1080;
const clamp = (x: number) => Math.min(1, Math.max(0, x));
export function smooth(x: number) {
  const t = clamp(x);
  return t*t*(3 - 2*t);
}

export function freeFall(screenHeight: number, fruitSize: number) {
  // Follow the core for three viewport heights. Leave room for it to clear
  // the opening even on tall screens, where the apple is relatively small.
  const screenPath = (rimHeight - .5) * screenHeight + .412 * fruitSize;
  const cameraPath = 3 * screenHeight;
  const pixelsPerMetre = (screenPath + cameraPath) / (.5 * gravity * flight ** 2);

  // Let the apple move down the screen from the first frame. The camera
  // follows the rest of the trajectory and eases to a stop at the rim.
  const drift = .32 * screenPath;
  const brakingPath = screenPath - drift;
  const impactSpeed = gravity * flight;

  function sample(seconds: number) {
    const progress = clamp(seconds / flight);
    const t = progress * flight;
    const depth = progress ** 2;
    const distance = .5 * gravity * t ** 2 * pixelsPerMetre;
    const follow = distance - drift * depth;
    const brake = clamp((follow - cameraPath + brakingPath) / (2 * brakingPath));
    const drop = drift * depth + brakingPath * brake ** 2;
    const camera = distance - drop;
    // Increase the exposure with the falling speed, independently of camera
    // braking. Clear the motion trail only once the apple is below the rim.
    const velocity = gravity * t / impactSpeed;
    const blur = velocity ** 1.8 * (1 - smooth((seconds - flight) / .32));
    return {
      progress,
      depth,
      camera: camera / screenHeight,
      blur,
      drop,
      rim: rimHeight * screenHeight + cameraPath - camera,
    };
  }
  // Start the ink when the descending core reaches the lip, before its
  // centre crosses it. Both positions include the same camera offset.
  const contactDistance = cameraPath + (rimHeight - .5) * screenHeight - .1 * fruitSize;
  const inkStart = Math.sqrt(2 * contactDistance / (gravity * pixelsPerMetre));
  return { sample, inkStart };
}
