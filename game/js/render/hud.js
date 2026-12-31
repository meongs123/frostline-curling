// Single-source broadcast scoreboard; weight names, calibrated m/s labels, charge and sweep controls live in the touch bar.
import { drawScoreboard } from './scoreboard.js';
export function drawHud(ctx, viewport, geometry, match) {
  drawScoreboard(ctx, viewport, match);
}
