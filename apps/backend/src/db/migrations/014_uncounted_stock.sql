-- Items whose stock was never entered (no opening stock, no purchase) are "not counted": selling them keeps stock at 0.
-- Clean up the ones earlier versions had already pushed below zero. Bills are not touched.
UPDATE stock_logs SET change_qty = 0
  WHERE reason IN ('Sale', 'Cancel')
    AND product_id IN (SELECT id FROM products WHERE current_stock < 0)
    AND product_id NOT IN (SELECT product_id FROM stock_logs WHERE reason NOT IN ('Sale', 'Cancel'));
UPDATE products SET current_stock = 0
  WHERE current_stock < 0
    AND id NOT IN (SELECT product_id FROM stock_logs WHERE reason NOT IN ('Sale', 'Cancel'));
