import type { OrderItem, OrderList } from '@bill/shared';
import { sameName } from '@bill/shared';
import type { Db } from '../db/connection.ts';
import { LABEL_SQL } from './product.service.ts';
import type { StockService } from './stock.service.ts';

const isQty = (q: unknown): q is number => typeof q === 'number' && Number.isFinite(q) && q > 0;

/** The "To order" list: what is finished, what to buy. No prices and no supplier needed. */
export function createOrderService(db: Db, stock: StockService) {
  const open = () => db.prepare(`SELECT o.id, o.product_id AS productId, o.name, o.unit, o.qty,
      p.current_stock AS currentStock FROM order_items o LEFT JOIN products p ON p.id = o.product_id
    WHERE o.status = 'open' ORDER BY o.id`).all() as OrderItem[];
  const get = (id: number) => {
    const o = open().find((x) => x.id === id);
    if (!o) throw new Error('This item is no longer on the list');
    return o;
  };
  const close = (id: number, status: 'arrived' | 'removed') =>
    db.prepare("UPDATE order_items SET status = ?, closed_at = datetime('now','localtime') WHERE id = ?").run(status, id);

  const list = (): OrderList => ({
    items: open(),
    // running low, and really known to be: items whose stock was never entered always say 0 and would fill the list
    low: db.prepare(`SELECT id AS productId, ${LABEL_SQL} AS name, unit, current_stock AS currentStock,
        MAX(1, CAST(min_stock_alert * 2 - current_stock + 0.999 AS INTEGER)) AS qty
      FROM products WHERE is_active = 1 AND current_stock <= min_stock_alert
        AND EXISTS (SELECT 1 FROM stock_logs l WHERE l.product_id = products.id AND l.reason NOT IN ('Sale', 'Cancel'))
        AND id NOT IN (SELECT product_id FROM order_items WHERE status = 'open' AND product_id IS NOT NULL)
      ORDER BY current_stock > 0, lower(name) LIMIT 30`).all() as OrderList['low'],
  });

  return {
    list,

    /** an item from Items, or anything typed. Already on the list: nothing is added twice. */
    add(input: { productId?: number | null; name?: string; qty?: number | null }): OrderList {
      const qty = input.qty ?? null;
      if (qty !== null && !isQty(qty)) throw new Error('Quantity must be greater than 0');
      const p = input.productId
        ? db.prepare(`SELECT id, ${LABEL_SQL} AS name, unit FROM products WHERE id = ? AND is_active = 1`).get(input.productId) as { id: number; name: string; unit: string } | undefined
        : undefined;
      if (input.productId && !p) throw new Error('Product not found');
      const name = p?.name ?? String(input.name ?? '').replace(/\s+/g, ' ').trim();
      if (!name) throw new Error('Item name is required');
      if (!open().some((o) => (p ? o.productId === p.id : sameName(o.name, name))))
        db.prepare('INSERT INTO order_items (product_id, name, unit, qty) VALUES (?,?,?,?)').run(p?.id ?? null, name, p?.unit ?? '', qty);
      return list();
    },

    setQty({ id, qty }: { id: number; qty: number | null }): OrderList {
      if (qty !== null && !isQty(qty)) throw new Error('Quantity must be greater than 0');
      get(id);
      db.prepare('UPDATE order_items SET qty = ? WHERE id = ?').run(qty, id);
      return list();
    },

    remove(id: number): OrderList {
      get(id);
      close(id, 'removed');
      return list();
    },

    /** "Aa gaya": stock goes up by what came. Something not in Items has no stock yet; it is only ticked off. */
    arrived({ id, qty }: { id: number; qty?: number | null }): OrderList {
      return db.transaction(() => {
        const o = get(id);
        if (o.productId) {
          if (!isQty(qty)) throw new Error('Quantity must be greater than 0');
          stock.applyDelta(o.productId, qty, 'Order', id);
        }
        close(id, 'arrived');
        return list();
      })();
    },
  };
}
export type OrderService = ReturnType<typeof createOrderService>;
