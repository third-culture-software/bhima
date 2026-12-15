/**
 * The Location API
 *
 * routes:
 *   /locations/villages
 *   /locations/sectors
 *   /locations/provinces
 *   /locations/village/:uuid
 *   /locations/sector/:uuid
 *   /locations/province/:uuid
 *   /locations/detail/:uuid
 *
 * Each endpoint returns a table with all information available.
 * Endpoints taking UUIDs return only the records matching the UUID
 */

const { uuid } = require('../../lib/util');
const db = require('../../lib/db');

exports.lookupVillage = lookupVillage;

/**
 * GET /locations/villages
 *
 * This method lists all the villages from the database.
 *
 * Query Parameters:
 *  ?sector={uuid}
 * @param req
 * @param res
 * @function villages
 * @returns {Array} an array of (uuid, name)
 */
exports.villages = async function villages(req, res) {

  let sql;
  if (req.query.detailed === '1') {
    sql = `
      SELECT BUID(v.uuid) as uuid, v.name, v.longitude, v.latitude,
        BUID(sector.uuid) AS sectorUuid, sector.name as sector_name,
        province.name AS province_name, BUID(province.uuid) AS provinceUuid, 
        country.name AS country_name,
        BUID(country.uuid) AS countryUuid
      FROM village v
        JOIN sector
        JOIN province JOIN country ON
        v.sector_uuid = sector.uuid AND
        sector.province_uuid = province.uuid AND
        province.country_uuid = country.uuid `;
  } else {
    sql = 'SELECT BUID(v.uuid) as uuid, v.name, v.longitude, v.latitude FROM village v ';
  }

  sql += (req.query.sector)
    ? 'WHERE v.sector_uuid = ? ORDER BY v.name ASC;'
    : 'ORDER BY v.name ASC;';

  const sector = req.query.sector ? db.bid(req.query.sector) : '';
  const data = await db.exec(sql, [sector]);
  res.status(200).json(data);

};

/**
 * GET /locations/sectors
 *
 * This method lists all the sectors in the database.
 *
 * Query Parameters:
 *  ?province={uuid}
 * @param req
 * @param res
 * @function sectors
 * @returns {Array} an array of (uuid, name)
 */
exports.sectors = async function sectors(req, res) {
  let sql;

  // send a larger response if detailed is 1
  if (req.query.detailed === '1') {
    sql = `SELECT BUID(sector.uuid) as uuid, sector.name,
        province.name AS province_name, BUID(province.uuid) AS provinceUuid, country.name AS country_name,
        BUID(country.uuid) AS countryUuid
      FROM sector JOIN province JOIN country ON
        sector.province_uuid = province.uuid AND
        province.country_uuid = country.uuid`;
  } else {
    sql = 'SELECT BUID(sector.uuid) as uuid, sector.name FROM sector ';
  }

  sql += (req.query.province)
    ? ' WHERE sector.province_uuid = ? ORDER BY sector.name ASC;'
    : ' ORDER BY sector.name ASC;';

  const province = req.query.province ? db.bid(req.query.province) : '';

  const data = await db.exec(sql, [province]);
  res.status(200).json(data);
};

/**
 * GET /locations/provinces
 *
 * This method lists all the provinces in the database.
 *
 * Query Parameters:
 *  ?country={uuid}
 * @param req
 * @param res
 * @function provinces
 * @returns {Array} an array of (uuid, name)
 */
exports.provinces = async function provinces(req, res) {
  let sql;

  // send a larger response if detailed is 1
  if (req.query.detailed === '1') {
    sql = `
      SELECT
        BUID(province.uuid) as uuid, province.name, country.name AS country_name,
        BUID(province.country_uuid) AS countryUuid
      FROM
        province
      JOIN
        country ON province.country_uuid = country.uuid`;
  } else {
    sql = `
      SELECT
        BUID(province.uuid) as uuid, province.name
      FROM province`;
  }

  sql += (req.query.country)
    ? ' WHERE province.country_uuid = ? ORDER BY province.name ASC;'
    : ' ORDER BY province.name ASC;';

  const country = req.query.country ? db.bid(req.query.country) : '';

  const data = await db.exec(sql, [country]);
  res.status(200).json(data);
};

/**
 * GET /locations/countries
 *
 * This method lists all the countries in the database.
 * @param req
 * @param res
 * @function countries
 * @returns {Array} an array of (uuid, name)
 */
