// Runtime state shared by rendering and input: camera phase, live stones, score snapshot, and frame counter.
export const state = {
  phase: 'ready',
  cameraMode: 'end',
  stones: [],
  score: { red: 0, yellow: 0 },
  match: null,
  hudMessage: '',
  frame: 0,
};
