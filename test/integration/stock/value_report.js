const moment = require('moment');
const db = require('../../../bin/server/lib/db');
const helpers = require('../helpers');

describe('test/integration/stock/value_report The stock value report', () => {
  const depotUuid = helpers.data.depots.principal;
  const inventoryUuid = '6d920858-3932-11eb-a0b9-54e1ad7439c7'; // no movement in the test data
  const lotUuid = helpers.uuid();
  const entryDate = moment().subtract(3, 'days').hour(10).minute(30);

  const getReportRow = async (date) => {
    const res = await agent.get('/reports/stock/value').query({
      depot_uuid : depotUuid,
      dateTo : date.format('YYYY-MM-DD'),
      currency_id : helpers.data.USD,
      renderer : 'json',
    });
    expect(res).to.have.status(200);
    return res.body.stockValues.find(row => row.uuid === inventoryUuid);
  };

  before(async () => {
    await db.exec('INSERT INTO lot SET ?', {
      uuid : db.bid(lotUuid),
      label : 'VALUE-A',
      quantity : 10,
      unit_cost : 3,
      expiration_date : '2040-01-01',
      inventory_uuid : db.bid(inventoryUuid),
    });

    const res = await agent.post('/stock/lots').send({
      depot_uuid : depotUuid,
      flux_id : 6,
      date : entryDate.toDate(),
      description : 'Stock value report test entry',
      lots : [{
        uuid : lotUuid, inventory_uuid : inventoryUuid, label : 'VALUE-A', quantity : 10, unit_cost : 3,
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

  it('includes the movements of the day of the report', async () => {
    const row = await getReportRow(entryDate);
    expect(row, 'the article is missing from the report').to.be.an('object');
    expect(row.quantity).to.equal(10);
    expect(row.total_value).to.equal(30);
  });

  it('does not include the movements of the next day', async () => {
    const row = await getReportRow(moment(entryDate).subtract(1, 'day'));
    expect(row).to.equal(undefined);
  });
});
