import { GST_STATES, formatINR, fromPaise, rupeesInWords } from '@bill/shared';
import type { Bill, ShopSettings } from '@bill/shared';
import { useT } from '../i18n';
import PaymentQr, { hasPaymentQr } from './PaymentQr';

const num = (paise: number) => fromPaise(paise);

/** A4 B2B tax invoice, modelled on the sample: header, Billed-to + meta, item grid, tax summary, words, bank/terms/sign. */
export default function Invoice({ bill, shop }: { bill: Bill; shop: ShopSettings }) {
  const { t } = useT();
  // the bill's own scheme and GSTIN, saved when it was made: registering later never changes an old bill
  const gst = bill.scheme === 'regular';
  const igst = bill.interstate;
  const shopCode = bill.shopGstin?.slice(0, 2) ?? '';
  const custCode = bill.customerGstin?.slice(0, 2) ?? '';
  const custPan = bill.customerGstin?.slice(2, 12);

  // tax summary grouped by GST rate
  const byRate = new Map<number, { taxable: number; cgst: number; sgst: number; igst: number }>();
  for (const i of bill.items) {
    const g = byRate.get(i.gstRate) ?? { taxable: 0, cgst: 0, sgst: 0, igst: 0 };
    g.taxable += i.taxablePaise; g.cgst += i.cgstPaise; g.sgst += i.sgstPaise; g.igst += i.igstPaise;
    byRate.set(i.gstRate, g);
  }
  const rates = [...byRate.entries()].sort((a, b) => a[0] - b[0]);
  const qty = bill.items.reduce((s, i) => s + i.qty, 0);
  const qr = bill.status === 'active' && hasPaymentQr(shop);
  const disc = bill.items.some((i) => i.discountPaise > 0);

  return (
    <div className="invoice">
      <div className="inv-top">
        <div>
          {shopCode && <div>STATE CODE: {shopCode} {GST_STATES[shopCode] ?? ''}</div>}
          {bill.shopGstin && <div><b>GSTIN</b> {bill.shopGstin}</div>}
          {shop.pan && <div><b>PAN NO</b> {shop.pan}</div>}
        </div>
        <div className="inv-title">
          {gst ? t('invoice.tax') : t('invoice.supply')}
          {bill.scheme === 'composition' && <div className="inv-decl">{t('invoice.composition')}</div>}
        </div>
        <div className="inv-right">
          <div>({t('invoice.original')})</div>
          {shop.phone && <div>Ph: {shop.phone}</div>}
          {bill.paymentMode === 'credit' && <div className="inv-credit">({t('pay.credit').toUpperCase()})</div>}
        </div>
      </div>

      <div className="inv-shop">
        <div className="inv-name">{shop.shopName}</div>
        {shop.dealsIn && <div>{t('invoice.dealsIn')}: {shop.dealsIn}</div>}
        {shop.address && <div>{shop.address}</div>}
        {shop.email && <div>email: {shop.email}</div>}
      </div>

      <div className={`inv-parties${bill.customerGstin ? '' : ' two'}`}>
        <div className="inv-box">
          <div className="inv-cap">{t('invoice.receiver')}</div>
          {bill.customerName && <div className="inv-strong">{bill.customerName}</div>}
          {bill.customerAddress && <div>{bill.customerAddress}</div>}
          {bill.customerGstin && <div>GSTIN: {bill.customerGstin}</div>}
          {custPan && <div>PAN: {custPan}</div>}
          {(bill.customerState || custCode) && (
            <div>{t('bill.state').toUpperCase()}: {bill.customerState ?? GST_STATES[custCode]} {custCode && `· ${t('invoice.stateCode')}: ${custCode}`}</div>
          )}
          {bill.customerPhone && <div>{bill.customerPhone}</div>}
        </div>
        {bill.customerGstin && (
          <div className="inv-box">
            <div className="inv-cap">{t('invoice.consignee')}</div>
            <div className="muted-print">{t('invoice.sameAsReceiver')}</div>
          </div>
        )}
        <div className="inv-box inv-meta">
          <div><b>{t('invoice.no')}</b> {bill.billNo}</div>
          <div><b>{t('invoice.dated')}</b> {bill.billDate}</div>
          <div><b>{t('invoice.pos')}</b> {bill.customerState ?? GST_STATES[custCode] ?? GST_STATES[shopCode] ?? ''}</div>
          <div><b>{t('invoice.reverse')}</b> N</div>
          {bill.status === 'cancelled' && <div className="r-cancel">{t('bill.cancelled')}</div>}
        </div>
      </div>

      <table className="inv-items">
        <thead>
          <tr>
            <th>Sr</th><th className="l">{t('invoice.product')}</th><th>HSN/SAC</th><th>{t('col.qty')}</th><th>{t('col.unit')}</th>
            <th>{t('col.rate')}</th>
            {disc && <th>{t('invoice.disc')}</th>}
            {gst && <th>{t('invoice.taxable')}</th>}
            {gst && !igst && <><th>SGST %</th><th>{t('col.amount')}</th><th>CGST %</th><th>{t('col.amount')}</th></>}
            {gst && igst && <><th>IGST %</th><th>{t('col.amount')}</th></>}
            <th>{t('invoice.net')}</th>
          </tr>
        </thead>
        <tbody>
          {bill.items.map((i, n) => (
            <tr key={n}>
              <td>{n + 1}</td><td className="l">{i.name}</td><td>{i.hsn ?? ''}</td>
              <td className="r">{i.qty.toFixed(3)}</td><td>{i.unit.toUpperCase()}</td><td className="r">{num(i.pricePaise)}</td>
              {disc && <td className="r">{i.discountPaise ? num(i.discountPaise) : ''}</td>}
              {gst && <td className="r">{num(i.taxablePaise)}</td>}
              {gst && !igst && <><td>{i.gstRate / 2}%</td><td className="r">{num(i.sgstPaise)}</td><td>{i.gstRate / 2}%</td><td className="r">{num(i.cgstPaise)}</td></>}
              {gst && igst && <><td>{i.gstRate}%</td><td className="r">{num(i.igstPaise)}</td></>}
              <td className="r">{num(i.totalPaise)}</td>
            </tr>
          ))}
          <tr className="inv-fill"><td /><td /><td /><td /><td /><td />{disc && <td />}{gst && <td />}{gst && (igst ? <><td /><td /></> : <><td /><td /><td /><td /></>)}<td /></tr>
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={3} className="r">{t('invoice.qtyTotal')}</td>
            <td className="r">{qty.toFixed(3)}</td><td />
            <td className="r">{t('bill.total')}:</td>
            {disc && <td className="r">{num(bill.discountPaise)}</td>}
            {gst && <td className="r">{num(bill.taxablePaise)}</td>}
            {gst && !igst && <><td /><td className="r">{num(bill.sgstPaise)}</td><td /><td className="r">{num(bill.cgstPaise)}</td></>}
            {gst && igst && <><td /><td className="r">{num(bill.igstPaise)}</td></>}
            <td className="r">{num(bill.totalPaise - bill.roundOffPaise)}</td>
          </tr>
        </tfoot>
      </table>

      <div className="inv-sum">
        {gst ? (
          <table className="inv-rates">
            <thead>
              <tr><th>GST %</th><th>{t('invoice.taxable')}</th>{igst ? <th>IGST</th> : <><th>SGST</th><th>CGST</th></>}</tr>
            </thead>
            <tbody>
              {rates.map(([r, g]) => (
                <tr key={r}><td>{r}%</td><td className="r">{num(g.taxable)}</td>
                  {igst ? <td className="r">{num(g.igst)}</td> : <><td className="r">{num(g.sgst)}</td><td className="r">{num(g.cgst)}</td></>}</tr>
              ))}
              <tr className="inv-strong"><td>{t('bill.total')}</td><td className="r">{num(bill.taxablePaise)}</td>
                {igst ? <td className="r">{num(bill.igstPaise)}</td> : <><td className="r">{num(bill.sgstPaise)}</td><td className="r">{num(bill.cgstPaise)}</td></>}</tr>
            </tbody>
          </table>
        ) : <div />}
        <div className="inv-totals">
          <div className="r-row"><span>{t('invoice.beforeTax')}</span><span>{num(gst ? bill.taxablePaise : bill.totalPaise - bill.roundOffPaise)}</span></div>
          {gst && !igst && <div className="r-row"><span>{t('invoice.add')} SGST</span><span>{num(bill.sgstPaise)}</span></div>}
          {gst && !igst && <div className="r-row"><span>{t('invoice.add')} CGST</span><span>{num(bill.cgstPaise)}</span></div>}
          {gst && igst && <div className="r-row"><span>{t('invoice.add')} IGST</span><span>{num(bill.igstPaise)}</span></div>}
          <div className="r-row"><span>R/OFF</span><span>{bill.roundOffPaise >= 0 ? '+' : ''}{num(bill.roundOffPaise)}</span></div>
          <div className="r-row inv-grand"><span>{t('invoice.grand')}</span><span>{formatINR(bill.totalPaise)}</span></div>
          {bill.discountPaise > 0 && (
            <div className="r-row inv-saved">
              <span>{t('invoice.discount')}{bill.billDiscountPct > 0 ? ` (${t('bill.discount')} ${bill.billDiscountPct}%)` : ''}</span>
              <span>{formatINR(bill.discountPaise)}</span>
            </div>
          )}
        </div>
      </div>

      <div className="inv-words">{rupeesInWords(bill.totalPaise)}</div>

      <div className={`inv-foot${qr ? ' with-qr' : ''}`}>
        <div>
          {shop.bankDetails && <div className="inv-pre"><b>{t('invoice.bank')}</b>{'\n'}{shop.bankDetails}</div>}
          {shop.terms && <div className="inv-pre inv-terms"><b>{t('invoice.terms')}</b>{'\n'}{shop.terms}</div>}
        </div>
        {qr && <div className="inv-qr"><PaymentQr shop={shop} amountPaise={bill.totalPaise} note={bill.billNo} /></div>}
        <div className="inv-sign">
          <div>{t('invoice.certified')}</div>
          <div className="inv-strong">{t('invoice.for')} {shop.shopName}</div>
          <div className="inv-sigline">{t('invoice.signatory')}</div>
        </div>
      </div>
      <div className="inv-cust-sign">{t('invoice.custSign')} &nbsp; E. &amp; O.E</div>
    </div>
  );
}
