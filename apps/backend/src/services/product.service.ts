import { CATEGORIES, EXPIRY_SOON_DAYS, GST_RATES, isIsoDate, UNITS, cleanAliases, expandWord, itemLabel, likeEscape, normalizeSearch, searchWords } from '@bill/shared';
import type { Product, ProductImportResult, TaxCheck, ProductInput, ProductListQuery, ProductListResult } from '@bill/shared';
import type { Db } from '../db/connection.ts';
import { rupees, toCsv } from './csv.ts';
import { createStockService } from './stock.service.ts';

/** times sold = active bill lines for this item; ranks search results (best sellers first) */
const SOLD = `(SELECT COUNT(*) FROM bill_items bi JOIN bills b ON b.id = bi.bill_id
  WHERE bi.product_id = products.id AND b.status = 'active')`;

const COLS = `id, name, barcode, hsn, unit,
  sale_price_paise AS salePricePaise, purchase_price_paise AS purchasePricePaise,
  current_stock AS currentStock, min_stock_alert AS minStockAlert, gst_rate AS gstRate,
  aliases, size, category, expiry_date AS expiryDate, ${SOLD} AS soldCount`;

/** name + size, as printed on bills (bill lines keep a copy, so later edits never change old bills) */
export const LABEL_SQL = `name || coalesce(' ' || size, '')`;

/** everything a typed word may match, lower-case, with a leading space so '% word%' = "a word starts with" */
const HAY = `' ' || replace(replace(replace(replace(replace(replace(lower(
  name || ' ' || coalesce(size, '') || ' ' || coalesce(aliases, '') || ' ' || coalesce(barcode, '') || ' ' || coalesce(hsn, '')),
  '"', ''), '''', ''), '-', ' '), '(', ' '), ')', ' '), ',', ' ')`;

const isInt = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0;
const isQty = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0;

function clean(input: ProductInput) {
  const name = String(input.name ?? '').replace(/\s+/g, ' ').trim();
  if (!name) throw new Error('Name is required');
  if (!(UNITS as readonly string[]).includes(input.unit)) throw new Error('Invalid unit');
  if (!(GST_RATES as readonly number[]).includes(input.gstRate)) throw new Error('Invalid GST rate');
  if (!isInt(input.salePricePaise) || !isInt(input.purchasePricePaise)) throw new Error('Invalid price');
  if (!isQty(input.minStockAlert)) throw new Error('Invalid minimum stock');
  const opening = input.openingStock ?? 0;
  if (!isQty(opening)) throw new Error('Invalid opening stock');
  const size = String(input.size ?? '').replace(/\s+/g, ' ').trim() || null;
  if (size && size.length > 30) throw new Error('Size is too long (30 letters max)');
  const category = input.category || null;
  if (category && !(CATEGORIES as readonly string[]).includes(category)) throw new Error('Invalid category');
  const expiryDate = input.expiryDate || null;
  if (expiryDate && !isIsoDate(expiryDate)) throw new Error('Invalid expiry date');
  return {
    ...input,
    name,
    barcode: input.barcode?.trim() || null,
    hsn: input.hsn?.trim() || null,
    aliases: cleanAliases(input.aliases),
    size,
    category,
    expiryDate,
    opening,
  };
}

function rethrow(e: unknown): never {
  if ((e as { code?: string }).code === 'SQLITE_CONSTRAINT_UNIQUE') throw new Error('Barcode already exists');
  throw e;
}

/** items a GST bill can't be made right for: no HSN code, or 0% GST (hardware/sanitary is almost all 18%) */
const MISSING_TAX = `hsn IS NULL OR trim(hsn) = '' OR gst_rate = 0`;

