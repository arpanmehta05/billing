import { GSTIN_RE, RECEIPT_MODES, isIsoDate, likeEscape, normalizeMobile, todayIso } from '@bill/shared';
import type {
  Customer, CustomerInput, CustomerLedger, CustomerListQuery, CustomerListResult, LedgerEntry, MiniBill, PaymentInput,
} from '@bill/shared';
import type { Db } from '../db/connection.ts';

/** udhaar = active bills paid by 'credit' */
const DUE_BILLS = `SELECT COALESCE(SUM(total_paise), 0) FROM bills b
  WHERE b.customer_id = c.id AND b.payment_mode = 'credit' AND b.status = 'active'`;
const PAID = `SELECT COALESCE(SUM(amount_paise), 0) FROM customer_payments p WHERE p.customer_id = c.id AND p.status = 'active'`;

const COLS = `c.id, c.name, c.phone, c.address, c.gstin, c.state, c.opening_balance_paise AS openingBalancePaise, c.notes,
  c.opening_balance_paise + (${DUE_BILLS}) - (${PAID}) AS balancePaise,
  (SELECT MAX(paid_on) FROM customer_payments p WHERE p.customer_id = c.id AND p.status = 'active') AS lastPaymentOn,
  (SELECT MAX(bill_date) FROM bills b WHERE b.customer_id = c.id AND b.status = 'active') AS lastBillOn`;

type Row = Omit<Customer, 'oldestDue'>;

function clean(input: CustomerInput) {
  const name = String(input.name ?? '').replace(/\s+/g, ' ').trim();
  if (!name) throw new Error('Customer name is required');
  const phoneText = input.phone?.trim() || null;
  const phone = phoneText ? normalizeMobile(phoneText) : null;
  if (phoneText && !phone) throw new Error('Mobile number must be 10 digits (e.g. 98765 43210)');
  const gstin = input.gstin?.trim().toUpperCase() || null;
  if (gstin && !GSTIN_RE.test(gstin)) throw new Error('Invalid GSTIN');
  const opening = input.openingBalancePaise ?? 0;
  if (!Number.isInteger(opening)) throw new Error('Invalid opening balance');
  const n = (v?: string | null) => v?.trim() || null;
  return { name, phone, gstin, opening, address: n(input.address), state: n(input.state), notes: n(input.notes) };
}

