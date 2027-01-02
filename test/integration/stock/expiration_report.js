const helpers = require('../helpers');

describe('test/integration/stock/expiration_report The stock expiration report', () => {
  const getReport = async (currencyId) => {
    const res = await agent.get('/reports/stock/expiration_report')
      .query({ depot_uuid : helpers.data.depots.principal, currencyId, renderer : 'json' });
    expect(res).to.have.status(200);
    return res.body;
  };

  it('computes the value of the expired lots from the quantity in stock', async () => {
    const { result, totals } = await getReport(helpers.data.USD);

    // QUININE-A : 100 units received, 80 distributed, expired in 2017
    const lot = result.flatMap(depot => depot.rows).find(row => row.label === 'QUININE-A');
    expect(lot.quantity).to.equal(20);
    expect(lot.value).to.be.closeTo(lot.quantity * lot.unit_cost, 0.001);

    // the totals are the sum of the expired lots
    const expired = result.flatMap(depot => depot.rows).filter(row => row.statusKey === 'STOCK.EXPIRED');
    const quantity = expired.reduce((sum, row) => sum + row.quantity, 0);
    const value = expired.reduce((sum, row) => sum + row.quantity * row.unit_cost, 0);
    expect(totals.expired.quantity).to.equal(quantity);
    expect(totals.expired.value).to.be.closeTo(value, 0.001);

    expect(result[0].total).to.be.closeTo(result[0].rows.reduce((sum, row) => sum + row.value, 0), 0.001);
  });

  it('converts the value of the expired lots to the currency of the report', async () => {
    const [usd, fc] = await Promise.all([getReport(helpers.data.USD), getReport(helpers.data.FC)]);
    expect(fc.totals.expired.value).to.be.closeTo(usd.totals.expired.value * fc.exchangeRate, 0.01);
  });
});
