const { addFiscalYearOptions } = require('../../../server/controllers/admin/cronEmailReport/fiscal');

describe('test/integration/cronEmailReport/fiscalYearOptions Fiscal year of the automatic reports', () => {
  // in the test data, the fiscal years 2019 and 2020 have the ids 5 and 6
  const FISCAL_YEAR_2019 = 5;
  const FISCAL_YEAR_2020 = 6;

  const january2020 = {
    dateFrom : new Date('2020-01-01T00:00:00'),
    dateTo : new Date('2020-01-31T23:59:59'),
  };

  it('replaces the fiscal year of a balance sheet saved the year before', async () => {
    const options = await addFiscalYearOptions({ ...january2020, fiscal_id : FISCAL_YEAR_2019 });
    expect(options).to.deep.equal({ ...january2020, fiscal_id : FISCAL_YEAR_2020 });
  });

  it('replaces the fiscal year and the period of a balance', async () => {
    const options = await addFiscalYearOptions({ ...january2020, fiscal_id : FISCAL_YEAR_2019, period_id : 201911 });
    expect(options).to.deep.equal({ ...january2020, fiscal_id : FISCAL_YEAR_2020, period_id : 202001 });
  });

  it('replaces the periods of an operating account', async () => {
    const year = { dateFrom : new Date('2020-01-01T00:00:00'), dateTo : new Date('2020-12-31T23:59:59') };
    const saved = { fiscal : FISCAL_YEAR_2019, periodFrom : 201901, periodTo : 201903 };

    const options = await addFiscalYearOptions({ ...year, ...saved });
    expect(options).to.deep.equal({
      ...year, fiscal : FISCAL_YEAR_2020, periodFrom : 202001, periodTo : 202012,
    });
  });

  it('stays in one fiscal year when the week starts in another one', async () => {
    const week = { dateFrom : new Date('2019-12-29T00:00:00'), dateTo : new Date('2020-01-04T23:59:59') };
    const saved = { fiscal : FISCAL_YEAR_2019, periodFrom : 201912, periodTo : 201912 };

    const options = await addFiscalYearOptions({ ...week, ...saved });
    expect(options).to.deep.equal({
      ...week, fiscal : FISCAL_YEAR_2020, periodFrom : 202001, periodTo : 202001,
    });
  });

  it('does not change a report without fiscal year', async () => {
    const options = await addFiscalYearOptions({ ...january2020, currency_id : 2 });
    expect(options).to.deep.equal({ ...january2020, currency_id : 2 });
  });

  it('keeps the saved fiscal year when the new one does not exist yet', async () => {
    const future = { dateFrom : new Date('2099-01-01T00:00:00'), dateTo : new Date('2099-01-31T23:59:59') };
    const options = await addFiscalYearOptions({ ...future, fiscal_id : FISCAL_YEAR_2019 });
    expect(options).to.deep.equal({ ...future, fiscal_id : FISCAL_YEAR_2019 });
  });
});
