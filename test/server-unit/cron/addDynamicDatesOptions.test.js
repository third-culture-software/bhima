const { describe, it }= require('node:test');
const assert = require('node:assert/strict');

describe('test/server-unit/cron/addDynamicDatesOptions', () => {

  const {
    addDynamicDatesOptions, getScheduledReferenceDate,
  } = require('../../../server/controllers/admin/cronEmailReport/utils');

  const DAILY = 1;
  const WEEKLY = 2;
  const MONTHLY = 3;
  const YEARLY = 4;

  it('#addDynamicDatesOptions() does nothing if cronId is unrecognized', () => {
    const options = { id : 1, label : 'Some ole options' };
    const processed = addDynamicDatesOptions(123, options);
    assert.deepEqual(processed, options);
  });

  it('#addDynamicDatesOptions() sets the DAILY schedule to the current day', () => {
    const options = { id : 1, label : 'A schedule' };
    const processed = addDynamicDatesOptions(DAILY, options);
    assert.ok(processed);

    const today = new Date().toDateString();
    assert.equal(processed.dateFrom.toDateString(), today);
    assert.equal(processed.dateTo.toDateString(), today);
  });

  it('#addDynamicDatesOptions() sets the WEEKLY schedule to the current week', () => {
    const options = { id : 1, label : 'A schedule' };
    const { dateFrom, dateTo } = addDynamicDatesOptions(WEEKLY, options);

    assert.equal(dateFrom.getDay(), 0, 'dateFrom should be the first day of the week (Sunday)');
    assert.equal(dateTo.getDay(), 6, 'dateTo should be the last day of the week (Saturday)');
  });

  it('#addDynamicDatesOptions() sets the MONTHLY schedule to the current month', () => {
    const options = { id : 1, label : 'A schedule' };
    const { dateFrom, dateTo } = addDynamicDatesOptions(MONTHLY, options);
    const today = new Date();

    assert.equal(dateFrom.getMonth(), today.getMonth());
    assert.equal(dateTo.getMonth(), today.getMonth());
    assert.equal(dateFrom.getDate(), 1, 'dateFrom should be the first day of the month');
    assert.ok(dateTo.getDate() >= 28, 'dateTo should be the last day of the month (at least 28)');
  });

  it('#addDynamicDatesOptions() sets the YEARLY schedule to the current year', () => {
    const options = { id : 1, label : 'A schedule' };
    const { dateFrom, dateTo } = addDynamicDatesOptions(YEARLY, options);

    const today = new Date();
    assert.equal(dateFrom.getFullYear(), today.getFullYear(), 'dateFrom should be the current year');
    assert.equal(dateTo.getFullYear(), today.getFullYear(), 'dateTo should be the current year');

    assert.equal(dateFrom.getMonth(), 0, 'dateFrom should be January');
    assert.equal(dateTo.getMonth(), 11, 'dateTo should be December');

    assert.equal(dateFrom.getDate(), 1, 'dateFrom should be the first day of the year');
    assert.equal(dateTo.getDate(), 31, 'dateTo should be the last day of the year');
  });

  describe('scheduled reports', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const moment = require('moment');
    const { CronTime } = require('cron');

    // read the schedules that are installed with the application
    const sql = fs.readFileSync(path.resolve(__dirname, '../../../server/models/06-bhima.sql'), 'utf8');
    const getSchedule = (label) => sql.match(new RegExp(`\\('CRON.${label}', '([^']+)'\\)`))[1];

    // get the dates of the report sent at the next run of the schedule
    const getNextReport = (cronId, label, now) => {
      const run = new CronTime(getSchedule(label)).getNextDateFrom(new Date(now)).toJSDate();
      const { dateFrom, dateTo } = addDynamicDatesOptions(cronId, {}, getScheduledReferenceDate(run));

      assert.ok(dateTo < run, 'the report should not be sent before the end of its period');
      return [dateFrom, dateTo].map(date => moment(date).format('YYYY-MM-DD'));
    };

    it('sends the DAILY report of the day that just ended', () => {
      assert.deepEqual(getNextReport(DAILY, 'DAILY', '2026-12-31T12:00:00'), ['2026-12-31', '2026-12-31']);
    });

    it('sends the WEEKLY report of the week that just ended', () => {
      assert.deepEqual(getNextReport(WEEKLY, 'WEEKLY', '2026-12-30T12:00:00'), ['2026-12-27', '2027-01-02']);
    });

    it('sends the MONTHLY report of the month that just ended', () => {
      assert.deepEqual(getNextReport(MONTHLY, 'MONTHLY', '2027-01-15T12:00:00'), ['2027-01-01', '2027-01-31']);
      assert.deepEqual(getNextReport(MONTHLY, 'MONTHLY', '2027-02-15T12:00:00'), ['2027-02-01', '2027-02-28']);
    });

    it('sends the YEARLY report of the year that just ended', () => {
      assert.deepEqual(getNextReport(YEARLY, 'YEARLY', '2026-12-15T12:00:00'), ['2026-01-01', '2026-12-31']);
    });
  });
});
