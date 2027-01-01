const db = require('../../../bin/server/lib/db');
const helpers = require('../helpers');

describe('test/integration/stock/tags Quantities of tagged articles and lots', () => {
  const depotUuid = helpers.data.depots.principal;
  const inventoryUuid = '6d920858-3932-11eb-a0b9-54e1ad7439c7'; // no movement in the test data
  const lotUuid = helpers.uuid();
  const tagA = { uuid : helpers.uuid(), name : 'Stock tag A', color : '#ff0000' };
  const tagB = { uuid : helpers.uuid(), name : 'Stock tag B', color : '#00ff00' };
  const tags = [tagA, tagB];

  const params = { depot_uuid : depotUuid, inventory_uuid : inventoryUuid };

  before(async () => {
    await db.exec('INSERT INTO lot SET ?', {
      uuid : db.bid(lotUuid),
      label : 'TAG-A',
      quantity : 100,
      unit_cost : 1,
      expiration_date : '2020-01-01',
      inventory_uuid : db.bid(inventoryUuid),
    });

    const res = await agent.post('/stock/lots').send({
      depot_uuid : depotUuid,
      flux_id : 6,
      date : new Date(),
      description : 'Tags test entry',
      lots : [{
        uuid : lotUuid, inventory_uuid : inventoryUuid, label : 'TAG-A', quantity : 100, unit_cost : 1,
      }],
    });
    helpers.api.created(res);

    await Promise.all(tags.map(tag => db.exec('INSERT INTO tags SET ?', { ...tag, uuid : db.bid(tag.uuid) })));

    const inventory = await agent.put(`/inventory/metadata/${inventoryUuid}`).send({ tags });
    expect(inventory).to.have.status(200);

    const lot = await agent.put(`/lots/${lotUuid}`).send({ label : 'TAG-A', tags });
    expect(lot).to.have.status(200);
  });

  after(async () => {
    await db.exec('DELETE FROM inventory_tag WHERE inventory_uuid = ?', [db.bid(inventoryUuid)]);
    await db.exec('DELETE FROM inventory_log WHERE inventory_uuid = ?', [db.bid(inventoryUuid)]);
    await db.exec('DELETE FROM lot_tag WHERE lot_uuid = ?', [db.bid(lotUuid)]);
    await db.exec('DELETE FROM tags WHERE uuid IN (?)', [tags.map(tag => db.bid(tag.uuid))]);
    await db.exec('DELETE FROM stock_movement WHERE lot_uuid = ?', [db.bid(lotUuid)]);
    await db.exec('DELETE FROM stock_movement_status WHERE inventory_uuid = ?', [db.bid(inventoryUuid)]);
    await db.exec('DELETE FROM stock_value WHERE inventory_uuid = ?', [db.bid(inventoryUuid)]);
    await db.exec('DELETE FROM lot WHERE uuid = ?', [db.bid(lotUuid)]);
  });

  it('GET /stock/inventories/depots does not multiply the quantity by the number of tags', async () => {
    const res = await agent.get('/stock/inventories/depots').query(params);
    helpers.api.listed(res, 1);
    expect(res.body[0].quantity).to.equal(100);
    expect(res.body[0].expiredLotsQuantity).to.equal(100);
  });

  it('GET /stock/inventories/depots filters on the tags of the inventory', async () => {
    const byBothTags = await agent.get('/stock/inventories/depots')
      .query({ depot_uuid : depotUuid, tags : [tagA.uuid, tagB.uuid] });
    helpers.api.listed(byBothTags, 1);
    expect(byBothTags.body[0].inventory_uuid).to.equal(inventoryUuid);
    expect(byBothTags.body[0].quantity).to.equal(100);

    const byOneTag = await agent.get('/stock/inventories/depots')
      .query({ depot_uuid : depotUuid, tags : [tagB.uuid] });
    helpers.api.listed(byOneTag, 1);
    expect(byOneTag.body[0].quantity).to.equal(100);

    const byUnknownTag = await agent.get('/stock/inventories/depots')
      .query({ depot_uuid : depotUuid, tags : [helpers.uuid()] });
    helpers.api.listed(byUnknownTag, 0);
  });

  it('GET /stock/lots/depots lists a lot only once, with all its tags', async () => {
    const res = await agent.get('/stock/lots/depots').query(params);
    helpers.api.listed(res, 1);
    expect(res.body[0].quantity).to.equal(100);
    expect(res.body[0].tags.map(tag => tag.name)).to.have.members(['Stock tag A', 'Stock tag B']);
  });

  it('GET /stock/lots/depots filters on the tags of the lot', async () => {
    const byBothTags = await agent.get('/stock/lots/depots')
      .query({ depot_uuid : depotUuid, tags : [tagA.uuid, tagB.uuid] });
    helpers.api.listed(byBothTags, 1);

    const byOneTag = await agent.get('/stock/lots/depots')
      .query({ depot_uuid : depotUuid, tags : [tagA.uuid] });
    helpers.api.listed(byOneTag, 1);
    expect(byOneTag.body[0].uuid).to.equal(lotUuid);
  });
});
