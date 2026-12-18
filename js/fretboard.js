// SVG fretboard. High e on top, as you see the neck when you look down at it.

import { MAX_FRET, STRING_LABELS } from './theory.js';

const W = 980, NUT = 62, RIGHT = 14, TOP = 24, GAP = 27;
const H = TOP + 5 * GAP + 44;
const FW = (W - NUT - RIGHT) / MAX_FRET;

export const fx = f => (f === 0 ? NUT - 22 : NUT + (f - 0.5) * FW);
export const sy = s => TOP + (5 - s) * GAP;

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// dots: [{ s, f, label, cls }]; win: [lo, hi] fret window to shade; hl: Set of strings to highlight
export function fretboard({ dots = [], win = null, hl = null } = {}) {
  let o = `<svg viewBox="0 0 ${W} ${H}" class="fb" role="img" aria-label="Fretboard">`;
  const boardTop = TOP - 12, boardH = 5 * GAP + 24;
  if (win) {
    const x0 = win[0] === 0 ? NUT - 40 : NUT + (win[0] - 1) * FW;
    const x1 = NUT + Math.min(win[1], MAX_FRET) * FW;
    o += `<rect class="win" x="${x0 - 3}" y="${boardTop - 6}" width="${x1 - x0 + 6}" height="${boardH + 12}" rx="9"/>`;
  }
  o += `<rect class="board" x="${NUT}" y="${boardTop}" width="${W - NUT - RIGHT}" height="${boardH}" rx="3"/>`;
  const midY = TOP + 2.5 * GAP;
  for (const f of [3, 5, 7, 9, 15]) o += `<circle class="inlay" cx="${fx(f)}" cy="${midY}" r="6"/>`;
  o += `<circle class="inlay" cx="${fx(12)}" cy="${TOP + 1.5 * GAP}" r="6"/><circle class="inlay" cx="${fx(12)}" cy="${TOP + 3.5 * GAP}" r="6"/>`;
  for (let f = 1; f <= MAX_FRET; f++) {
    const x = NUT + f * FW;
    o += `<line class="fret" x1="${x}" y1="${boardTop}" x2="${x}" y2="${boardTop + boardH}"/>`;
  }
  o += `<rect class="nut" x="${NUT - 5}" y="${boardTop}" width="6" height="${boardH}" rx="1"/>`;
  for (let s = 0; s < 6; s++) {
    const y = sy(s);
    const on = hl && hl.has(s);
    o += `<line class="string${on ? ' hl' : ''}" x1="${NUT - 40}" y1="${y}" x2="${W - RIGHT}" y2="${y}" stroke-width="${(2.4 - s * 0.32).toFixed(2)}"/>`;
    o += `<text class="slabel${on ? ' hl' : ''}" x="10" y="${y + 4}">${STRING_LABELS[s]}</text>`;
  }
  for (let f = 1; f <= MAX_FRET; f++) {
    const mark = [3, 5, 7, 9, 12, 15].includes(f);
    o += `<text class="fnum${mark ? ' mark' : ''}" x="${fx(f)}" y="${H - 10}" text-anchor="middle">${f}</text>`;
  }
  for (const d of dots) {
    const label = d.label == null ? '' : esc(d.label);
    const small = label.length > 2 ? ' small' : '';
    o += `<g class="dot ${d.cls || ''}" transform="translate(${fx(d.f)},${sy(d.s)})"><circle r="11.5"/>`;
    if (label) o += `<text class="${small.trim()}" text-anchor="middle" y="4">${label}</text>`;
    o += '</g>';
  }
  return o + '</svg>';
}
