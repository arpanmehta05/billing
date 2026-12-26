import jsQR from 'jsqr';
import { UPI_RE } from '@bill/shared';

export interface QrPhoto {
  /** the picture, shrunk to <= 600px PNG so it stays small in the DB */
  image: string;
  /** read from the QR itself, so nobody has to type it; null when the photo is not clear or is not a UPI QR */
  upiId: string | null;
  upiName: string | null;
}

function draw(img: HTMLImageElement, max: number) {
  const scale = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  return { c, px: g.getImageData(0, 0, c.width, c.height) };
}

/** "upi://pay?pa=shop@bank&pn=Shop" -> its UPI ID and name */
function parseUpi(text: string | undefined): { upiId: string; upiName: string | null } | null {
  if (!text || !/^upi:\/\//i.test(text)) return null;
  const q = new URLSearchParams(text.slice(text.indexOf('?') + 1));
  const pa = q.get('pa')?.trim();
  return pa && UPI_RE.test(pa) ? { upiId: pa, upiName: q.get('pn')?.trim() || null } : null;
}

/** a phone screenshot / photo of the shop's QR sticker */
export function readQrPhoto(file: File): Promise<QrPhoto> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      let found: ReturnType<typeof parseUpi> = null;
      for (const max of [1000, 600, 1800]) { // a QR far away needs the bigger one, a blurred one reads better small
        const { px } = draw(img, max);
        found = parseUpi(jsQR(px.data, px.width, px.height)?.data);
        if (found) break;
      }
      resolve({ image: draw(img, 600).c.toDataURL('image/png'), upiId: found?.upiId ?? null, upiName: found?.upiName ?? null });
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read image')); };
    img.src = url;
  });
}
