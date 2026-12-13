import type { Db } from '../db/connection.ts';

/** Only place that changes products.current_stock. Always logs. Call inside the caller's transaction. */
export function createStockService(db: Db) {
  return {
    /** returns new stock level */
    applyDelta(productId: number, qty: number, reason: string, refId?: number): number {
      db.prepare('UPDATE products SET current_stock = ROUND(current_stock + ?, 3) WHERE id = ?').run(qty, productId);
      db.prepare('INSERT INTO stock_logs (product_id, change_qty, reason, ref_id) VALUES (?,?,?,?)').run(
        productId, qty, reason, refId ?? null,
      );
      return (db.prepare('SELECT current_stock AS s FROM products WHERE id = ?').get(productId) as { s: number }).s;
    },
  };
}
export type StockService = ReturnType<typeof createStockService>;
