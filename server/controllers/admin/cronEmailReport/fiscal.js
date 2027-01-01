const db = require('../../../lib/db');

/**
 * @function addFiscalYearOptions
 * @description
 * Some reports use a fiscal year and periods instead of dates. This function replaces the ones that were selected
 * when the report was saved by the ones that match the dynamic dates of the report.  Nothing changes if the report
 * does not use them, or if the fiscal year does not exist yet.
 * @param {object} options - the report options, with the dynamic dates in `dateFrom` and `dateTo`
 * @returns {Promise<object>} the options with the matching fiscal year and periods
 */
async function addFiscalYearOptions(options) {
  const sql = `
    SELECT p.id, p.fiscal_year_id FROM period p
    WHERE p.start_date <= DATE(?) AND p.end_date >= DATE(?);
  `;

  const [[firstPeriod], [lastPeriod]] = await Promise.all([
    db.exec(sql, [options.dateFrom, options.dateFrom]),
    db.exec(sql, [options.dateTo, options.dateTo]),
  ]);

  if (!lastPeriod) { return options; }

  // the periods of a report must be in the same fiscal year
  const isSameFiscalYear = firstPeriod?.fiscal_year_id === lastPeriod.fiscal_year_id;

  // the reports do not use the same names for the same options
  const fiscalOptions = {
    // balance, balance sheet, profit and loss
    fiscal_id : lastPeriod.fiscal_year_id,
    period_id : lastPeriod.id,
    // annual clients report
    fiscalId : lastPeriod.fiscal_year_id,
    // operating account
    fiscal : lastPeriod.fiscal_year_id,
    periodFrom : isSameFiscalYear ? firstPeriod.id : lastPeriod.id,
    periodTo : lastPeriod.id,
  };

  // only replace what the report uses
  const replaced = Object.entries(fiscalOptions).filter(([key]) => options[key]);
  return { ...options, ...Object.fromEntries(replaced) };
}

module.exports = { addFiscalYearOptions };
