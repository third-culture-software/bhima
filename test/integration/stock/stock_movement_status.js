const db = require('../../../bin/server/lib/db');
const helpers = require('../helpers');

// stock_movement_status keeps the quantity in stock of each article at each date.
describe('test/integration/stock/stock_movement_status The stock status after an adjustment', () => {
  const depotUuid = helpers.data.depots.principal;
  const inventoryUuid = '6d920858-3932-11eb-a0b9-54e1ad7439c7'; // no movement in the test data
  const lotUuid = helpers.uuid();
  const lot = { uuid : lotUuid, inventory_uuid : inventoryUuid, label : 'SMS-A' };

  const daysAgo = (days) => {
    const date = new Date();
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() - days);
    return date;
  };

  const getStatus = async (uuid) => {
    const rows = await db.exec(`
      SELECT sum_quantity AS quantity FROM stock_movement_status
      WHERE depot_uuid = ? AND inventory_uuid = ? ORDER BY date;
    `, [db.bid(depotUuid), db.bid(uuid)]);
    return rows.map(row => row.quantity);
  };

  before(async () => {
    await db.exec('INSERT INTO lot SET ?', {
      uuid : db.bid(lotUuid),
      label : 'SMS-A',
      quantity : 100,
      unit_cost : 1,
      expiration_date : '2040-01-01',
      inventory_uuid : db.bid(inventoryUuid),
    });

    const res = await agent.post('/stock/lots').send({
      depot_uuid : depotUuid,
      flux_id : 6,
      date : daysAgo(10),
      description : 'Stock status test entry',
      lots : [{ ...lot, quantity : 100, unit_cost : 1 }],
    });
    helpers.api.created(res);
  });

  after(async () => {
    await db.exec(`
      DELETE FROM stock_adjustment_log WHERE movement_uuid IN (SELECT uuid FROM stock_movement WHERE lot_uuid = ?)
    `, [db.bid(lotUuid)]);
    await db.exec('DELETE FROM stock_movement WHERE lot_uuid = ?', [db.bid(lotUuid)]);
    await db.exec('DELETE FROM stock_movement_status WHERE inventory_uuid = ?', [db.bid(inventoryUuid)]);
    await db.exec('DELETE FROM stock_value WHERE inventory_uuid = ?', [db.bid(inventoryUuid)]);
    await db.exec('DELETE FROM lot WHERE uuid = ?', [db.bid(lotUuid)]);
  });

  it('POST /stock/inventory_adjustment updates the stock status', async () => {
    const adjustment = await agent.post('/stock/inventory_adjustment').send({
      depot_uuid : depotUuid,
      date : daysAgo(5),
      description : 'Stock status test adjustment',
      lots : [{ ...lot, oldQuantity : 100, quantity : 60 }],
    });
    helpers.api.created(adjustment);
    expect(await getStatus(inventoryUuid)).to.deep.equal([100, 60]);

    // the next movement starts from the adjusted quantity
    const exit = await agent.post('/stock/lots/movements').send({
      depot_uuid : depotUuid,
      entity_uuid : helpers.data.services.admin,
      is_exit : 1,
      flux_id : 10,
      date : daysAgo(1),
      description : 'Stock status test exit',
      lots : [{ ...lot, quantity : 10 }],
    });
    helpers.api.created(exit);
    expect(await getStatus(inventoryUuid)).to.deep.equal([100, 60, 50]);
  });
});
