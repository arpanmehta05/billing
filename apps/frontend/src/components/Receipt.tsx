import type { ReactNode } from 'react';
import { formatINR } from '@bill/shared';
import type { Bill, ShopSettings } from '@bill/shared';
import { useT } from '../i18n';
import Invoice from './Invoice';
import PaymentQr, { hasPaymentQr } from './PaymentQr';
import PrintPreview from './PrintPreview';

interface Props {
  bill: Bill;
  shop: ShopSettings;
  onClose: () => void;
  /** extra buttons in the toolbar (New bill, Cancel bill) */
  children?: ReactNode;
  /** strip shown under the toolbar, e.g. negative stock warning */
  notice?: ReactNode;
}

export function Thermal({ bill, shop }: { bill: Bill; shop: ShopSettings }) {
  const { t } = useT();
  const gst = bill.scheme === 'regular'; // as saved on the bill
  return (
    <div className="receipt">
      <div className="r-center r-strong">{shop.shopName}</div>
      {shop.address && <div className="r-center">{shop.address}</div>}
      {shop.phone && <div className="r-center">{shop.phone}</div>}
      {bill.shopGstin && <div className="r-center">GSTIN: {bill.shopGstin}</div>}
      <div className="r-center r-strong r-gap">{gst ? t('invoice.tax') : t('invoice.supply')}</div>
      {bill.scheme === 'composition' && <div className="r-center r-small">{t('invoice.composition')}</div>}
      {bill.status === 'cancelled' && <div className="r-center r-cancel">{t('bill.cancelled')}</div>}
      <div className="r-row"><span>{bill.billNo}</span><span>{bill.billDate}</span></div>
      {bill.customerName && (
        <div className="r-billed">
          <div className="r-label">{t('bill.billedTo')}</div>
          <div className="r-strong">{bill.customerName}</div>
          {bill.customerAddress && <div>{bill.customerAddress}</div>}
          {bill.customerGstin && <div>GSTIN: {bill.customerGstin}</div>}
          {bill.customerState && <div>{t('bill.state')}: {bill.customerState}</div>}
          {bill.customerPhone && <div>{bill.customerPhone}</div>}
        </div>
      )}
      <hr />
      {bill.items.map((i, n) => (
        <div key={n} className="r-item">
          <div>{i.name}</div>
          <div className="r-row">
            <span>{i.qty} {i.unit} × {formatINR(i.pricePaise)}{gst ? ` (${i.gstRate}%)` : ''}</span>
            <span>{formatINR(i.totalPaise)}</span>
          </div>
          {i.discountPaise > 0 && <div className="r-row"><span>  {t('invoice.disc')}</span><span>-{formatINR(i.discountPaise)}</span></div>}
        </div>
      ))}
      <hr />
      {gst && (
        <>
          <div className="r-row"><span>{t('bill.taxable')}</span><span>{formatINR(bill.taxablePaise)}</span></div>
          {bill.interstate ? (
            <div className="r-row"><span>IGST</span><span>{formatINR(bill.igstPaise)}</span></div>
          ) : (
            <>
              <div className="r-row"><span>{t('bill.cgst')}</span><span>{formatINR(bill.cgstPaise)}</span></div>
              <div className="r-row"><span>{t('bill.sgst')}</span><span>{formatINR(bill.sgstPaise)}</span></div>
            </>
          )}
        </>
      )}
      {bill.roundOffPaise !== 0 && (
        <div className="r-row"><span>{t('bill.roundoff')}</span><span>{formatINR(bill.roundOffPaise)}</span></div>
      )}
      <div className="r-row r-total"><span>{t('bill.total')}</span><span>{formatINR(bill.totalPaise)}</span></div>
      {bill.discountPaise > 0 && (
        <div className="r-row"><span>{t('invoice.discount')}{bill.billDiscountPct > 0 ? ` (${bill.billDiscountPct}%)` : ''}</span><span>{formatINR(bill.discountPaise)}</span></div>
      )}
      <div className="r-row"><span>{t('bill.payment')}</span><span>{t(`pay.${bill.paymentMode}`)}</span></div>
      {bill.status === 'active' && hasPaymentQr(shop) && (
        <div className="r-qr"><PaymentQr shop={shop} amountPaise={bill.totalPaise} note={bill.billNo} size={132} /></div>
      )}
      <div className="r-center r-gap">{t('invoice.thanks')}</div>
    </div>
  );
}

/** Full-screen bill preview: whole bill visible (fit to screen), toolbar always on top with Print / Save PDF. */
export default function Receipt({ bill, shop, onClose, children, notice }: Props) {
  const a4 = shop.printFormat === 'a4';
  return (
    <PrintPreview title={bill.billNo} subtitle={bill.customerName ?? ''} pdfName={bill.billNo} phone={bill.customerPhone} a4={a4}
      onClose={onClose} notice={notice} actions={children} deps={bill}>
      {a4 ? <Invoice bill={bill} shop={shop} /> : <Thermal bill={bill} shop={shop} />}
    </PrintPreview>
  );
}
