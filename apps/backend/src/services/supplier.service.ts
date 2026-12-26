import { GSTIN_RE, RECEIPT_MODES, isIsoDate, likeEscape, normalizeMobile, todayIso } from '@bill/shared';
import type {
  LedgerEntry, ReceiptMode, Supplier, SupplierGoodsInput, SupplierInput, SupplierLedger, SupplierListQuery, SupplierListResult, SupplierPaymentInput,
} from '@bill/shared';
import type { Db } from '../db/connection.ts';

/** Suppliers khata: what the shop owes. The mirror of the customer udhaar khata. */
const OWED = `SELECT COALESCE(SUM(total_paise), 0) FROM purchases p WHERE p.supplier_id = s.id AND p.on_khata = 1`;
/** goods taken on credit, entered as an amount only */
const GOODS = `SELECT COALESCE(SUM(amount_paise), 0) FROM supplier_goods g WHERE g.supplier_id = s.id AND g.status = 'active'`;
const PAID = `SELECT COALESCE(SUM(amount_paise), 0) FROM supplier_payments x WHERE x.supplier_id = s.id AND x.status = 'active'`;
const COLS = `s.id, s.name, s.phone, s.address, s.gstin, s.opening_balance_paise AS openingBalancePaise, s.notes,
  s.opening_balance_paise + (${OWED}) + (${GOODS}) - (${PAID}) AS balancePaise,
  (SELECT MAX(paid_on) FROM supplier_payments x WHERE x.supplier_id = s.id AND x.status = 'active') AS lastPaymentOn,
  (SELECT MAX(invoice_date) FROM purchases p WHERE p.supplier_id = s.id) AS lastPurchaseOn`;

const tidy = (v: unknown) => String(v ?? '').replace(/\s+/g, ' ').trim();

function clean(input: SupplierInput) {
  const name = tidy(input.name);
  if (!name) throw new Error('Supplier name is required');
  const phoneText = input.phone?.trim() || null;
  const phone = phoneText ? normalizeMobile(phoneText) : null;
  if (phoneText && !phone) throw new Error('Mobile number must be 10 digits (e.g. 98765 43210)');
  const gstin = input.gstin?.trim().toUpperCase() || null;
  if (gstin && !GSTIN_RE.test(gstin)) throw new Error('Invalid GSTIN');
  const opening = input.openingBalancePaise ?? 0;
  if (!Number.isInteger(opening)) throw new Error('Invalid opening balance');
  const n = (v?: string | null) => v?.trim() || null;
  return { name, phone, gstin, opening, address: n(input.address), notes: n(input.notes) };
}