exports.countries = async function countries(req, res) {
  const sql = `
    SELECT
      BUID(country.uuid) as uuid, country.name
    FROM
      country
    ORDER BY country.name ASC;`;

  const data = await db.exec(sql);
  res.status(200).json(data);
};

/**
 *
 * @param uid
 */
function lookupVillage(uid) {
  // convert hex uuid into binary
  const bid = db.bid(uid);

  const sql = `
    SELECT BUID(village.uuid) as uuid, village.name, sector.name AS sector_name, BUID(sector.uuid) AS sector_uuid,
      province.name AS province_name, country.name AS country_name,
      village.longitude, village.latitude
    FROM village JOIN sector JOIN province JOIN country ON
      village.sector_uuid = sector.uuid AND
      sector.province_uuid = province.uuid AND
      province.country_uuid = country.uuid
    WHERE village.uuid = ?;`;

  return db.one(sql, [bid]);
}

/**
 *
 * @param uid
 */
function lookupSector(uid) {
  // convert hex to binary
  const bid = db.bid(uid);

  const sql = `SELECT BUID(sector.uuid) as uuid, sector.name,
      province.name AS province_name, country.name AS country_name
    FROM sector JOIN province JOIN country ON
      sector.province_uuid = province.uuid AND
      province.country_uuid = country.uuid
    WHERE sector.uuid = ?;`;

  return db.one(sql, [bid]);
}

/**
 *
 * @param uid
 */
function lookupProvince(uid) {
  const bid = db.bid(uid);

  const sql = `SELECT BUID(province.uuid) as uuid, province.name, country.name AS country_name
    FROM province JOIN country ON
      province.country_uuid = country.uuid
    WHERE province.uuid = ?;`;

  return db.one(sql, [bid]);
}

/**
 *
 * @param uid
 */
function lookupCountry(uid) {
  const bid = db.bid(uid);

  const sql = `SELECT BUID(country.uuid) as uuid, country.name
    FROM country
    WHERE country.uuid = ?;`;

  return db.one(sql, [bid]);
}

/**
 * GET /locations/detail/:uuid
 *
 * This method looks up a detailed location reference from the database and
 * returns it as a JSON object.
 * @param req
 * @param res
 * @function detail
 * @returns {object} JSON object with keys {villageUuid, village, sectorUuid,
 * sector, countryUuid, country}
 */
exports.detail = async function detail(req, res) {
  const bid = db.bid(req.params.uuid);

  const sql = `SELECT BUID(village.uuid) AS villageUuid, village.name AS village, sector.name AS sector,
      BUID(sector.uuid) AS sectorUuid, province.name AS province, BUID(province.uuid) AS provinceUuid,
      country.name AS country, BUID(country.uuid) AS countryUuid,
      village.longitude, village.latitude
    FROM village, sector, province, country
    WHERE village.sector_uuid = sector.uuid AND
      sector.province_uuid = province.uuid AND
      province.country_uuid = country.uuid AND village.uuid = ?;`;

  const row = await db.one(sql, [bid]);
  res.status(200).json(row);
};

/**
 * GET /locations/detail/
 *
 * This method looks up a detailed location reference from the database and
 * returns it as a JSON object.
 * @param req
 * @param res
 * @function detail
 * @returns {object} JSON object with keys {villageUuid, village, sectorUuid,
 * sector, countryUuid, country}
 */
exports.list = async function list(req, res) {
  const sql = `SELECT BUID(village.uuid) AS villageUuid, village.name AS village, sector.name AS sector,
      BUID(sector.uuid) AS sectorUuid, province.name AS province, BUID(province.uuid) AS provinceUuid,
      country.name AS country, BUID(country.uuid) AS countryUuid,
      village.longitude, village.latitude
    FROM village, sector, province, country
    WHERE village.sector_uuid = sector.uuid AND
      sector.province_uuid = province.uuid AND
      province.country_uuid = country.uuid ;`;

  const data = await db.exec(sql);
  res.status(200).json(data);
};

/** bindings for creation methods */
exports.create = {};

/**
 * POST /locations/country
 *
 * This method creates a country reference in the database and returns its uuid.
 * @param req
 * @param res
 * @function createCountry
 * @returns {string} uuid - the unique id for the country.
 */
