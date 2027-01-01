
 

const helpers = require('../../helpers');

const target = '/reports/finance/account_report';

describe(`test/integration${target} Report Account`, () => {

  const parameters = {
    account_id : 171, // 41111000 - SNEL
    dateFrom : '2016-01-01',
    dateTo : '2016-12-31',
    currency_id : 1,
  };

  const clone = (object) => JSON.parse(JSON.stringify(object));

  it(`GET ${target} should return HTML data for HTML rendering target`, () => {
    const copy = clone(parameters);
    copy.renderer = 'html';

    return agent.get(target)
      .query(copy)
      .then(res => {
        expect(res.headers['content-type']).to.equal('text/html; charset=utf-8');
        expect(res.text).to.not.be.empty;
      })
      .catch(helpers.handler);
  });

  it(`GET ${target} should return PDF data for PDF rendering target`, function pdf() {
    this.timeout(10000);
    const copy = clone(parameters);
    copy.renderer = 'pdf';

    return agent.get(target)
      .query(copy)
      .then(res => {
        expect(res.headers['content-type']).to.equal('application/pdf');
        expect(res.type).to.equal('application/pdf');
      })
      .catch(helpers.handler);
  });

  describe('closing balance without any transactions in the period', () => {
    // the last transactions of these accounts are in November 2018
    const accountIds = [175, 187];
    const quietPeriod = {
      dateFrom : '2018-12-20', dateTo : '2018-12-31', currency_id : 2, renderer : 'json',
    };

    it(`GET ${target} keeps the opening balance`, async () => {
      const res = await agent.get(target).query({ account_id : accountIds[0], ...quietPeriod });
      expect(res).to.have.status(200);

      const { header, transactions, footer } = res.body;
      expect(transactions).to.have.length(0);
      expect(header.exchangedBalance).to.be.above(0);
      expect(footer.exchangedCumSum).to.equal(header.exchangedBalance);
    });

    it(`GET ${target}_multiple adds up the opening balances of all accounts`, async () => {
      const res = await agent.get(`${target}_multiple`).query({ accountIds, ...quietPeriod });
      expect(res).to.have.status(200);

      const { accounts, globalBalance } = res.body;
      expect(accounts).to.have.length(2);
      accounts.forEach(account => {
        expect(account.transactions).to.have.length(0);
        expect(account.footer.exchangedCumSum).to.equal(account.header.exchangedBalance);
      });

      const sum = accounts.reduce((total, account) => total + account.header.exchangedBalance, 0);
      expect(sum).to.be.above(0);
      expect(globalBalance).to.be.closeTo(sum, 0.0001);
    });
  });
});
