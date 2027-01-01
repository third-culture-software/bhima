const helpers = require('../helpers');

/*
 * The values of the cost centers are recorded when transactions are posted to the general ledger.
 * They must be removed when the transactions are unposted.
 */
describe('test/integration/cost-centers/unpostTransactions Cost centers of unposted transactions', () => {
  const COST_CENTER_ID = 1;
  const PERIOD_ID = 202204;
  const USD = 2;

  const voucher = {
    uuid : helpers.uuid(),
    date : new Date('2022-04-15'),
    currency_id : USD,
    amount : 100,
    description : 'An expense of the cost center',
    type_id : 1,
    items : [
      // 66110011 - Rémunération Personnel
      { account_id : 220, debit : 100, credit : 0, cost_center_id : COST_CENTER_ID },
      // 57120010 - Caisse Principale USD
      { account_id : 190, debit : 0, credit : 100 },
    ],
  };

  const post = async () => {
    const res = await agent.post('/journal/transactions').send({ transactions : [voucher.uuid] });
    expect(res).to.have.status(201);
  };

  const unpost = async () => {
    const res = await agent.post('/journal/transactions/unpost').send({ recordUuids : [voucher.uuid] });
    expect(res).to.have.status(201);
  };

  const getCosts = async () => {
    const res = await agent.get('/cost_center/allocation_registry').query({
      periodFrom : PERIOD_ID, periodTo : PERIOD_ID, include_revenue : 0, currency_id : USD,
    });
    expect(res).to.have.status(200);
    return res.body.directCostTotal;
  };

  before(async () => {
    // only the cost centers with an allocation basis are in the registry
    let res = await agent.post('/cost_center_allocation_basis_quantity/bulk')
      .send({ params : [{ cost_center_id : COST_CENTER_ID, basis_id : 1, quantity : 10 }] });
    expect(res).to.have.status(201);

    res = await agent.post('/vouchers').send({ voucher });
    helpers.api.created(res);
    await post();
  });

  // leave the journal and the cost centers as they were
  after(async () => {
    await unpost();
    await agent.delete(`/transactions/${voucher.uuid}`);
    await agent.delete(`/cost_center_allocation_basis_quantity/bulk/${COST_CENTER_ID}`);
  });

  it('POST /journal/transactions/unpost removes the values from the cost centers', async () => {
    expect(await getCosts()).to.equal(100);
    await unpost();
    expect(await getCosts()).to.equal(0);
  });

  it('POST /journal/transactions does not count the values twice after they were unposted', async () => {
    await post();
    expect(await getCosts()).to.equal(100);
  });
});
