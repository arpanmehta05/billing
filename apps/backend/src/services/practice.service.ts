import Database from 'better-sqlite3';
import type { ShopSettings } from '@bill/shared';
import { openDb, type Db } from '../db/connection.ts';
import { createProductService } from './product.service.ts';
import { createSettingsService } from './settings.service.ts';
import { createSupplierService } from './supplier.service.ts';

/**
 * A small made-up shop for the hands-on practice. It lives only in memory: closing it (or the app) deletes
 * everything typed in it, and the real file is never opened for writing.
 */
export function openPracticeDb(real: ShopSettings): Db {
  const db = openDb(':memory:');
  const settings = createSettingsService(db);
  // same name, paper and QR as their own bills; plain billing without GST or extra required boxes
  settings.update({ ...real, scheme: 'unregistered', gstin: null, billPrefix: null, customerMode: 'simple', requireName: false, requirePhone: false });
  const products = createProductService(db);
  for (const [name, sale, cost, stock] of [['Nal', 180, 140, 20], ['Kohni 3/4', 25, 18, 40], ['PVC Pipe 1"', 220, 170, 30], ['Tape', 20, 12, 1]] as const)
    products.create({ name, unit: 'pcs', salePricePaise: sale * 100, purchasePricePaise: cost * 100, minStockAlert: 5, gstRate: 0, openingStock: stock });
  createSupplierService(db).create({ name: 'Sharma Pipes', phone: '9812345678', openingBalancePaise: 500000 });
  return db;
}

/** The practice shop with a memory: each step can be shown, taken back, and done again by hand. */
export function createPractice(real: ShopSettings) {
  let db = openPracticeDb(real);
  const saved = new Map<number, Buffer>();
  return {
    get db() { return db; },
    /** remember how the shop looks before this step */
    save(step: number): void { saved.set(step, db.serialize()); },
    /** the shop as it was before this step */
    load(step: number): void {
      const copy = saved.get(step);
      if (!copy) throw new Error('Practice step not found');
      db.close();
      db = new Database(copy);
      db.pragma('foreign_keys = ON');
    },
    close(): void { db.close(); saved.clear(); },
  };
}
