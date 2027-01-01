// Draws less while nothing moves but water, clouds and smoke, which spares the battery and the graphics card. No DOM and no three.js.

const LINGER = 1000; // milliseconds at full speed after the last thing that moved
const GAP = 48; // milliseconds between two frames at rest: a little under 50, so that a screen of 60 a second shows every third and not every fourth
const FALLING = 32; // the same while rain falls close by: at 20 a second a drop falls further from one frame to the next than its streak is long, and is seen to skip

export class Idle {
  private until = 0; private drawn = -Infinity;
  /** Something moves, or is about to: full speed from the next refresh of the screen on. */
  wake(now = performance.now()) { this.until = now + LINGER; }
  /** Whether the map is at rest. Its frames then say nothing about how fast the device is. */
  resting(now: number) { return now >= this.until; }
  /** To be asked at every refresh of the screen: whether to draw this time. falling: whether rain, snow or the like is seen close by. */
  due(now: number, falling = false): boolean { if (this.resting(now) && now - this.drawn < (falling ? FALLING : GAP)) return false; this.drawn = now; return true; }
}

interface View { x: number; z: number; d: number; yaw: number; tilt: number }
const NEAR = 2e-4; // of the distance to what is looked at, or radians: well under a pixel
/** Whether the camera has come to where it was going. */
export const arrived = (cam: View, goal: View) => Math.max(Math.abs(cam.x - goal.x), Math.abs(cam.z - goal.z), Math.abs(cam.d - goal.d)) < NEAR * goal.d && Math.abs(cam.yaw - goal.yaw) < NEAR && Math.abs(cam.tilt - goal.tilt) < NEAR;
