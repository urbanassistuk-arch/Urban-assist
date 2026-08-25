/**
 * A spring, because gesture-driven motion cannot be a CSS transition.
 *
 * CSS transitions and @keyframes interpolate from a value fixed at the moment
 * they start. Grab a sheet mid-flight and they cannot follow the finger — they
 * finish, then react. A spring animates from wherever the thing currently *is*
 * and carries the velocity it currently *has*, so it can be re-targeted or
 * reversed at any frame without a jump or a velocity discontinuity.
 *
 * Apple's two designer-facing parameters, not the physics triplet:
 *   damping  1.0 = critically damped, settles with no overshoot (default)
 *            <1  = overshoots. Earn it with a flick; never on a plain open.
 *   response      seconds to reach the target. NOT a duration — a spring has
 *                 no fixed duration; settle time emerges from the parameters.
 *
 * Integrated with semi-implicit Euler at a fixed sub-step so behaviour does not
 * change with frame rate (a 120Hz phone and a throttled tab agree).
 */

export interface SpringOptions {
  from: number;
  to: number;
  /** px/s, signed. Hand it the raw pointer velocity at release. */
  velocity?: number;
  /** 1 = no overshoot. ~0.8 for momentum-carrying gestures. */
  damping?: number;
  /** Seconds to target. Lower = snappier. */
  response?: number;
  onFrame: (value: number) => void;
  onRest?: () => void;
}

export interface SpringHandle {
  /** Halt where it is. Returns the live value + velocity so a gesture can take over. */
  stop: () => { value: number; velocity: number };
  /** Aim somewhere new without losing the current value or velocity. */
  retarget: (to: number, velocity?: number) => void;
}

const STEP = 1 / 240; // fixed sub-step, seconds
const REST_DISTANCE = 0.4; // px
const REST_VELOCITY = 0.4; // px/s

export function spring({
  from,
  to,
  velocity = 0,
  damping = 1,
  response = 0.35,
  onFrame,
  onRest,
}: SpringOptions): SpringHandle {
  let value = from;
  let target = to;
  let v = velocity;
  let raf = 0;
  let last = 0;
  let carry = 0;

  const omega = (2 * Math.PI) / response;

  const settle = () => {
    value = target;
    v = 0;
    onFrame(value);
    raf = 0;
    onRest?.();
  };

  // Reduced motion is not "no feedback" — the drag itself still tracked the
  // finger 1:1. It is the *unrequested* travel that gets cut, so land on the
  // resolved state immediately rather than animating toward it.
  if (prefersReducedMotion()) {
    onFrame(target);
    onRest?.();
    return { stop: () => ({ value: target, velocity: 0 }), retarget: () => {} };
  }

  const tick = (now: number) => {
    // Clamped so a backgrounded tab does not resume with a huge dt and explode.
    const dt = Math.min((now - last) / 1000, 0.064);
    last = now;
    carry += dt;

    while (carry >= STEP) {
      const a = -(omega * omega) * (value - target) - 2 * damping * omega * v;
      v += a * STEP;
      value += v * STEP;
      carry -= STEP;
    }

    if (Math.abs(value - target) < REST_DISTANCE && Math.abs(v) < REST_VELOCITY) {
      settle();
      return;
    }
    onFrame(value);
    raf = requestAnimationFrame(tick);
  };

  last = performance.now();
  raf = requestAnimationFrame(tick);

  return {
    stop() {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      return { value, velocity: v };
    },
    retarget(next, nextVelocity) {
      target = next;
      if (nextVelocity !== undefined) v = nextVelocity;
      if (!raf) {
        last = performance.now();
        carry = 0;
        raf = requestAnimationFrame(tick);
      }
    },
  };
}

/**
 * Where a flick would come to rest, so we can pick the target the gesture was
 * *aiming at* rather than the one it happened to be nearest when released.
 *
 * This is the exponential-decay form Apple ships in the Designing Fluid
 * Interfaces sample — not the v²/(2a) from a physics textbook, which decelerates
 * differently and feels wrong next to native scrolling.
 */
export function project(velocity: number, decelerationRate = 0.998): number {
  return ((velocity / 1000) * decelerationRate) / (1 - decelerationRate);
}

/**
 * Progressive resistance past a boundary. A hard stop reads as frozen; this
 * reads as "still listening, but there is nothing more this way".
 */
export function rubberband(overshoot: number, dimension: number, constant = 0.55): number {
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
  );
}
