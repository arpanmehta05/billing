import type Database from 'better-sqlite3';
import m001 from './migrations/001_init.sql';
import m002 from './migrations/002_customer_details.sql';
import m003 from './migrations/003_invoice_fields.sql';
import m004 from './migrations/004_purchases.sql';
import m005 from './migrations/005_payment_qr.sql';
import m006 from './migrations/006_discounts.sql';
import m007 from './migrations/007_item_search.sql';
import m008 from './migrations/008_item_details.sql';
import m009 from './migrations/009_expiry.sql';
import m010 from './migrations/010_customer_fields.sql';
import m011 from './migrations/011_customers_udhaar.sql';
import m012 from './migrations/012_gst_registration.sql';
import m013 from './migrations/013_suppliers.sql';
import m014 from './migrations/014_uncounted_stock.sql';
import m015 from './migrations/015_order_list.sql';

// Append new migrations to the end. PRAGMA user_version tracks how many ran.
export const MIGRATIONS = [m001, m002, m003, m004, m005, m006, m007, m008, m009, m010, m011, m012, m013, m014, m015];

/** beforeMigrate runs once, only when an existing database is about to be changed (an app update) */
export function migrate(db: Database.Database, beforeMigrate?: (db: Database.Database) => void): void {
  const done = db.pragma('user_version', { simple: true }) as number;
  if (done > 0 && done < MIGRATIONS.length) beforeMigrate?.(db);
  for (let i = done; i < MIGRATIONS.length; i++) {
    db.transaction(() => {
      db.exec(MIGRATIONS[i]);
      db.pragma(`user_version = ${i + 1}`);
    })();
  }
}
