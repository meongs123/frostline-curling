import { CONFIG } from './config.js';
// Match flow: createMatch owns ends, hammer, and alternating delivery; completeShot commits settled scoring and advances end state.
import { scoreEnd } from './scoring.js';

export function createMatch({ firstHammer = 'yellow', playerTeam = 'red' } = {}) {
  const hammer = firstHammer;
  return {
    endsToPlay: 8,
    end: 1,
    hammer,
    playerTeam,
    currentTeam: hammer === 'red' ? 'yellow' : 'red',
    shotsInEnd: 0,
    scores: { red: 0, yellow: 0 },
    ends: [],
    complete: false,
    lastEndResult: null,
  };
}

export function otherTeam(team) { return team === 'red' ? 'yellow' : 'red'; }

/** Advance after one delivered stone; resolve scoring and hammer at the end's 16th shot. */
export function completeShot(match, stones) {
  if (match.complete) return null;
  match.shotsInEnd += 1;
  if (match.shotsInEnd < CONFIG.shot.stonesPerTeam * 2) {
    match.currentTeam = otherTeam(match.currentTeam);
    return null;
  }

  const result = scoreEnd(stones);
  match.ends.push({ end: match.end, red: result.red, yellow: result.yellow, winner: result.winner, points: result.points });
  match.scores.red += result.red;
  match.scores.yellow += result.yellow;
  match.lastEndResult = result;
  if (result.winner) match.hammer = otherTeam(result.winner);
  match.shotsInEnd = 0;

  if (match.end >= match.endsToPlay) {
    if (match.scores.red !== match.scores.yellow) {
      match.complete = true;
      match.currentTeam = null;
      return result;
    }
    match.end += 1; // tied after eight: continue with extra ends until a winner
  } else {
    match.end += 1;
  }
  match.currentTeam = match.hammer === 'red' ? 'yellow' : 'red';
  return result;
}
