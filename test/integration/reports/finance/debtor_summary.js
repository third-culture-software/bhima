const RenderingTests = require('../rendering');

const target = '/reports/finance/debtor_summary';

// the client sends the dates at midnight
const params = {
  group_uuid : '4de0fe47-177f-4d30-b95f-cff8166400b4',
  dateFrom : new Date(2016, 0, 1).toISOString(),
  dateTo : new Date(2016, 0, 2).toISOString(),
};

describe(`test/integration${target} Debtor Group Summary Report`, RenderingTests(target, null, params));

describe(`test/integration${target} Debtor Group Summary Report content`, () => {
  it('returns the invoices of the debtor group, including the ones of the last day', async () => {
    const res = await agent.get(target).query({ ...params, renderer : 'json' });
    expect(res).to.have.status(200);

    const { data, globalSum } = res.body;
    expect(data).to.have.length(2);
    data.forEach(invoice => {
      expect(new Date(invoice.date).getDate()).to.equal(2);
      expect(invoice.debtorRef).to.be.a('string');
    });

    expect(globalSum).to.equal(15.13);
  });
});