export function createSupplierService(db: Db) {
  const get = (id: number): Supplier => {
    const r = db.prepare(`SELECT ${COLS} FROM suppliers s WHERE s.id = ? AND s.is_active = 1`).get(id) as Supplier | undefined;
    if (!r) throw new Error('Supplier not found');
    return r;
  };
  const byName = (name: string) =>
    db.prepare('SELECT id FROM suppliers WHERE lower(name) = lower(?) AND is_active = 1').get(name) as { id: number } | undefined;
  const assertNameFree = (name: string, exceptId = 0) => {
    const o = byName(name);
    if (o && o.id !== exceptId) throw new Error(`Supplier "${name}" already exists`);
  };

  const addPaymentRow = (supplierId: number, amountPaise: number, mode: ReceiptMode, paidOn: string, note: string | null, purchaseId: number | null) => {
    if (!Number.isInteger(amountPaise) || amountPaise <= 0) throw new Error('Enter the amount paid');
    if (!(RECEIPT_MODES as readonly string[]).includes(mode)) throw new Error('Invalid payment mode');
    if (!isIsoDate(paidOn)) throw new Error('Invalid date');
    if (paidOn > todayIso()) throw new Error('Payment date cannot be in the future');
    db.prepare('INSERT INTO supplier_payments (supplier_id, purchase_id, amount_paise, mode, paid_on, note) VALUES (?,?,?,?,?,?)')
      .run(supplierId, purchaseId, amountPaise, mode, paidOn, note);
  };

  return {
    get,

    /** Suppliers tab list and the purchase form's suggestions */
    list({ search, dueOnly, sort = 'name', limit = 200 }: SupplierListQuery = {}): SupplierListResult {
      const where = ['s.is_active = 1'];
      const args: unknown[] = [];
      const q = tidy(search).toLowerCase();
      if (q) {
        const digits = q.replace(/\D/g, '');
        const parts = [`(' ' || lower(s.name)) LIKE ? ESCAPE '\\'`];
        args.push(`% ${likeEscape(q)}%`);
        if (digits.length >= 3) { parts.push('s.phone LIKE ?'); args.push(`%${digits}%`); }
        where.push(`(${parts.join(' OR ')})`);
      }
      const inner = `SELECT ${COLS} FROM suppliers s WHERE ${where.join(' AND ')}`;
      const order = sort === 'balance' ? 'balancePaise DESC, lower(name)' : 'lower(name)';
      const rows = db.prepare(`SELECT * FROM (${inner}) ${dueOnly ? 'WHERE balancePaise > 0' : ''} ORDER BY ${order} LIMIT ?`)
        .all(...args, limit) as Supplier[];
      const tot = db.prepare(`SELECT COALESCE(SUM(balancePaise), 0) total, COUNT(*) n FROM (SELECT ${COLS} FROM suppliers s WHERE s.is_active = 1)
        WHERE balancePaise > 0`).get() as { total: number; n: number };
      return { rows, totalDuePaise: tot.total, dueCount: tot.n };
    },

    create(input: SupplierInput): Supplier {
      const c = clean(input);
      assertNameFree(c.name);
      const id = db.prepare('INSERT INTO suppliers (name, phone, address, gstin, opening_balance_paise, notes) VALUES (?,?,?,?,?,?)')
        .run(c.name, c.phone, c.address, c.gstin, c.opening, c.notes).lastInsertRowid as number;
      return get(id);
    },

    update(id: number, input: SupplierInput): Supplier {
      const c = clean(input);
      assertNameFree(c.name, id);
      const r = db.prepare('UPDATE suppliers SET name=?, phone=?, address=?, gstin=?, opening_balance_paise=?, notes=? WHERE id=? AND is_active=1')
        .run(c.name, c.phone, c.address, c.gstin, c.opening, c.notes, id);
      if (!r.changes) throw new Error('Supplier not found');
      return get(id);
    },

    /** used by the purchase entry, inside its transaction: picked supplier, else same name, else a new supplier */
    resolveForPurchase(p: { supplierId?: number | null; name: string; gstin: string | null }): number {
      let id = p.supplierId ? get(p.supplierId).id : byName(p.name)?.id;
      if (!id) id = db.prepare('INSERT INTO suppliers (name, gstin) VALUES (?, ?)').run(p.name, p.gstin).lastInsertRowid as number;
      else if (p.gstin) db.prepare('UPDATE suppliers SET gstin = COALESCE(gstin, ?) WHERE id = ?').run(p.gstin, id);
      return id;
    },

    /** money paid along with a purchase (same transaction as the purchase) */
    payWithPurchase(supplierId: number, purchaseId: number, amountPaise: number, mode: ReceiptMode, paidOn: string) {
      addPaymentRow(supplierId, amountPaise, mode, paidOn, null, purchaseId);
    },

    /** "Payment diya": full or part. More than the balance is allowed and shows as advance. */
    addPayment(input: SupplierPaymentInput): Supplier {
      const s = get(input.supplierId);
      addPaymentRow(s.id, input.amountPaise, input.mode, input.paidOn?.trim() || todayIso(), input.note?.trim() || null, null);
      return get(s.id);
    },

    /** "Saman liya": goods taken on credit, only the amount. No items, no stock, no GST. */
    addGoods(input: SupplierGoodsInput): Supplier {
      const s = get(input.supplierId);
      if (!Number.isInteger(input.amountPaise) || input.amountPaise <= 0) throw new Error('Enter the amount');
      const on = input.takenOn?.trim() || todayIso();
      if (!isIsoDate(on)) throw new Error('Invalid date');
      if (on > todayIso()) throw new Error('Date cannot be in the future');
      db.prepare('INSERT INTO supplier_goods (supplier_id, amount_paise, taken_on, note) VALUES (?,?,?,?)').run(s.id, input.amountPaise, on, input.note?.trim() || null);
      return get(s.id);
    },

    cancelGoods(id: number): Supplier {
      const g = db.prepare("SELECT supplier_id s FROM supplier_goods WHERE id = ? AND status = 'active'").get(id) as { s: number } | undefined;
      if (!g) throw new Error('Entry not found or already cancelled');
      db.prepare("UPDATE supplier_goods SET status = 'cancelled' WHERE id = ?").run(id);
      return get(g.s);
    },

    cancelPayment(paymentId: number): Supplier {
      const p = db.prepare('SELECT supplier_id s, status st FROM supplier_payments WHERE id = ?').get(paymentId) as { s: number; st: string } | undefined;
      if (!p) throw new Error('Payment not found');
      if (p.st === 'cancelled') throw new Error('Payment already cancelled');
      db.prepare("UPDATE supplier_payments SET status = 'cancelled' WHERE id = ?").run(paymentId);
      return get(p.s);
    },

    /** khata: opening, purchases on khata and payments by date, with running balance (what is still to pay) */
    ledger(id: number): SupplierLedger {
      const supplier = get(id);
      const raw = db.prepare(`
        SELECT 'purchase' kind, id, invoice_date date, COALESCE(invoice_no, '#' || id) ref, total_paise debit, 0 credit, 0 cancelled, created_at at, 0 seq
          FROM purchases WHERE supplier_id = ? AND on_khata = 1
        UNION ALL
        SELECT 'goods', id, taken_on, COALESCE(note, ''), amount_paise, 0, status = 'cancelled', created_at, 0
          FROM supplier_goods WHERE supplier_id = ?
        UNION ALL
        SELECT 'payment', id, paid_on, mode || CASE WHEN purchase_id IS NOT NULL THEN ' · @purchase' ELSE COALESCE(' · ' || note, '') END,
               0, amount_paise, status = 'cancelled', created_at, 1
          FROM supplier_payments WHERE supplier_id = ?
        ORDER BY date, at, seq, id`).all(id, id, id) as { kind: LedgerEntry['kind']; id: number; date: string; ref: string; debit: number; credit: number; cancelled: number }[];
      let bal = supplier.openingBalancePaise;
      const entries: LedgerEntry[] = [];
      if (bal) entries.push({ kind: 'opening', id: 0, date: '', ref: '', debitPaise: Math.max(bal, 0), creditPaise: Math.max(-bal, 0), balancePaise: bal, cancelled: false });
      for (const r of raw) {
        if (!r.cancelled) bal += r.debit - r.credit;
        entries.push({ kind: r.kind, id: r.id, date: r.date, ref: r.ref, debitPaise: r.debit, creditPaise: r.credit, balancePaise: bal, cancelled: !!r.cancelled });
      }
      return { supplier, entries };
    },
  };
}
export type SupplierService = ReturnType<typeof createSupplierService>;
