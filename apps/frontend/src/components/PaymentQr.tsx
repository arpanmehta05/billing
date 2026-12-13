import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { formatINR, upiLink } from '@bill/shared';
import type { ShopSettings } from '@bill/shared';
import { useT } from '../i18n';

/** true when the shop has a QR to print */
export const hasPaymentQr = (shop: ShopSettings) => shop.showPaymentQr && !!(shop.upiId || shop.paymentQr);

/**
 * Payment QR for a bill. With a UPI ID the QR carries the bill amount, so the customer just scans and confirms.
 * Without one it falls back to the owner's uploaded QR image (customer types the amount).
 * Generated locally (no internet needed). Black on white so it scans after a LaserJet print.
 */
export default function PaymentQr({ shop, amountPaise, note, size = 112 }: { shop: ShopSettings; amountPaise: number; note?: string; size?: number }) {
  const { t } = useT();
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    if (!shop.upiId) { setSrc(shop.paymentQr); return; }
    let live = true;
    QRCode.toDataURL(upiLink(shop.upiId, shop.upiName ?? shop.shopName, amountPaise, note), {
      errorCorrectionLevel: 'M', margin: 1, width: size * 3, color: { dark: '#000000', light: '#ffffff' },
    }).then((d) => live && setSrc(d)).catch(() => live && setSrc(shop.paymentQr));
    return () => { live = false; };
  }, [shop.upiId, shop.upiName, shop.shopName, shop.paymentQr, amountPaise, note, size]);

  if (!src) return null;
  return (
    <div className="pay-qr">
      <img src={src} width={size} height={size} alt="UPI payment QR" />
      <div className="pay-qr-text">
        <b>{t('qr.scan')}</b>
        {shop.upiId && amountPaise > 0 && <span className="pay-qr-amt">{formatINR(amountPaise)}</span>}
        {shop.upiId && <span className="pay-qr-id">{shop.upiId}</span>}
      </div>
    </div>
  );
}
