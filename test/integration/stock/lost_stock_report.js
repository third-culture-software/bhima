const db = require('../../../bin/server/lib/db');
const helpers = require('../helpers');

describe('test/integration/stock/lost_stock_report The lost stock report', () => {
  const sourceUuid = helpers.data.depots.principal;
  const destinationUuid = helpers.data.depots.secondaire;
  const inventoryUuid = '6d920858-3932-11eb-a0b9-54e1ad7439c7'; // no movement in the test data
  const lotUuid = helpers.uuid();
  const lot = { uuid : lotUuid, inventory_uuid : inventoryUuid, label : 'LOST-A' };
  const documents = [];

  const daysAgo = (days) => {
    const date = new Date();
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() - days);
    return date;
  };

  const send = async (quantity, days) => {
    const res = await agent.post('/stock/lots/movements').send({
      depot_uuid : sourceUuid,
      from_depot : sourceUuid,
      to_depot : destinationUuid,
      isExit : true,
      is_exit : 1,
      flux_id : 8,
      date : daysAgo(days),
      description : 'Lost stock test exit',
      lots : [{ ...lot, quantity }],
    });
    helpers.api.created(res);
    documents.push(res.body.uuid);
    return res.body.uuid;
  };

  const receive = async (documentUuid, quantity, days) => {
    const res = await agent.post('/stock/lots/movements').send({
      document_uuid : documentUuid,
      depot_uuid : destinationUuid,
      from_depot : sourceUuid,
      to_depot : destinationUuid,
      isExit : false,
      is_exit : 0,
      flux_id : 2,
      date : daysAgo(days),
      description : 'Lost stock test entry',
      lots : [{ ...lot, quantity }],
    });
    helpers.api.created(res);
  };

  // only look at the lot of this test
  const getReport = async (options = {}) => {
    const res = await agent.get('/reports/stock/lost').query({
      depot_uuid : destinationUuid,
      depotRole : 'destination',
      currencyId : helpers.data.USD,
      dateFrom : daysAgo(30).toISOString(),
      dateTo : daysAgo(0).toISOString(),
      renderer : 'json',
      ...options,
    });
    expect(res).to.have.status(200);
    return res.body.rows.filter(row => row.lotLabel === 'LOST-A');
  };

  before(async () => {
    await db.exec('INSERT INTO lot SET ?', {
      uuid : db.bid(lotUuid),
      label : 'LOST-A',
      quantity : 1000,
      unit_cost : 2,
      expiration_date : '2040-01-01',
      inventory_uuid : db.bid(inventoryUuid),
    });

    const res = await agent.post('/stock/lots').send({
      depot_uuid : sourceUuid,
      flux_id : 6,
      date : daysAgo(25),
      description : 'Lost stock test donation',
      lots : [{ ...lot, quantity : 1000, unit_cost : 2 }],
    });
    helpers.api.created(res);
  });

  after(async () => {
    const shipments = 'SELECT uuid FROM shipment WHERE document_uuid IN (?)';
    const uuids = documents.map(uuid => db.bid(uuid));
    await db.exec(`DELETE FROM shipment_tracking WHERE shipment_uuid IN (${shipments})`, [uuids]);
    await db.exec(`DELETE FROM shipment_item WHERE shipment_uuid IN (${shipments})`, [uuids]);
    await db.exec('DELETE FROM shipment WHERE document_uuid IN (?)', [uuids]);
    await db.exec('DELETE FROM stock_movement WHERE lot_uuid = ?', [db.bid(lotUuid)]);
    await db.exec('DELETE FROM stock_movement_status WHERE inventory_uuid = ?', [db.bid(inventoryUuid)]);
    await db.exec('DELETE FROM stock_value WHERE inventory_uuid = ?', [db.bid(inventoryUuid)]);
    await db.exec('DELETE FROM lot WHERE uuid = ?', [db.bid(lotUuid)]);
  });

  it('does not report a transfer received completely in two parts', async () => {
    const documentUuid = await send(100, 20);
    await receive(documentUuid, 60, 19);
    await receive(documentUuid, 40, 10);

    expect(await getReport()).to.deep.equal([]);
    expect(await getReport({ depot_uuid : sourceUuid, depotRole : 'source' })).to.deep.equal([]);

    // the second part is outside of the period of the report
    expect(await getReport({ dateTo : daysAgo(15).toISOString() })).to.deep.equal([]);
  });

  it('reports only what is missing from a transfer received in two parts', async () => {
    const documentUuid = await send(200, 8);
    await receive(documentUuid, 120, 7);
    await receive(documentUuid, 50, 5);

    const rows = await getReport();
    expect(rows).to.have.length(1);
    expect(rows[0].quantitySent).to.equal(200);
    expect(rows[0].quantityRecd).to.equal(170);
    expect(rows[0].quantityDifference).to.equal(30);
    expect(rows[0].loss).to.equal(60);
  });
});
