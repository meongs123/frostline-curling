// Rule engine: snapshot/restore protects the five-rock free guard zone while removeInvalidStones enforces hog, back-line, and side-boundary outcomes.
import { CONFIG } from './config.js';

const TEE_LINE_Y = CONFIG.sheet.length / 2;

export function isInFreeGuardZone(stone) {
  if (stone.out) return false;
  const y = stone.y;
  const hogY = TEE_LINE_Y + CONFIG.lines.hogAheadOfTee;
  const tee = TEE_LINE_Y;
  const distance = Math.hypot(stone.x - CONFIG.sheet.width / 2, y - tee);
  return y >= tee && y <= hogY && distance >= CONFIG.house.radius12Foot + stone.radius;
}

export function takeSnapshot(stones) {
  return stones.map((stone) => ({ stone, x: stone.x, y: stone.y, vx: stone.vx, vy: stone.vy, moving: stone.moving, stopped: stone.stopped, out: stone.out, outReason: stone.outReason, swept: stone.swept, rotation: stone.rotation }));
}

export function restoreSnapshot(snapshot) {
  for (const entry of snapshot) {
    Object.assign(entry.stone, {
      x: entry.x, y: entry.y, vx: entry.vx, vy: entry.vy,
      moving: entry.moving, stopped: entry.stopped, out: entry.out,
      outReason: entry.outReason, swept: entry.swept, rotation: entry.rotation,
    });
  }
  return snapshot.map((entry) => entry.stone);
}

export function removeInvalidStones(stones) {
  for (const stone of stones) {
    if (stone.x + stone.radius < 0 || stone.x - stone.radius > CONFIG.sheet.width) {
      stone.out = true;
      stone.outReason = 'side';
    } else if (stone.y + stone.radius < TEE_LINE_Y - CONFIG.lines.backBehindTee) {
      stone.out = true;
      stone.outReason = 'back-line';
    } else if (stone.stopped && stone.y - stone.radius > TEE_LINE_Y + CONFIG.lines.hogAheadOfTee) {
      stone.out = true;
      stone.outReason = 'short-of-hog';
    }
  }
  return stones;
}

function fgzProtectedBeforeShot(snapshot, shootingTeam) {
  return snapshot
    .filter((entry) => {
      const { stone, x, y, out } = entry;
      if (stone.color === shootingTeam || out) return false;
      const hogY = TEE_LINE_Y + CONFIG.lines.hogAheadOfTee;
      const distance = Math.hypot(x - CONFIG.sheet.width / 2, y - TEE_LINE_Y);
      return y >= TEE_LINE_Y && y <= hogY && distance >= CONFIG.house.radius12Foot + stone.radius - 1e-12;
    })
    .map(({ stone }) => stone);
}

/** Restore the complete pre-shot position on a FGZ violation and remove the delivered stone. */
export function enforceFiveRockRule(stones, snapshot, shootingTeam, deliveredStone) {
  const protectedStones = fgzProtectedBeforeShot(snapshot, shootingTeam);
  const movedProtected = protectedStones.some((guard) => {
    const prior = snapshot.find((entry) => entry.stone === guard);
    return guard.out || Math.hypot(guard.x - prior.x, guard.y - prior.y) > 1e-6;
  });
  if (!movedProtected) return { violation: false, stones };
  restoreSnapshot(snapshot);
  if (deliveredStone) {
    deliveredStone.out = true;
    deliveredStone.outReason = 'fgz-violation';
    deliveredStone.moving = false;
    deliveredStone.stopped = true;
  }
  return { violation: true, stones };
}

export function shotCountsForFiveRockRule(match) {
  // Rule applies to the first five delivered stones of every end, combined by both teams.
  return match.shotsInEnd < 5;
}