exports.create.country = async function createCountry(req, res) {
  // create a UUID if not provided
  req.body.uuid = req.body.uuid || uuid();

  const sql = `INSERT INTO country (uuid, name) VALUES (?, ?);`;

  await db.exec(sql, [db.bid(req.body.uuid), req.body.name]);
  res.status(201).json({ uuid : req.body.uuid });
};

/**
 * POST /locations/province
 *
 * This method creates a province reference, linked to a country, in the
 * database and returns its uuid.
 * @param req
 * @param res
 * @function createProvince
 * @returns {string} uuid - the uuid for the province.
 */
exports.create.province = async function createProvince(req, res) {
  const data = db.convert(req.body, [
    'village_uuid', 'sector_uuid', 'province_uuid', 'country_uuid',
  ]);

  // create a UUID if not provided
  data.uuid = data.uuid || uuid();

  const sql = 'INSERT INTO province (uuid, name, country_uuid) VALUES (?);';

  await db.exec(sql, [[db.bid(data.uuid), data.name, data.country_uuid]]);
  res.status(201).json({ uuid : data.uuid });
};

/**
 * POST /locations/sector
 *
 * This method creates a sector reference, linked to a province, in the
 * database and returns its uuid.
 * @param req
 * @param res
 * @function createSector
 * @returns {string} uuid - the unique id for the sector.
 */
exports.create.sector = async function createSector(req, res) {
  const data = db.convert(req.body, ['province_uuid']);

  // create a UUID if not provided
  data.uuid = data.uuid || uuid();

  const sql = `INSERT INTO sector (uuid, name, province_uuid) VALUES (?);`;

  await db.exec(sql, [[db.bid(data.uuid), data.name, data.province_uuid]]);
  res.status(201).json({ uuid : data.uuid });
};

/**
 * POST /locations/villages
 *
 * This method creates a village reference, linked to a sector, in the
 * database and returns its uuid.
 * @param req
 * @param res
 * @function createVillage
 * @returns {string} uuid - the unique id for the village.
 */
exports.create.village = async function createVillage(req, res) {
  const data = db.convert(req.body, ['sector_uuid']);

  // create a UUID if not provided
  data.uuid = data.uuid || uuid();

  const sql = `INSERT INTO village (uuid, name, sector_uuid, longitude, latitude) VALUES (?);`;

  await db.exec(sql, [[db.bid(data.uuid), data.name, data.sector_uuid, data.longitude, data.latitude]]);
  res.status(201).json({ uuid : data.uuid });
};

/** bindings for update methods */
exports.update = {};

/**
 * PUT /locations/countries/:uuid
 *
 * This method update a country reference in the database.
 * @param req
 * @param res
 * @function updateCountry
 */
exports.update.country = async function updateCountry(req, res) {
  const bid = db.bid(req.params.uuid);
  const sql = 'UPDATE country SET ? WHERE uuid = ?;';

  // prevent updating the uuid
  delete req.body.uuid;

  const data = db.convert(req.body, [
    'village_uuid', 'sector_uuid', 'province_uuid', 'country_uuid',
  ]);

  await db.exec(sql, [data, bid]);
  const record = await lookupCountry(req.params.uuid);
  res.status(200).json(record);
};

/**
 * PUT /locations/provinces/:uuid
 *
 * This method Updates a province reference
 * @param req
 * @param res
 * @function updateProvince
 */
exports.update.province = async function updateProvince(req, res) {
  const bid = db.bid(req.params.uuid);
  const sql = 'UPDATE province SET ? WHERE uuid = ?;';

  // prevent updating the uuid
  delete req.body.uuid;

  const data = db.convert(req.body, [
    'village_uuid', 'sector_uuid', 'province_uuid', 'country_uuid',
  ]);

  await db.exec(sql, [data, bid]);
  const record = await lookupProvince(req.params.uuid);
  res.status(200).json(record);

};

/**
 * PUT /locations/sectors/:uuid
 *
 * This method Updates a sector reference, linked to a province, in the
 * @param req
 * @param res
 * @function updateSector
 */
exports.update.sector = async function updateSector(req, res) {
  const bid = db.bid(req.params.uuid);
  const sql = `UPDATE sector SET ? WHERE uuid = ?;`;

  // prevent updating the uuid
  delete req.body.uuid;

  const data = db.convert(req.body, [
    'village_uuid', 'sector_uuid', 'province_uuid', 'country_uuid',
  ]);

  await db.exec(sql, [data, bid]);
  const record = await lookupSector(req.params.uuid);
  res.status(200).json(record);

};

