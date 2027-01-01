const db = require('../../../bin/server/lib/db');
const helpers = require('../helpers');

describe('test/integration/stock/stock_at_date Quantity of the lots at a date', () => {
  const depotUuid = helpers.data.depots.principal;
  const inventoryUuid = '6d920858-3932-11eb-a0b9-54e1ad7439c7'; // no movement in the test data
  const lotUuid = helpers.uuid();

  const params = { depot_uuid : depotUuid, inventory_uuid : inventoryUuid, includeEmptyLot : 0 };
  const lot = { uuid : lotUuid, inventory_uuid : inventoryUuid, label : 'DATE-A' };

  const daysAgo = (days) => {
    const date = new Date();
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() - days);
    return date;
  };

  const exit = async (days, quantity) => {
    const res = await agent.post('/stock/lots/movements').send({
      depot_uuid : depotUuid,
      entity_uuid : helpers.data.services.admin,
      is_exit : 1,
      flux_id : 10,
      date : daysAgo(days),
      description : 'Stock at date test exit',
      lots : [{ ...lot, quantity }],
    });
    helpers.api.created(res);
  };

  const getQuantities = async (days) => {
    const res = await agent.get('/stock/lots/depots')
      .query({ ...params, dateTo : daysAgo(days).toISOString() });
    expect(res).to.have.status(200);
    return res.body.map(row => row.quantity);
  };

  // 100 units received 40 days ago, 30 used 20 days ago, 70 used 5 days ago
  before(async () => {
    await db.exec('INSERT INTO lot SET ?', {
      uuid : db.bid(lotUuid),
      label : 'DATE-A',
      quantity : 100,
      unit_cost : 1,
      expiration_date : '2040-01-01',
      inventory_uuid : db.bid(inventoryUuid),
    });

    const entry = await agent.post('/stock/lots').send({
      depot_uuid : depotUuid,
      flux_id : 6,
      date : daysAgo(40),
      description : 'Stock at date test entry',
      lots : [{ ...lot, quantity : 100, unit_cost : 1 }],
    });
    helpers.api.created(entry);

    await exit(20, 30);
    await exit(5, 70);
  });

  after(async () => {
    await db.exec('DELETE FROM stock_movement WHERE lot_uuid = ?', [db.bid(lotUuid)]);
    await db.exec('DELETE FROM stock_movement_status WHERE inventory_uuid = ?', [db.bid(inventoryUuid)]);
    await db.exec('DELETE FROM stock_value WHERE inventory_uuid = ?', [db.bid(inventoryUuid)]);
    await db.exec('DELETE FROM lot WHERE uuid = ?', [db.bid(lotUuid)]);
  });

  it('GET /stock/lots/depots returns the quantity of the lots at the date given', async () => {
    expect(await getQuantities(41)).to.deep.equal([]);
    expect(await getQuantities(40)).to.deep.equal([100]);
    expect(await getQuantities(21)).to.deep.equal([100]);
    expect(await getQuantities(20)).to.deep.equal([70]);
    expect(await getQuantities(6)).to.deep.equal([70]);
    expect(await getQuantities(5)).to.deep.equal([]);
    expect(await getQuantities(0)).to.deep.equal([]);
  });

  it('GET /stock/lots/depotsDetailed returns the quantity at the beginning of the period', async () => {
    const res = await agent.get('/stock/lots/depotsDetailed')
      .query({ ...params, startDate : daysAgo(25).toISOString(), dateTo : daysAgo(10).toISOString() });
    helpers.api.listed(res, 1);

    const [row] = res.body;
    expect(row.quantity_opening).to.equal(100);
    expect(row.total_quantity_exit).to.equal(30);
    expect(row.quantity).to.equal(70);
  });
});
