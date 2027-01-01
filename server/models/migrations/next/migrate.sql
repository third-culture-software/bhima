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

/**
 * @description: Send the monthly and yearly reports once the month or the year is over. They were sent before the
 * last days, and the monthly reports were never sent in February.
 * @date: 2027-01-01
 */
UPDATE cron SET value = '0 1 1 * *' WHERE label = 'CRON.MONTHLY' AND value = '0 1 30 * *';
UPDATE cron SET value = '0 1 1 1 *' WHERE label = 'CRON.YEARLY' AND value IN ('0 1 31 12 *', '0 1 31 11 *');