export function createCustomerService(db: Db) {
  /**
   * Oldest udhaar bill not yet paid for. Payments clear the oldest udhaar first (opening balance, then bills by date),
   * which is how a shop reads a khata: "the 3 March bill is still pending".
   */
  const oldestDue = (c: Row): string | null => {
    if (c.balancePaise <= 0) return null;
    let paid = (db.prepare(`SELECT COALESCE(SUM(amount_paise), 0) n FROM customer_payments WHERE customer_id = ? AND status = 'active'`)
      .get(c.id) as { n: number }).n;
    if (c.openingBalancePaise > 0) {
      if (paid < c.openingBalancePaise) return null; // still on the old diary balance: no bill date to show
      paid -= c.openingBalancePaise;
    }
    const bills = db.prepare(`SELECT bill_date d, total_paise t FROM bills WHERE customer_id = ? AND payment_mode = 'credit'
      AND status = 'active' ORDER BY bill_date, id`).all(c.id) as { d: string; t: number }[];
    for (const b of bills) {
      if (paid < b.t) return b.d;
      paid -= b.t;
    }
    return null;
  };
  const withDue = (r: Row): Customer => ({ ...r, oldestDue: oldestDue(r) });

  const get = (id: number): Customer => {
    const r = db.prepare(`SELECT ${COLS} FROM customers c WHERE c.id = ? AND c.is_active = 1`).get(id) as Row | undefined;
    if (!r) throw new Error('Customer not found');
    return withDue(r);
  };

  const byPhone = (phone: string) =>
    db.prepare('SELECT id FROM customers WHERE phone = ? AND is_active = 1').get(phone) as { id: number } | undefined;

  const assertPhoneFree = (phone: string | null, exceptId = 0) => {
    if (!phone) return;
    const other = db.prepare('SELECT id, name FROM customers WHERE phone = ? AND is_active = 1 AND id != ?').get(phone, exceptId) as
      { id: number; name: string } | undefined;
    if (other) throw new Error(`Mobile ${phone} already belongs to ${other.name}`);
  };

  return {
    get,

    /** Suggestions while billing and the Udhaar tab list. Search matches the start of any word of the name, or any part of the mobile. */
    list({ search, dueOnly, sort = 'name', limit = 200 }: CustomerListQuery = {}): CustomerListResult {
      const where = ['c.is_active = 1'];
      const args: unknown[] = [];
      const q = String(search ?? '').trim().toLowerCase();
      if (q) {
        const digits = q.replace(/\D/g, '');
        const parts = [`(' ' || lower(c.name)) LIKE ? ESCAPE '\\'`];
        args.push(`% ${likeEscape(q)}%`);
        if (digits.length >= 3) { parts.push(`c.phone LIKE ?`); args.push(`%${digits}%`); }
        where.push(`(${parts.join(' OR ')})`);
      }
      const inner = `SELECT ${COLS} FROM customers c WHERE ${where.join(' AND ')}`;
      const due = dueOnly ? 'WHERE balancePaise > 0' : '';
      const order = sort === 'balance' ? 'balancePaise DESC, lower(name)' : 'lower(name)';
      let rows = (db.prepare(`SELECT * FROM (${inner}) ${due} ORDER BY ${order} LIMIT ?`).all(...args, limit) as Row[]).map(withDue);
      if (sort === 'oldest') {
        // nothing due goes last; among the due, the oldest pending bill first
        rows = rows.sort((a, b) => (a.oldestDue ?? (a.balancePaise > 0 ? '0000' : '9999')).localeCompare(b.oldestDue ?? (b.balancePaise > 0 ? '0000' : '9999')));
      }
      const tot = db.prepare(`SELECT COALESCE(SUM(balancePaise), 0) total, COUNT(*) n FROM (SELECT ${COLS} FROM customers c WHERE c.is_active = 1) WHERE balancePaise > 0`)
        .get() as { total: number; n: number };
      return { rows, totalDuePaise: tot.total, dueCount: tot.n };
    },

    create(input: CustomerInput): Customer {
      const c = clean(input);
      assertPhoneFree(c.phone);
      const id = db.prepare(`INSERT INTO customers (name, phone, address, gstin, state, opening_balance_paise, notes) VALUES (?,?,?,?,?,?,?)`)
        .run(c.name, c.phone, c.address, c.gstin, c.state, c.opening, c.notes).lastInsertRowid as number;
      return get(id);
    },

    update(id: number, input: CustomerInput): Customer {
      const c = clean(input);
      assertPhoneFree(c.phone, id);
      const r = db.prepare(`UPDATE customers SET name=?, phone=?, address=?, gstin=?, state=?, opening_balance_paise=?, notes=?
        WHERE id=? AND is_active=1`).run(c.name, c.phone, c.address, c.gstin, c.state, c.opening, c.notes, id);
      if (!r.changes) throw new Error('Customer not found');
      return get(id);
    },

    /**
     * Used by billing, inside its transaction. A picked customer wins; else the mobile number finds them;
     * else a new customer is saved when both name and mobile are given (walk-ins without a number stay off the list).
     * Missing address / GSTIN / state on the customer are filled from the bill.
     */
    resolveForBill(b: { customerId?: number | null; name: string | null; phone: string | null; address: string | null; gstin: string | null; state: string | null }): number | null {
      let id: number | null = null;
      if (b.customerId) id = get(b.customerId).id;
      else if (b.phone) id = byPhone(b.phone)?.id ?? null;
      if (!id && b.name && b.phone) {
        id = db.prepare('INSERT INTO customers (name, phone, address, gstin, state) VALUES (?,?,?,?,?)')
          .run(b.name, b.phone, b.address, b.gstin, b.state).lastInsertRowid as number;
      } else if (id) {
        db.prepare(`UPDATE customers SET address = COALESCE(address, ?), gstin = COALESCE(gstin, ?), state = COALESCE(state, ?),
          phone = COALESCE(phone, ?) WHERE id = ?`).run(b.address, b.gstin, b.state, b.phone && !byPhone(b.phone) ? b.phone : null, id);
      }
      return id;
    },

    /** "Payment mila": full or part. More than the balance is allowed and shows as advance. */
    addPayment(input: PaymentInput): Customer {
      const c = get(input.customerId);
      if (!Number.isInteger(input.amountPaise) || input.amountPaise <= 0) throw new Error('Enter the amount received');
      if (!(RECEIPT_MODES as readonly string[]).includes(input.mode)) throw new Error('Invalid payment mode');
      const paidOn = input.paidOn?.trim() || todayIso();
      if (!isIsoDate(paidOn)) throw new Error('Invalid date');
      if (paidOn > todayIso()) throw new Error('Payment date cannot be in the future');
      db.prepare('INSERT INTO customer_payments (customer_id, amount_paise, mode, paid_on, note) VALUES (?,?,?,?,?)')
        .run(c.id, input.amountPaise, input.mode, paidOn, input.note?.trim() || null);
      return get(c.id);
    },

    /** wrong entry: kept in the khata, struck out, no longer counted */
    cancelPayment(paymentId: number): Customer {
      const p = db.prepare('SELECT customer_id c, status s FROM customer_payments WHERE id = ?').get(paymentId) as { c: number; s: string } | undefined;
      if (!p) throw new Error('Payment not found');
      if (p.s === 'cancelled') throw new Error('Payment already cancelled');
      db.prepare("UPDATE customer_payments SET status = 'cancelled' WHERE id = ?").run(paymentId);
      return get(p.c);
    },

    /** khata: opening balance, udhaar bills and payments by date, with running balance */
    ledger(id: number): CustomerLedger {
      const customer = get(id);
      const raw = db.prepare(`
        SELECT 'bill' kind, id, bill_date date, bill_no ref, total_paise debit, 0 credit, status = 'cancelled' cancelled, created_at at, 0 seq
          FROM bills WHERE customer_id = ? AND payment_mode = 'credit'
        UNION ALL
        SELECT 'payment', id, paid_on, mode || COALESCE(' · ' || note, ''), 0, amount_paise, status = 'cancelled', created_at, 1
          FROM customer_payments WHERE customer_id = ?
        ORDER BY date, at, seq, id`) /* seq: in the same second, the sale before the money for it */.all(id, id) as (Omit<LedgerEntry, 'balancePaise' | 'cancelled' | 'debitPaise' | 'creditPaise'> &
          { debit: number; credit: number; cancelled: number })[];
      const items = new Map<number, MiniBill['items']>();
      for (const { billId, ...i } of db.prepare(`SELECT i.bill_id billId, i.name, i.qty, i.unit, i.price_paise pricePaise
          FROM bill_items i JOIN bills b ON b.id = i.bill_id WHERE b.customer_id = ? AND b.payment_mode = 'credit' ORDER BY i.id`)
        .all(id) as { billId: number; name: string; qty: number; unit: string; pricePaise: number }[]) {
        if (!items.has(billId)) items.set(billId, []);
        items.get(billId)!.push({ ...i, amountPaise: Math.round(i.qty * i.pricePaise) });
      }
      const extras = new Map((db.prepare(`SELECT id, discount_paise d, round_off_paise r FROM bills WHERE customer_id = ? AND payment_mode = 'credit'`)
        .all(id) as { id: number; d: number; r: number }[]).map((b) => [b.id, b]));
      const miniBill = (billId: number, total: number): MiniBill => {
        const list = items.get(billId) ?? [];
        const { d, r } = extras.get(billId)!;
        // what is left over is the GST added on top (0 when prices include it)
        return { items: list, discountPaise: d, roundOffPaise: r, taxPaise: total - r + d - list.reduce((s, i) => s + i.amountPaise, 0) };
      };
      let bal = customer.openingBalancePaise;
      const entries: LedgerEntry[] = [];
      if (customer.openingBalancePaise) {
        entries.push({ kind: 'opening', id: 0, date: '', ref: '', debitPaise: Math.max(bal, 0), creditPaise: Math.max(-bal, 0), balancePaise: bal, cancelled: false });
      }
      for (const r of raw) {
        if (!r.cancelled) bal += r.debit - r.credit;
        entries.push({ kind: r.kind, id: r.id, date: r.date, ref: r.ref, debitPaise: r.debit, creditPaise: r.credit, balancePaise: bal, cancelled: !!r.cancelled,
          ...(r.kind === 'bill' ? { bill: miniBill(r.id, r.debit) } : {}) });
      }
      return { customer, entries };
    },
  };
}
export type CustomerService = ReturnType<typeof createCustomerService>;
