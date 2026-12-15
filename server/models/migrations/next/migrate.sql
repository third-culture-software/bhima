/* migration next */ 

TRUNCATE stock_value;
ALTER TABLE stock_value ADD UNIQUE KEY unique_inventory_uuid (inventory_uuid);
CALL zRecomputeInventoryStockValues();


/**
 * @author: lomamech
 * @description: Add a hidden field to patients
 * @date: 2026-12-02
 */
CALL add_column_if_missing('patient', 'hidden', 'TINYINT(1) UNSIGNED NOT NULL DEFAULT 0');