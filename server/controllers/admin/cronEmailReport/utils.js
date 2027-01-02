const BhMoment = require('../../../lib/bhMoment');

/**
 * @function addDynamicDatesOptions
 * @param {number} cronId - the identifier of the cron task from the database.
 * @param {object} options - the options object saved with the report information
 * @param {Date} referenceDate - a date in the day, week, month or year of the report. Defaults to now.
 * @returns {object} the newly configured objects objection with starting and ending dates
 */
function addDynamicDatesOptions(cronId, options, referenceDate = new Date()) {
  // cron ids
  const DAILY = 1;
  const WEEKLY = 2;
  const MONTHLY = 3;
  const YEARLY = 4;

  const period = new BhMoment(referenceDate);

  switch (cronId) {
  case DAILY:
    options.dateFrom = period.day().dateFrom;
    options.dateTo = period.day().dateTo;
    break;

  case WEEKLY:
    options.dateFrom = period.week().dateFrom;
    options.dateTo = period.week().dateTo;
    break;

  case MONTHLY:
    options.dateFrom = period.month().dateFrom;
    options.dateTo = period.month().dateTo;
    break;

  case YEARLY:
    options.dateFrom = period.year().dateFrom;
    options.dateTo = period.year().dateTo;
    break;

  default:
    break;
  }

  return options;
}

/**
 * @function getScheduledReferenceDate
 * @description
 * The schedules run at 1 o'clock in the morning, right after the end of the period of the report.
 * The day before is therefore in the day, week, month or year that just ended.
 * @param {Date} now - the date when the schedule runs
 * @returns {Date} the same time, one day before
 */
function getScheduledReferenceDate(now = new Date()) {
  const date = new Date(now);
  date.setDate(date.getDate() - 1);
  return date;
}

module.exports = { addDynamicDatesOptions, getScheduledReferenceDate };
