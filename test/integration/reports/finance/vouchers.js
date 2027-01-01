const RenderingTests = require('../rendering');

const target = '/reports/finance/vouchers';

describe(`test/integration${target} Voucher Report`, () => {
  RenderingTests(target)();

  // counts the vouchers and sums their amounts by currency
  const computeTotals = rows => {
    const totals = {};
    rows.forEach(row => {
      totals[row.currency_id] ??= { numVouchers : 0, totalAmount : 0 };
      totals[row.currency_id].numVouchers += 1;
      totals[row.currency_id].totalAmount += row.amount;
    });
    return totals;
  };

  const FILTERS = [
    { currency_id : 1 },
    { project_id : 2 },
    { reversed : 1 },
    { reversed : 2 },
  ];

  FILTERS.forEach(filter => {
    it(`GET ${target} has the totals of the listed vouchers only for ${JSON.stringify(filter)}`, async () => {
      const res = await agent.get(target).query({ renderer : 'json', ...filter });
      expect(res).to.have.status(200);

      const { rows, totals } = res.body;
      const expected = computeTotals(rows);

      expect(totals).to.have.length(Object.keys(expected).length);
      totals.forEach(total => {
        expect(total.numVouchers).to.equal(expected[total.currencyId].numVouchers);
        expect(total.totalAmount).to.be.closeTo(expected[total.currencyId].totalAmount, 0.0001);
      });
    });
  });
});
