const db = require('../../../bin/server/lib/db');
const helpers = require('../helpers');

describe('test/integration/stock/consumption-period The quantity consumed in the AMC period', () => {
  const depotUuid = helpers.data.depots.principal;
  const serviceUuid = helpers.data.services.admin;
  const inventoryUuid = '6d93ed88-3932-11eb-a0b9-54e1ad7439c7'; // no movement in the test data
  const lotUuid = helpers.uuid();

  const daysAgo = (days) => {
    const date = new Date();
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() - days);
    return date;
  };

  const exit = (days, quantity) => agent.post('/stock/lots/movements')
    .send({
      depot_uuid : depotUuid,
      entity_uuid : serviceUuid,
      is_exit : 1,
      flux_id : 10,
      date : daysAgo(days),
      description : 'AMC period test exit',
      lots : [{
        uuid : lotUuid, inventory_uuid : inventoryUuid, label : 'AMC-B', quantity,
      }],
    });

  const getAMC = async () => {
    const res = await agent.get(`/depots/${depotUuid}/inventories/${inventoryUuid}/cmm`);
    expect(res).to.have.status(200);
    return res.body;
  };

  before(async () => {
    await db.exec('INSERT INTO lot SET ?', {
      uuid : db.bid(lotUuid),
      label : 'AMC-B',
      quantity : 1000,
      unit_cost : 1,
      expiration_date : '2040-01-01',
      inventory_uuid : db.bid(inventoryUuid),
    });

    // the stock was received before the 6 months used to compute the consumption
    const res = await agent.post('/stock/lots').send({
      depot_uuid : depotUuid,
      flux_id : 6,
      date : daysAgo(250),
      description : 'AMC period test entry',
      lots : [{
        uuid : lotUuid, inventory_uuid : inventoryUuid, label : 'AMC-B', quantity : 1000, unit_cost : 1,
      }],
    });
    helpers.api.created(res);
  });

  after(async () => {
    await db.exec('DELETE FROM stock_movement WHERE lot_uuid = ?', [db.bid(lotUuid)]);
    await db.exec('DELETE FROM stock_movement_status WHERE inventory_uuid = ?', [db.bid(inventoryUuid)]);
    await db.exec('DELETE FROM stock_value WHERE inventory_uuid = ?', [db.bid(inventoryUuid)]);
    await db.exec('DELETE FROM lot WHERE uuid = ?', [db.bid(lotUuid)]);
  });

  it('counts the only exit of the period', async () => {
    helpers.api.created(await exit(60, 300));

    const amc = await getAMC();
    expect(amc.number_of_month).to.equal(6);
    expect(amc.sum_consumed_quantity).to.equal(300);
    expect(amc.algo_msh).to.equal(50);

    // the article is used, so it must not show up as unused
    const res = await agent.get('/stock/inventories/depots')
      .query({ depot_uuid : depotUuid, inventory_uuid : inventoryUuid });
    helpers.api.listed(res, 1);
    expect(res.body[0].status).to.not.equal('unused_stock');
  });

  it('counts every exit of the period', async () => {
    helpers.api.created(await exit(30, 120));

    const amc = await getAMC();
    expect(amc.sum_consumed_quantity).to.equal(420);
    expect(amc.algo_msh).to.equal(70);
  });
});
