import type { Db } from '../db/connection.ts';

/** Only place that changes products.current_stock. Always logs. Call inside the caller's transaction. */
export function createStockService(db: Db) {
  /** stock was entered at least once (opening stock or a purchase); before that the real number is unknown */
  const isCounted = (productId: number) =>
    !!db.prepare("SELECT 1 FROM stock_logs WHERE product_id = ? AND reason NOT IN ('Sale', 'Cancel') LIMIT 1").get(productId);

  return {
    /** returns new stock level */
    applyDelta(productId: number, qty: number, reason: string, refId?: number): number {
      db.prepare('UPDATE products SET current_stock = ROUND(current_stock + ?, 3) WHERE id = ?').run(qty, productId);
      db.prepare('INSERT INTO stock_logs (product_id, change_qty, reason, ref_id) VALUES (?,?,?,?)').run(
        productId, qty, reason, refId ?? null,
      );
      return (db.prepare('SELECT current_stock AS s FROM products WHERE id = ?').get(productId) as { s: number }).s;
    },

    /** What is really in the shop, counted by hand: stock becomes exactly this, and is tracked from now on. */
    setCount(productId: number, count: number): void {
      const { s } = db.prepare('SELECT current_stock AS s FROM products WHERE id = ?').get(productId) as { s: number };
      this.applyDelta(productId, Math.round((count - s) * 1000) / 1000, 'Count');
    },

    /** Sold on a bill. An item added on the spot, stock never entered, stays at 0 instead of going below. Returns new stock level. */
    sell(productId: number, qty: number, billId: number): number {
      return this.applyDelta(productId, isCounted(productId) ? -qty : 0, 'Sale', billId);
    },

    /** Bill cancelled: puts back exactly what that bill took out (nothing for items that were not counted then). */
    unsell(billId: number): void {
      const taken = db.prepare("SELECT product_id AS productId, -SUM(change_qty) AS qty FROM stock_logs WHERE reason = 'Sale' AND ref_id = ? GROUP BY product_id")
        .all(billId) as { productId: number; qty: number }[];
      for (const t of taken) this.applyDelta(t.productId, t.qty, 'Cancel', billId);
    },
  };
}
export type StockService = ReturnType<typeof createStockService>;
