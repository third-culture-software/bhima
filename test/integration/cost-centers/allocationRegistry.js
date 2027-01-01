const helpers = require('../helpers');

/*
 * The /cost_center/allocation_registry API
 *
 * The step-down allocation is computed from the values recorded for each cost center when
 * transactions are posted to the general ledger.
 */
describe('test/integration/cost-centers/allocationRegistry Cost center allocation registry', () => {
  const COST_CENTER_ID = 1;
  const PERIOD_ID = 202203;
  const USD = 2;

  const CASHBOX_ACCOUNT_ID = 190; // 57120010 - Caisse Principale USD
  const EXPENSE_ACCOUNT_ID = 220; // 66110011 - Rémunération Personnel
  const INCOME_ACCOUNT_ID = 242; // 70111010 - Vente Médicaments en comprimés

  const expense = {
    uuid : helpers.uuid(),
    date : new Date('2022-03-15'),
    currency_id : USD,
    amount : 100,
    description : 'An expense of the cost center',
    type_id : 1,
    items : [
      { account_id : EXPENSE_ACCOUNT_ID, debit : 100, credit : 0, cost_center_id : COST_CENTER_ID },
      { account_id : CASHBOX_ACCOUNT_ID, debit : 0, credit : 100 },
    ],
  };

  const income = {
    uuid : helpers.uuid(),
    date : new Date('2022-03-16'),
    currency_id : USD,
    amount : 40,
    description : 'An income of the cost center',
    type_id : 1,
    items : [
      { account_id : CASHBOX_ACCOUNT_ID, debit : 40, credit : 0 },
      { account_id : INCOME_ACCOUNT_ID, debit : 0, credit : 40, cost_center_id : COST_CENTER_ID },
    ],
  };

  const transactions = [expense.uuid, income.uuid];

  const getRegistry = revenue => agent.get('/cost_center/allocation_registry').query({
    periodFrom : PERIOD_ID, periodTo : PERIOD_ID, include_revenue : revenue, currency_id : USD,
  });

  before(async () => {
    // only the cost centers with an allocation basis are in the registry
    let res = await agent.post('/cost_center_allocation_basis_quantity/bulk')
      .send({ params : [{ cost_center_id : COST_CENTER_ID, basis_id : 1, quantity : 10 }] });
    expect(res).to.have.status(201);

    res = await agent.post('/vouchers').send({ voucher : expense });
    helpers.api.created(res);

    res = await agent.post('/vouchers').send({ voucher : income });
    helpers.api.created(res);

    res = await agent.post('/journal/transactions').send({ transactions });
    expect(res).to.have.status(201);
  });

  // leave the journal and the cost centers as they were
  after(async () => {
    await agent.post('/journal/transactions/unpost').send({ recordUuids : transactions });
    await agent.delete(`/transactions/${expense.uuid}`);
    await agent.delete(`/transactions/${income.uuid}`);
    await agent.delete(`/cost_center_allocation_basis_quantity/bulk/${COST_CENTER_ID}`);
  });

  it('GET /cost_center/allocation_registry does not subtract the income from the costs', async () => {
    const res = await getRegistry(0);
    expect(res).to.have.status(200);
    expect(res.body.data).to.have.length(1);
    expect(res.body.data[0].id).to.equal(COST_CENTER_ID);
    expect(res.body.directCostTotal).to.equal(100);
  });

  it('GET /cost_center/allocation_registry shows only the income when the revenue is requested', async () => {
    const res = await getRegistry(1);
    expect(res).to.have.status(200);
    expect(res.body.data).to.have.length(1);
    expect(res.body.data[0].id).to.equal(COST_CENTER_ID);
    expect(res.body.directCostTotal).to.equal(-40);
  });
});
