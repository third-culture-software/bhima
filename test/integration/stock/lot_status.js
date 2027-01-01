const db = require('../../../bin/server/lib/db');
const helpers = require('../helpers');

describe('test/integration/stock/lot_status Stock levels and funding source of the lots', () => {
  const depotUuid = helpers.data.depots.principal;
  const inventoryUuid = '6d920858-3932-11eb-a0b9-54e1ad7439c7'; // no movement in the test data
  const fundingSourceUuid = helpers.uuid();
  const lotUuid = helpers.uuid();

  const params = { depot_uuid : depotUuid, inventory_uuid : inventoryUuid };
  const levels = ['S_SEC', 'S_MIN', 'S_MAX', 'S_Q', 'status'];
  const pickLevels = row => Object.fromEntries(levels.map(key => [key, row[key]]));

  const daysAgo = (days) => {
    const date = new Date();
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() - days);
    return date;
  };

  before(async () => {
    await db.exec('INSERT INTO funding_source SET ?', {
      uuid : db.bid(fundingSourceUuid), label : 'Lot status donor', code : 'LSD',
    });

    await db.exec('INSERT INTO lot SET ?', {
      uuid : db.bid(lotUuid),
      label : 'STATUS-A',
      quantity : 1000,
      unit_cost : 1,
      expiration_date : '2040-01-01',
      inventory_uuid : db.bid(inventoryUuid),
      funding_source_uuid : db.bid(fundingSourceUuid),
    });

    const lot = { uuid : lotUuid, inventory_uuid : inventoryUuid, label : 'STATUS-A' };

    const entry = await agent.post('/stock/lots').send({
      depot_uuid : depotUuid,
      flux_id : 6,
      date : daysAgo(40),
      description : 'Lot status test entry',
      lots : [{ ...lot, quantity : 1000, unit_cost : 1 }],
    });
    helpers.api.created(entry);

    const exit = await agent.post('/stock/lots/movements').send({
      depot_uuid : depotUuid,
      entity_uuid : helpers.data.services.admin,
      is_exit : 1,
      flux_id : 10,
      date : daysAgo(2),
      description : 'Lot status test exit',
      lots : [{ ...lot, quantity : 30 }],
    });
    helpers.api.created(exit);
  });

  after(async () => {
    await db.exec('DELETE FROM stock_movement WHERE lot_uuid = ?', [db.bid(lotUuid)]);
    await db.exec('DELETE FROM stock_movement_status WHERE inventory_uuid = ?', [db.bid(inventoryUuid)]);
    await db.exec('DELETE FROM stock_value WHERE inventory_uuid = ?', [db.bid(inventoryUuid)]);
    await db.exec('DELETE FROM lot WHERE uuid = ?', [db.bid(lotUuid)]);
    await db.exec('DELETE FROM funding_source WHERE uuid = ?', [db.bid(fundingSourceUuid)]);
  });

  it('GET /stock/lots/depots computes the same stock levels as the article with a single lot', async () => {
    const [lots, inventories] = await Promise.all([
      agent.get('/stock/lots/depots').query(params),
      agent.get('/stock/inventories/depots').query(params),
    ]);
    helpers.api.listed(lots, 1);
    helpers.api.listed(inventories, 1);

    const [lot] = lots.body;
    expect(lot.status).to.equal('over_maximum');
    expect(lot.S_MIN).to.be.above(0);
    expect(pickLevels(lot)).to.deep.equal(pickLevels(inventories.body[0]));
  });

  it('GET /stock/lots/depots filters on the stock status', async () => {
    const res = await agent.get('/stock/lots/depots').query({ ...params, status : 'over_maximum' });
    helpers.api.listed(res, 1);
  });

  it('GET /reports/stock/lots contains the stock levels and the status', async () => {
    const res = await agent.get('/reports/stock/lots').query({ ...params, renderer : 'json', lang : 'en' });
    expect(res).to.have.status(200);
    const [lot] = res.body.rows;
    expect(lot.S_SEC).to.be.above(0);
    expect(lot.S_MIN).to.be.above(0);
    expect(lot.S_MAX).to.be.above(0);
    expect(lot.status).to.not.equal('');
  });

  it('GET /stock/lots/depots returns the funding source of the lot', async () => {
    const res = await agent.get('/stock/lots/depots').query(params);
    helpers.api.listed(res, 1);
    expect(res.body[0].funding_source_label).to.equal('Lot status donor');
    expect(res.body[0].funding_source_code).to.equal('LSD');
    expect(res.body[0].funding_source_uuid).to.equal(fundingSourceUuid);
  });
});
