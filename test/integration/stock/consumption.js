const db = require('../../../bin/server/lib/db');
const helpers = require('../helpers');

// average monthly consumption (AMC), as it evolves with daily stock movements
describe('test/integration/stock/consumption Average Monthly Consumption', () => {
  const depotUuid = helpers.data.depots.principal;
  const serviceUuid = helpers.data.services.admin;
  const inventoryUuid = '6d920858-3932-11eb-a0b9-54e1ad7439c7'; // no movement in the test data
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
      description : 'AMC test exit',
      lots : [{
        uuid : lotUuid, inventory_uuid : inventoryUuid, label : 'AMC-A', quantity,
      }],
    });

  const getAMC = async () => {
    const res = await agent.get(`/depots/${depotUuid}/inventories/${inventoryUuid}/cmm`);
    expect(res).to.have.status(200);
    return res.body;
  };

  const getDurations = async () => {
    const rows = await db.exec(
      'SELECT duration FROM stock_movement_status WHERE depot_uuid = ? AND inventory_uuid = ? ORDER BY date',
      [db.bid(depotUuid), db.bid(inventoryUuid)],
    );
    return rows.map(row => row.duration);
  };

  before(async () => {
    await db.exec('INSERT INTO lot SET ?', {
      uuid : db.bid(lotUuid),
      label : 'AMC-A',
      quantity : 100,
      unit_cost : 1,
      expiration_date : '2040-01-01',
      inventory_uuid : db.bid(inventoryUuid),
    });

    // receive 100 units 30 days ago
    const res = await agent.post('/stock/lots').send({
      depot_uuid : depotUuid,
      flux_id : 6,
      date : daysAgo(30),
      description : 'AMC test entry',
      lots : [{
        uuid : lotUuid, inventory_uuid : inventoryUuid, label : 'AMC-A', quantity : 100, unit_cost : 1,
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

  it('counts the days of stock between movements recorded one after the other', async () => {
    helpers.api.created(await exit(20, 10));
    helpers.api.created(await exit(10, 10));
    helpers.api.created(await exit(0, 10));

    expect(await getDurations()).to.deep.equal([10, 10, 10, 0]);

    // 30 units in 30 days of stock
    const amc = await getAMC();
    expect(amc.sum_consumed_quantity).to.equal(30);
    expect(amc.sum_stock_day).to.equal(30);
    expect(amc.algo_def).to.equal(30.5);
  });

  it('updates the days of stock when the last movement is deleted', async () => {
    const [{ uuid }] = await db.exec(
      'SELECT BUID(document_uuid) AS uuid FROM stock_movement WHERE lot_uuid = ? ORDER BY date DESC LIMIT 1',
      [db.bid(lotUuid)],
    );

    const res = await agent.delete(`/stock/movements/${uuid}`);
    expect(res).to.have.status(204);

    expect(await getDurations()).to.deep.equal([10, 10, 0]);

    // 20 units in 30 days of stock
    const amc = await getAMC();
    expect(amc.sum_consumed_quantity).to.equal(20);
    expect(amc.sum_stock_day).to.equal(30);
    expect(amc.algo_def).to.equal(20.33);
  });
});
