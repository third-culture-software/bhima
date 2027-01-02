const RenderingTests = require('../rendering');

const target = '/reports/finance/debtors/open';
const options = {
  currencyId : 1,
};

describe(`test/integration${target} Open Debtors Report`, () => {
  RenderingTests(target, null, options)();

  it(`GET ${target} prints the debt of each patient`, async () => {
    const USD = 2;
    const json = await agent.get(target).query({ currencyId : USD, renderer : 'json' });
    const { debtors } = json.body;
    expect(debtors).to.have.length.above(0);

    const html = await agent.get(target).query({ currencyId : USD, renderer : 'html', lang : 'en' });
    const [debtor] = debtors;
    const row = html.text.split('<tr>').find(text => text.includes(`<td>${debtor.reference}</td>`));
    expect(debtor.balance).to.be.within(0.01, 999);
    expect(row).to.include(`$${debtor.balance.toFixed(2)}`);
  });
});
