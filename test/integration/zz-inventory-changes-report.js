const moment = require('moment');

/**
 * The client sends the dates of the report at midnight. The last day must be part of it.
 */
describe('test/integration/zz-inventory-changes-report Inventory changes report', () => {
  const INVENTORY_UUID = '43f3decb-fce9-426e-940a-bc2150e62186';

  const midnight = (date) => moment(date).startOf('day').toISOString();

  it('GET /reports/inventory/changes includes the changes made today', async () => {
    let res = await agent.put(`/inventory/metadata/${INVENTORY_UUID}`).send({ text : 'Quinine, sirop, changed today' });
    expect(res).to.have.status(200);

    res = await agent.get('/reports/inventory/changes')
      .query({ dateFrom : midnight(), dateTo : midnight(), renderer : 'json' });
    expect(res).to.have.status(200);

    const inventory = res.body.inventories.find(item => item.uuid.toLowerCase() === INVENTORY_UUID);
    expect(inventory, 'the inventory changed today is not in the report').to.be.an('object');
  });

  it('GET /reports/inventory/changes does not include the changes made today in the report of yesterday', async () => {
    const yesterday = moment().subtract(1, 'day');
    const res = await agent.get('/reports/inventory/changes')
      .query({ dateFrom : midnight(yesterday), dateTo : midnight(yesterday), renderer : 'json' });

    expect(res).to.have.status(200);
    expect(res.body.inventories).to.have.length(0);
  });
});
