// Single source of truth for sheet dimensions, fixed-step physics constants, curling weights, and camera/render palette; physics values remain unchanged for V2.
export const CONFIG = Object.freeze({
  sheet: Object.freeze({
    width: 4.75,
    length: 45.72,
    teeToTee: 34.75,
    sideInset: 0.16,
  }),
  house: Object.freeze({
    radius12Foot: 1.8288,
    radius8Foot: 1.2192,
    radius4Foot: 0.6096,
    buttonRadius: 0.15,
  }),
  stone: Object.freeze({
    radius: 0.145,
    // Fase 2 physics tunables (SI units).
    friction: 0.16,
    stopSpeed: 0.02,
    curlAcceleration: 0.010,
    restitution: 0.94,
    collisionIterations: 2,
    sweepFrictionMultiplier: 0.93,
    sweepCurlMultiplier: 0.55,
    sweepBrushRadius: 1.5,
    mass: 1,
  }),
  lines: Object.freeze({
    backBehindTee: 1.83,
    hogAheadOfTee: 6.40,
    hackAheadOfTee: 14.60,
    hackDepth: 0.38,
  }),
  camera: Object.freeze({
    beforeHog: 1.0,
    behindBack: 0.6,
    fullSheetPadding: 0.8,
  }),
  render: Object.freeze({
    background: '#101c2a',
    ice: '#e8f2f7',
    iceEdge: '#c8dbe5',
    rings: Object.freeze({ blue: '#377ba4', white: '#f7fafb', red: '#c84845' }),
    pebbleSeed: 93841,
    pebbleCount: 680,
  }),
  debug: Object.freeze({
    launchSpeed: 2.1,
    launchXOffset: -0.12,
    targetXOffset: 0.20,
    targetAheadOfTee: 4.0,
    resetDelay: 2.5,
    predictionStep: 1 / 30,
    predictionMaxSeconds: 30,
  }),
  shot: Object.freeze({
    weights: Object.freeze([
      Object.freeze({ name: 'DRAW', distance: 14.6, color: '#58c5a4' }),
      Object.freeze({ name: 'CONTROL', distance: 21, color: '#66a9e8' }),
      Object.freeze({ name: 'HIT', distance: 32, color: '#edb75b' }),
      Object.freeze({ name: 'PEEL', distance: 40, color: '#e87870' }),
    ]),
    aimNudge: 0.10,
    fineAimNudge: 0.05,
    sweepBrushAhead: 0.55,
    stonesPerTeam: 8,
  }),
  loop: Object.freeze({ fixedHz: 120, maxFrameDelta: 0.1 }),
});
