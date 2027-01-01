const RenderingTests = require('../rendering');

const target = '/reports/finance/debtors/open';
const options = {
  currencyId : 1,
};

describe(`test/integration${target} Open Debtors Report`, () => {
  RenderingTests(target, null, options)();

  [0, 1].forEach(showUnverifiedTransactions => {
    const source = showUnverifiedTransactions ? 'all the transactions' : 'the posted transactions';

    it(`GET ${target} has the totals of the listed debtors for ${source}`, async () => {
      const res = await agent.get(target)
        .query({ currencyId : 2, renderer : 'json', showUnverifiedTransactions });
      expect(res).to.have.status(200);

      const { debtors, aggregates } = res.body;
      expect(debtors).to.have.length.above(0);

      const balance = debtors.reduce((total, debtor) => total + debtor.balance, 0);
      expect(aggregates.numDebtors).to.equal(debtors.length);
      expect(aggregates.balance).to.be.closeTo(balance, 0.0001);
    });
  });
});
