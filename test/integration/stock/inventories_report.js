const db = require('../../../bin/server/lib/db');
const helpers = require('../helpers');

describe('test/integration/stock/inventories_report The Articles in Stock report', () => {
  const depotUuid = helpers.data.depots.principal;
  const inventoryUuid = '6d920858-3932-11eb-a0b9-54e1ad7439c7'; // no movement in the test data
  const lotUuid = helpers.uuid();
  const lot = { uuid : lotUuid, inventory_uuid : inventoryUuid, label : 'REPORT-A' };
  const params = { depot_uuid : depotUuid, inventory_uuid : inventoryUuid };

  const daysAgo = (days) => {
    const date = new Date();
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() - days);
    return date;
  };

  const getReportRow = async (options = {}) => {
    const res = await agent.get('/reports/stock/inventories')
      .query({ ...params, ...options, renderer : 'json', lang : 'en' });
    expect(res).to.have.status(200);
    expect(res.body.rows).to.have.length(1);
    return res.body.rows[0];
  };

  before(async () => {
    await db.exec('INSERT INTO lot SET ?', {
      uuid : db.bid(lotUuid),
      label : 'REPORT-A',
      quantity : 100,
      unit_cost : 1,
      expiration_date : '2040-01-01',
      inventory_uuid : db.bid(inventoryUuid),
    });

    // the only movement is older than the 6 months used to compute the consumption
    const res = await agent.post('/stock/lots').send({
      depot_uuid : depotUuid,
      flux_id : 6,
      date : daysAgo(250),
      description : 'Articles in stock report test entry',
      lots : [{ ...lot, quantity : 100, unit_cost : 1 }],
    });
    helpers.api.created(res);
  });

  after(async () => {
    await db.exec('DELETE FROM stock_movement WHERE lot_uuid = ?', [db.bid(lotUuid)]);
    await db.exec('DELETE FROM stock_movement_status WHERE inventory_uuid = ?', [db.bid(inventoryUuid)]);
    await db.exec('DELETE FROM stock_value WHERE inventory_uuid = ?', [db.bid(inventoryUuid)]);
    await db.exec('DELETE FROM lot WHERE uuid = ?', [db.bid(lotUuid)]);
  });

  it('shows the quantity of an article without movements in the last months', async () => {
    const row = await getReportRow();
    expect(row.quantity).to.equal(100);
  });

  it('shows the quantity at the date of the report', async () => {
    const exit = await agent.post('/stock/lots/movements').send({
      depot_uuid : depotUuid,
      entity_uuid : helpers.data.services.admin,
      is_exit : 1,
      flux_id : 10,
      date : daysAgo(5),
      description : 'Articles in stock report test exit',
      lots : [{ ...lot, quantity : 30 }],
    });
    helpers.api.created(exit);

    const today = await getReportRow();
    expect(today.quantity).to.equal(70);

    const tenDaysAgo = await getReportRow({ dateTo : daysAgo(10).toISOString() });
    expect(tenDaysAgo.quantity).to.equal(100);
  });
});
