const moment = require('moment');

const target = '/reports/finance/recovery_capacity';

describe(`test/integration${target} Recovery Capacity Report`, () => {
  const getReport = async (dateFrom, dateTo) => {
    const res = await agent.get(target).query({
      dateFrom, dateTo, currencyId : 2, includeUnpostedValues : 1, renderer : 'json',
    });
    expect(res).to.have.status(200);
    return res.body;
  };

  const format = date => moment(date).format('YYYY-MM-DD');

  it(`GET ${target} contains all the days of a year`, async () => {
    const { rows } = await getReport('2018-01-01', '2018-12-31');
    expect(rows).to.have.length(365);
    expect(format(rows[0].date)).to.equal('2018-01-01');
    expect(format(rows.at(-1).date)).to.equal('2018-12-31');
  });

  it(`GET ${target} has the same invoices for November in the report of the month and of the year`, async () => {
    const month = await getReport('2018-11-01', '2018-11-30');
    const year = await getReport('2018-01-01', '2018-12-31');
    expect(month.totals.total_invoiced).to.be.above(0);

    const november = year.rows
      .filter(row => format(row.date).startsWith('2018-11'))
      .reduce((total, row) => total + row.total_invoiced, 0);

    expect(november).to.be.closeTo(month.totals.total_invoiced, 0.0001);
    expect(year.totals.total_invoiced).to.be.at.least(november);
  });
});