/**
 * PUT /locations/villages/:uuid
 *
 * This method updates a village reference, linked to a sector, in the
 * @param req
 * @param res
 * @function updateVillage
 */
exports.update.village = async function updateVillage(req, res) {
  const bid = db.bid(req.params.uuid);

  const sql = `UPDATE village SET ? WHERE uuid = ?;`;

  // prevent updating the uuid
  delete req.body.uuid;

  const data = db.convert(req.body, [
    'village_uuid', 'sector_uuid', 'province_uuid', 'country_uuid',
  ]);

  await db.exec(sql, [data, bid]);
  const record = await lookupVillage(req.params.uuid);
  res.status(200).json(record);

};

exports.delete = {};

exports.delete.country = async (req, res) => {
  const sql = 'DELETE FROM country WHERE uuid=?';
  const _uuid = db.bid(req.params.uuid);
  await db.exec(sql, _uuid);
  res.sendStatus(204);
};

exports.delete.province = async (req, res) => {
  const sql = 'DELETE FROM province WHERE uuid=?';
  const _uuid = db.bid(req.params.uuid);
  await db.exec(sql, _uuid);
  res.sendStatus(204);
};

exports.delete.sector = async (req, res) => {
  const sql = 'DELETE FROM sector WHERE uuid=?';
  const _uuid = db.bid(req.params.uuid);
  await db.exec(sql, _uuid);
  res.sendStatus(204);
};

exports.delete.village = async (req, res) => {
  const sql = 'DELETE FROM village WHERE uuid=?';
  const _uuid = db.bid(req.params.uuid);
  await db.exec(sql, _uuid);
  res.sendStatus(204);
};

exports.merge = async (req, res) => {
  const { selected, other, locationStatus } = req.body;

  const transaction = db.transaction();

  if (locationStatus === 'country') {
    const replaceCountryInProvince = `
      UPDATE province SET country_uuid = ? WHERE country_uuid = ?;`;

    const removeOtherCountry = `
      DELETE FROM country WHERE uuid = ?;`;

    transaction
      .addQuery(replaceCountryInProvince, [db.bid(selected), db.bid(other)])
      .addQuery(removeOtherCountry, [db.bid(other)]);
  } else if (locationStatus === 'province') {

    const replaceProvinceInSector = `
      UPDATE sector SET province_uuid = ? WHERE province_uuid = ?;`;

    const removeOtherProvince = `
      DELETE FROM province WHERE uuid = ?;`;

    transaction
      .addQuery(replaceProvinceInSector, [db.bid(selected), db.bid(other)])
      .addQuery(removeOtherProvince, [db.bid(other)]);
  } else if (locationStatus === 'sector') {

    const replaceSectorInVillage = `
      UPDATE village SET sector_uuid = ? WHERE sector_uuid = ?;`;

    const removeOtherSector = `
      DELETE FROM sector WHERE uuid = ?;`;

    transaction
      .addQuery(replaceSectorInVillage, [db.bid(selected), db.bid(other)])
      .addQuery(removeOtherSector, [db.bid(other)]);
  } else if (locationStatus === 'village') {

    // debtor_group
    const replaceVillageInDebtorGroup = `
      UPDATE debtor_group SET location_id = ? WHERE location_id = ?;`;

    // enterprise
    const replaceVillageInEnterprise = `
      UPDATE enterprise SET location_id = ? WHERE location_id = ?;`;

    // Patient
    const replaceVillageInPatient1 = `
      UPDATE patient SET current_location_id = ? WHERE current_location_id = ?;`;

    const replaceVillageInPatient2 = `
      UPDATE patient SET origin_location_id = ? WHERE origin_location_id = ?;`;

    const removeOtherVillage = `
      DELETE FROM village WHERE uuid = ?;`;

    transaction
      .addQuery(replaceVillageInDebtorGroup, [db.bid(selected), db.bid(other)])
      .addQuery(replaceVillageInEnterprise, [db.bid(selected), db.bid(other)])
      .addQuery(replaceVillageInPatient1, [db.bid(selected), db.bid(other)])
      .addQuery(replaceVillageInPatient2, [db.bid(selected), db.bid(other)])
      .addQuery(removeOtherVillage, [db.bid(other)]);
  }

  await transaction.execute();
  res.sendStatus(200);
};
