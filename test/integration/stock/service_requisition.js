const db = require('../../../bin/server/lib/db');
const helpers = require('../helpers');

describe('test/integration/stock/service_requisition Stock exits for the requisition of a service', () => {
  const depotUuid = helpers.data.depots.principal;
  const serviceUuid = helpers.data.services.admin;
  const inventoryUuid = '6d920858-3932-11eb-a0b9-54e1ad7439c7'; // no movement in the test data
  const lotUuid = helpers.uuid();
  const lot = { uuid : lotUuid, inventory_uuid : inventoryUuid, label : 'REQ-A' };
  let requisitionUuid;

  const exit = async (quantity) => {
    const res = await agent.post('/stock/lots/movements').send({
      depot_uuid : depotUuid,
      entity_uuid : serviceUuid,
      is_exit : 1,
      flux_id : 10,
      date : new Date(),
      description : 'Service requisition test exit',
      stock_requisition_uuid : requisitionUuid,
      lots : [{ ...lot, quantity }],
    });
    helpers.api.created(res);
  };

  // the quantity of each item is what is left to distribute
  const getRequisition = async () => {
    const res = await agent.get(`/stock/requisition/${requisitionUuid}`).query({ balance : true });
    expect(res).to.have.status(200);
    return { status : res.body.status_key, balance : res.body.items.map(item => item.quantity) };
  };

  before(async () => {
    await db.exec('INSERT INTO lot SET ?', {
      uuid : db.bid(lotUuid),
      label : 'REQ-A',
      quantity : 100,
      unit_cost : 1,
      expiration_date : '2040-01-01',
      inventory_uuid : db.bid(inventoryUuid),
    });

    const entry = await agent.post('/stock/lots').send({
      depot_uuid : depotUuid,
      flux_id : 6,
      date : new Date(),
      description : 'Service requisition test entry',
      lots : [{ ...lot, quantity : 100, unit_cost : 1 }],
    });
    helpers.api.created(entry);

    const requisition = await agent.post('/stock/requisition').send({
      requestor_uuid : serviceUuid,
      requestor_type_id : 1,
      depot_uuid : depotUuid,
      description : 'Requisition of a service',
      date : new Date(),
      items : [{ inventory_uuid : inventoryUuid, quantity : 20 }],
    });
    helpers.api.created(requisition);
    requisitionUuid = requisition.body.uuid;
  });

  after(async () => {
    await db.exec('DELETE FROM stock_movement WHERE lot_uuid = ?', [db.bid(lotUuid)]);
    await db.exec('DELETE FROM stock_movement_status WHERE inventory_uuid = ?', [db.bid(inventoryUuid)]);
    await db.exec('DELETE FROM stock_value WHERE inventory_uuid = ?', [db.bid(inventoryUuid)]);
    await db.exec('DELETE FROM lot WHERE uuid = ?', [db.bid(lotUuid)]);
    await agent.delete(`/stock/requisition/${requisitionUuid}`);
  });

  it('marks the requisition as partially distributed', async () => {
    expect(await getRequisition()).to.deep.equal({ status : 'in_progress', balance : [20] });
    await exit(15);
    expect(await getRequisition()).to.deep.equal({ status : 'partially', balance : [5] });
  });

  it('marks the requisition as completed when everything is distributed', async () => {
    await exit(5);
    expect(await getRequisition()).to.deep.equal({ status : 'completed', balance : [0] });
  });
});