export function createProductService(db: Db) {
  const stock = createStockService(db);
  /**
   * Same name + size already used by another active item (case, quotes and extra spaces ignored).
   * "CPVC Elbow" + 3/4" and "CPVC Elbow 3/4"" (size typed into the name) count as the same item.
   */
  const findSame = (label: string, exceptId = 0) => {
    const key = normalizeSearch(label);
    const rows = db.prepare(`SELECT id, ${LABEL_SQL} AS label FROM products WHERE is_active = 1 AND id != ? AND lower(name) LIKE ? ESCAPE '\\'`)
      .all(exceptId, `%${likeEscape(key.split(' ')[0] ?? '')}%`) as { id: number; label: string }[];
    return rows.find((r) => normalizeSearch(r.label) === key);
  };
  const assertUniqueName = (label: string, exceptId = 0) => {
    const dup = findSame(label, exceptId);
    if (dup) throw new Error(`"${dup.label}" already exists. Edit that item instead of adding it again.`);
  };

  return {
    /** GST readiness: how many active items still need an HSN code or a GST rate */
    taxCheck(): TaxCheck {
      return db.prepare(`SELECT COUNT(*) AS total,
          COALESCE(SUM(hsn IS NULL OR trim(hsn) = ''), 0) AS noHsn, COALESCE(SUM(gst_rate = 0), 0) AS zeroGst
        FROM products WHERE is_active = 1`).get() as TaxCheck;
    },
    /**
     * Search: every typed word must match the start of a word in name / aliases / barcode / HSN, in any order.
     * Local words expand to their synonyms ("kohni" also finds "elbow"). Results: names starting with the
     * first word, then best sellers, then A-Z. With no search text, sort='popular' lists best sellers first.
     */
    list({ search, lowStock, sort, excludeId, category, expiring, missingTax, page = 1, limit = 50 }: ProductListQuery = {}): ProductListResult {
      const where = ['is_active = 1'];
      const args: unknown[] = [];
      const words = searchWords(search ?? '');
      for (const w of words) {
        // what was typed may be the start of a word ("elb" -> elbow); a synonym must be a whole word,
        // or "tonti" -> "tap" would also find "Teflon Tape"
        const alts = expandWord(w);
        where.push(`(${alts.map(() => `(${HAY} || ' ') LIKE ? ESCAPE '\\'`).join(' OR ')})`);
        args.push(...alts.map((a) => (a === w ? `% ${likeEscape(a)}%` : `% ${likeEscape(a)} %`)));
      }
      if (lowStock) where.push('current_stock <= min_stock_alert');
      if (missingTax) where.push(`(${MISSING_TAX})`);
      if (excludeId) { where.push('id != ?'); args.push(excludeId); }
      if (category === 'none') where.push('category IS NULL');
      else if (category) { where.push('category = ?'); args.push(category); }
      if (expiring) where.push(`expiry_date IS NOT NULL AND expiry_date <= date('now', 'localtime', '+${EXPIRY_SOON_DAYS} days')`);
      const w = where.join(' AND ');
      const total = (db.prepare(`SELECT COUNT(*) AS n FROM products WHERE ${w}`).get(...args) as { n: number }).n;
      let order = 'lower(name)';
      const orderArgs: unknown[] = [];
      if (expiring) {
        order = 'expiry_date, lower(name)';
      } else if (words.length) {
        order = `(lower(name) LIKE ? ESCAPE '\\') DESC, soldCount DESC, lower(name), lower(coalesce(size, ''))`;
        orderArgs.push(`${likeEscape(words[0])}%`);
      } else if (sort === 'popular') {
        order = 'soldCount DESC, lower(name)';
      } else {
        order = `lower(name), lower(coalesce(size, ''))`;
      }
      const rows = db
        .prepare(`SELECT ${COLS} FROM products WHERE ${w} ORDER BY ${order} LIMIT ? OFFSET ?`)
        .all(...args, ...orderArgs, limit, (Math.max(page, 1) - 1) * limit) as Product[];
      return { rows, total };
    },

    findByBarcode(code: string): Product | undefined {
      return db.prepare(`SELECT ${COLS} FROM products WHERE barcode = ? AND is_active = 1`).get(code) as
        | Product
        | undefined;
    },

    create(input: ProductInput): Product {
      const p = clean(input);
      assertUniqueName(itemLabel(p));
      try {
        return db.transaction(() => {
          const id = db
            .prepare(
              `INSERT INTO products (name, barcode, hsn, unit, sale_price_paise, purchase_price_paise,
                 current_stock, min_stock_alert, gst_rate, aliases, size, category, expiry_date) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
            )
            .run(p.name, p.barcode, p.hsn, p.unit, p.salePricePaise, p.purchasePricePaise, p.opening, p.minStockAlert, p.gstRate,
              p.aliases, p.size, p.category, p.expiryDate)
            .lastInsertRowid as number;
          if (p.opening > 0)
            db.prepare(`INSERT INTO stock_logs (product_id, change_qty, reason) VALUES (?, ?, 'Opening')`).run(id, p.opening);
          return db.prepare(`SELECT ${COLS} FROM products WHERE id = ?`).get(id) as Product;
        })();
      } catch (e) {
        rethrow(e);
      }
    },

    update(id: number, input: ProductInput): Product {
      const p = clean(input);
      assertUniqueName(itemLabel(p), id);
      const counted = input.countedStock;
      if (counted !== undefined && !isQty(counted)) throw new Error('Invalid stock');
      try {
        db.transaction(() => {
          const r = db
            .prepare(
              `UPDATE products SET name=?, barcode=?, hsn=?, unit=?, sale_price_paise=?, purchase_price_paise=?,
                 min_stock_alert=?, gst_rate=?, aliases=?, size=?, category=?, expiry_date=? WHERE id=? AND is_active=1`,
            )
            .run(p.name, p.barcode, p.hsn, p.unit, p.salePricePaise, p.purchasePricePaise, p.minStockAlert, p.gstRate,
              p.aliases, p.size, p.category, p.expiryDate, id);
          if (!r.changes) throw new Error('Product not found');
          if (counted !== undefined) stock.setCount(id, counted);
        })();
      } catch (e) {
        rethrow(e);
      }
      return db.prepare(`SELECT ${COLS} FROM products WHERE id = ?`).get(id) as Product;
    },

    /**
     * CSV import: adds every good row in one go; a bad or duplicate row is skipped with the reason,
     * the rest still go in. An item that is already there gets the stock from the file (and the purchase price, if it
     * had none); its other details are left alone. With no stock in the row it is skipped. rowNo = line in the file, so the shop can find and fix it.
     * itemNo comes from our own exported list: Excel turns a size like 3/4 into a date, the number still finds the item.
     * The name must match too, in case the list is from another shop's laptop.
     */
    importMany(rows: { rowNo: number; itemNo?: number; input: ProductInput }[]): ProductImportResult {
      if (!Array.isArray(rows) || rows.length > 5000) throw new Error('Import 1 to 5000 rows at a time');
      const out: ProductImportResult = { added: 0, updated: 0, skipped: [] };
      const done = new Set<number>(); // the same item twice in one file: the second one is reported
      db.transaction(() => {
        for (const { rowNo, itemNo, input } of rows) {
          try {
            const p = clean(input);
            const byNo = itemNo
              ? db.prepare('SELECT id, name FROM products WHERE id = ? AND is_active = 1').get(itemNo) as { id: number; name: string } | undefined
              : undefined;
            const same = byNo && normalizeSearch(byNo.name) === normalizeSearch(p.name) ? byNo : findSame(itemLabel(p));
            if (same) {
              if (done.has(same.id)) throw new Error('This item already exists earlier in the file');
              if (input.openingStock === undefined) throw new Error('Item already exists and stock is blank in the file, nothing changed');
              stock.setCount(same.id, p.opening);
              if (p.purchasePricePaise > 0)
                db.prepare('UPDATE products SET purchase_price_paise = ? WHERE id = ? AND purchase_price_paise = 0').run(p.purchasePricePaise, same.id);
              done.add(same.id);
              out.updated++;
              continue;
            }
            done.add(this.create(input).id);
            out.added++;
          } catch (e) {
            out.skipped.push({ row: rowNo, name: itemLabel({ name: String(input?.name ?? ''), size: input?.size }), reason: (e as Error).message });
          }
        }
      })();
      return out;
    },

    /** All items in the import format. Stock is blank where it was never entered: fill it in and import the same file. */
    exportCsv(): string {
      const rows = db.prepare(`SELECT id, name, size, category, unit, sale_price_paise AS sale, purchase_price_paise AS cost, gst_rate AS gst, hsn,
          CASE WHEN EXISTS (SELECT 1 FROM stock_logs l WHERE l.product_id = products.id AND l.reason NOT IN ('Sale', 'Cancel'))
            THEN current_stock END AS stock, min_stock_alert AS min, aliases, expiry_date AS expiry
        FROM products WHERE is_active = 1 ORDER BY lower(name), lower(coalesce(size, ''))`).all() as Record<string, string | number | null>[];
      return toCsv(
        ['Name', 'Size', 'Category', 'Unit', 'Sale price', 'Purchase price', 'GST %', 'HSN', 'Opening stock', 'Low stock alert', 'Other names', 'Expiry', 'Item no'],
        rows.map((r) => [r.name, r.size, r.category, r.unit, rupees(r.sale as number), rupees(r.cost as number), r.gst, r.hsn, r.stock, r.min, r.aliases, r.expiry, r.id]),
      );
    },

    /** Soft delete: bills keep pointing at the row. */
    softDelete(id: number): void {
      db.prepare('UPDATE products SET is_active = 0 WHERE id = ?').run(id);
    },
  };
}
