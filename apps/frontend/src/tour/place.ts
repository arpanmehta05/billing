export interface Box { top: number; left: number; width: number; height: number }

const GAP = 14;
const PAD = 6;

export const sameBox = (a: Box | null, b: Box) => !!a && a.top === b.top && a.left === b.left && a.width === b.width && a.height === b.height;

/** the frame around one or more things on the screen, kept inside the window */
export function boxAround(els: Element[]): Box {
  const rs = els.map((e) => e.getBoundingClientRect());
  const top = Math.max(Math.min(...rs.map((r) => r.top)) - PAD, 2);
  const left = Math.max(Math.min(...rs.map((r) => r.left)) - PAD, 2);
  const right = Math.min(Math.max(...rs.map((r) => r.right)) + PAD, window.innerWidth - 2);
  const bottom = Math.min(Math.max(...rs.map((r) => r.bottom)) + PAD, window.innerHeight - 2);
  return { top, left, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
}

/** the card goes below, above, right or left of the frame, wherever it fits; else into the bottom right corner */
export function placeCard(box: Box, card: HTMLElement): { top: number; left: number } {
  const w = card.offsetWidth, h = card.offsetHeight, W = window.innerWidth, H = window.innerHeight;
  const x = Math.min(Math.max(box.left, 12), W - w - 12);
  const y = Math.min(Math.max(box.top, 12), H - h - 12);
  const right = box.left + box.width, bottom = box.top + box.height;
  if (bottom + GAP + h < H) return { top: bottom + GAP, left: x };
  if (box.top - GAP - h > 0) return { top: box.top - GAP - h, left: x };
  if (right + GAP + w < W) return { top: y, left: right + GAP };
  if (box.left - GAP - w > 0) return { top: y, left: box.left - GAP - w };
  return { top: H - h - 12, left: W - w - 12 };
}
