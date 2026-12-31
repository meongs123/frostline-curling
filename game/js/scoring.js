// Curling scoring: distanceToButton and scoreEnd rank only stones in the house, resolve shot-rock count, and preserve hammer on a blank end.
import { CONFIG } from './config.js';

export function distanceToButton(stone, button = { x: CONFIG.sheet.width / 2, y: CONFIG.sheet.length / 2 }) {
  return Math.hypot(stone.x - button.x, stone.y - button.y);
}

export function isInHouse(stone) {
  return distanceToButton(stone) < CONFIG.house.radius12Foot + stone.radius - 1e-12;
}

/** One team scores: every in-house stone closer than the opponent's nearest stone. */
export function scoreEnd(stones) {
  const eligible = stones.filter((stone) => !stone.out && isInHouse(stone));
  const red = eligible.filter((stone) => stone.color === 'red').sort((a, b) => distanceToButton(a) - distanceToButton(b));
  const yellow = eligible.filter((stone) => stone.color === 'yellow').sort((a, b) => distanceToButton(a) - distanceToButton(b));
  const redNearest = red[0] ? distanceToButton(red[0]) : Infinity;
  const yellowNearest = yellow[0] ? distanceToButton(yellow[0]) : Infinity;
  let winner = null;
  let points = 0;
  if (redNearest < yellowNearest) {
    winner = 'red';
    points = red.filter((stone) => distanceToButton(stone) < yellowNearest).length;
  } else if (yellowNearest < redNearest) {
    winner = 'yellow';
    points = yellow.filter((stone) => distanceToButton(stone) < redNearest).length;
  }
  return { red: winner === 'red' ? points : 0, yellow: winner === 'yellow' ? points : 0, winner, points, redNearest, yellowNearest };
}
