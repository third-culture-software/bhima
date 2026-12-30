/**
* The Debtor Groups Controllers
*
* This module is responsible for handling all CRUD operations on debtor groups
* and helper functions.
*
* @module finance/debtors/groups
*
* @requires lib/db
* @requires lib/util
* @requires lib/errors/NotFound
*/

const { uuid } = require('../../../../lib/util');
const db = require('../../../../lib/db');
const NotFound = require('../../../../lib/errors/NotFound');
const BadRequest = require('../../../../lib/errors/BadRequest');
const FilterParser = require('../../../../lib/filter');

const identifiers = require('../../../../config/identifiers');

/** Create a new debtor group */
exports.create = create;

/** Update a debtor group */
exports.update = update;

/** Delete a debtor group */
exports.delete = remove;

/** Get debtor group details */
exports.detail = detail;

/** Get the list of debtor group */
exports.list = list;

/** [HTTP API ENDPOINT] get debtor groups invoices list */
exports.invoices = invoices;

exports.lookupDebtorGroup = lookupDebtorGroup;

exports.history = history;
exports.getDebtorGroupHistory = getDebtorGroupHistory;

/**
 * Looks up a debtor group in the database by uuid.
 *
 * @param {string} uuid - the uuid of the debtor group in question.
 * @returns {Promise} group - a promise resolving to the debtor group
 * @private
 */
async function lookupDebtorGroup(uid) {
  const sql = `
    SELECT BUID(uuid) AS uuid, enterprise_id, name, account_id, BUID(location_id) as location_id,
      phone, email, note, locked, max_debt, is_convention, BUID(price_list_uuid) AS price_list_uuid,
      apply_subsidies, apply_discounts, apply_invoicing_fees, color, is_insolvent,
      is_non_client_debtor_groups
    FROM debtor_group
    WHERE uuid = ?;
  `;

  const debtorGroup = await db.one(sql, [db.bid(uid)], uid, 'debtor group');
  debtorGroup.invoicingFees = await lookupInvoicingFees(uid);
  debtorGroup.subsidies = await lookupSubsidies(uid);
  return debtorGroup;
}

function lookupInvoicingFees(uid) {
  const sql = `
    SELECT invoicing_fee_id, label, debtor_group_invoicing_fee.created_at
    FROM debtor_group_invoicing_fee
    LEFT JOIN invoicing_fee ON debtor_group_invoicing_fee.invoicing_fee_id = invoicing_fee.id
    WHERE debtor_group_uuid = ?
  `;

  return db.exec(sql, [db.bid(uid)]);
}

function lookupSubsidies(uid) {
  const sql = `
    SELECT label, subsidy_id, debtor_group_subsidy.created_at
    FROM debtor_group_subsidy
    LEFT JOIN subsidy ON debtor_group_subsidy.subsidy_id = subsidy.id
    WHERE debtor_group_uuid = ?
  `;

  return db.exec(sql, [db.bid(uid)]);
}

/**
 * POST /debtor_groups/
 *
 * This function is responsible for creating a new debtor group.
 *
 * @function create
 * @example
 * {
 *   enterprise_id : {number},
 *   uuid : {uuid},
 *   name : {string},
 *   account_id : {number},
 *   location_id : {uuid},
 *   phone : {string},
 *   email : {string},
 *   note : {string},
 *   locked : {number},
 *   max_debt : {number},
 *   is_convention : {number},
 *   price_list_uuid : {uuid} or NULL,
 *   apply_discounts : {number},
 *   apply_invoicing_fees : {number},
 *   apply_subsidies : {number}
 *   is_insolvent : {number},
 *   is_non_client_debtor_groups : {number},
 * };
 */
async function create(req, res) {
  const sql = 'INSERT INTO debtor_group SET ? ;';

  if (req.body.is_convention === 1) {
    req.body.color = '#1E90FF';
  }

  if (req.body.is_non_client_debtor_groups === 1) {
    req.body.color = '#00FF00';
  }

  if (req.body.is_insolvent === 1) {
    req.body.color = '#FFA500';
  }

  if (req.body.locked === 1) {
    req.body.color = '#FF0000';
  }

  // convert any incoming uuids into binary
  const data = db.convert(req.body, ['price_list_uuid', 'location_id']);

  // generate a uuid if one doesn't exist, and convert to binary
  const recordUuid = data.uuid || uuid();
  data.uuid = db.bid(recordUuid);

  await db.exec(sql, data);
  res.status(201).json({ uuid : recordUuid });

}

/**
 * PUT /debtor_groups/:uuid
 *
 * This function is responsible for updating a debtor group
 *
 * @function update
 */
async function update(req, res) {
  const sql = 'UPDATE debtor_group SET ? WHERE uuid = ?;';
  const uid = db.bid(req.params.uuid);

  if (req.body.is_convention === 1) {
    req.body.color = '#1E90FF';
  }

  if (req.body.is_non_client_debtor_groups === 1) {
    req.body.color = '#00FF00';
  }

  if (req.body.is_insolvent === 1) {
    req.body.color = '#FFA500';
  }

  if (req.body.locked === 1) {
    req.body.color = '#FF0000';
  }

  // convert any incoming uuids to binary
  const data = db.convert(req.body, ['price_list_uuid', 'location_id']);

  // prevent updating the uuid, if it exists
  delete data.uuid;

  const rows = await db.exec(sql, [data, uid]);
  if (!rows.affectedRows) {
    throw new NotFound(`Could not find a debtor group with uuid ${req.params.uuid}`);
  }

  const group = await lookupDebtorGroup(req.params.uuid);
  res.status(200).json(group);
}

/**
* GET /debtor_groups/:uuid
*
* This function is responsible for retrieving details of a debtor group
*
* @function detail
*/
async function detail(req, res) {
  const group = await lookupDebtorGroup(req.params.uuid);
  res.status(200).json(group);
}

/**
 * GET /debtor_groups
 *
 * This function is responsible for retrieving list of debtor groups.
 *
 * @param {boolean} is_convention  (0 | 1) filter debtor groups in the convention column
 * @param {boolean} locked (0 | 1) filters locked debtor groups
 * @function list
 */
async function list(req, res) {
  let sql = `SELECT BUID(uuid) AS uuid, name, locked, account_id,
    is_convention, is_insolvent, is_non_client_debtor_groups, created_at FROM debtor_group `;

  if (req.query.detailed === '1') {
    /**
     * JOIN -> GROUP favoured over nested SELECT for potential performance reasons,
     * more modular solution would be:
     * (SELECT COUNT(uuid) from debtor where group_uuid = debtor_group.uuid) as total_debtors
     */
    sql = `
      SELECT BUID(debtor_group.uuid) as uuid, debtor_group.name, debtor_group.account_id,
        BUID(debtor_group.location_id) as location_id, debtor_group.phone, debtor_group.email,
        debtor_group.note, debtor_group.locked, debtor_group.max_debt, debtor_group.is_convention,
        debtor_group.is_insolvent, debtor_group.is_non_client_debtor_groups,
        BUID(debtor_group.price_list_uuid) as price_list_uuid,
        debtor_group.created_at, debtor_group.apply_subsidies, debtor_group.apply_discounts,
        debtor_group.apply_invoicing_fees,
        COUNT(debtor.uuid) as total_debtors, account.number AS account_number, color
      FROM debtor_group
      JOIN account ON account.id =  debtor_group.account_id
      LEFT JOIN debtor ON debtor.group_uuid = debtor_group.uuid
    `;

    delete req.query.detailed;
  }

  const filters = new FilterParser(req.query);

  filters.fullText('name', 'name', 'debtor_group');
  filters.fullText('account_number', 'number', 'account');
  filters.equals('locked', 'locked', 'debtor_group');
  filters.equals('is_convention', 'is_convention', 'debtor_group');
  filters.equals('is_insolvent', 'is_insolvent', 'debtor_group');
  filters.equals('is_non_client_debtor_groups', 'is_non_client_debtor_groups', 'debtor_group');

  filters.setOrder('ORDER BY debtor_group.name');
  filters.setGroup('GROUP BY debtor_group.uuid');

  const query = filters.applyQuery(sql);
  const parameters = filters.parameters();

  const rows = await db.exec(query, parameters);
  res.status(200).json(rows);
}

/**
 * GET /debtor_groups/:uuid/invoices?balanced=1
 *
 * @function invoices
 *
 * @description
 * This function is responsible for getting all invoices of a specified debtor group.
 *
 */
async function invoices(req, res) {
  const options = req.query;

  options.debtor_uuid = req.params.uuid;

  const rows = await loadInvoices(options);
  res.status(200).json(rows);

}

/**
 * @method loadInvoices
 * @description
 * This method returns the balances on invoices of debtor group
 *
 * @param {string} params A object which contains :
 * {
 *  debtor_uuid : ... // required
 *  balanced: ... // for balanced invoices
 * }
 *
 * FIXME(@jniles) - this function should just use the debtor group's account, right?  Why
 * do we need to look at each individual invoice?
 */
function loadInvoices(params) {

  // get debtors of the group
  const sqlDebtors = `
    SELECT uuid FROM debtor WHERE debtor.group_uuid = ?;
  `;

  // get invoices balance for each debtor
  let sqlInvoices = `
    SELECT BUID(i.uuid) as uuid, CONCAT_WS('.', '${identifiers.INVOICE.key}', project.abbr, i.reference) AS reference,
      SUM(debit) AS debit, SUM(credit) AS credit, SUM(debit - credit) AS balance, BUID(entity_uuid) AS entity_uuid,
      i.date, uuid_map.short_name AS entityReference
    FROM (
      SELECT record_uuid AS uuid, trans_date AS date, debit_equiv AS debit, credit_equiv AS credit,
        entity_uuid, invoice.reference, invoice.project_id
      FROM posting_journal AS pj JOIN invoice ON pj.record_uuid = invoice.uuid
      WHERE entity_uuid IN (?) AND invoice.reversed <> 1

      UNION ALL

      SELECT reference_uuid AS uuid, trans_date AS date, debit_equiv AS debit, credit_equiv AS credit,
        entity_uuid, invoice.reference, invoice.project_id
      FROM posting_journal AS pj JOIN invoice ON pj.reference_uuid = invoice.uuid
      WHERE entity_uuid IN (?) AND invoice.reversed <> 1

      UNION ALL

      SELECT reference_uuid  AS uuid, trans_date AS date, debit_equiv AS debit, credit_equiv AS credit,
        entity_uuid, invoice.reference, invoice.project_id
      FROM general_ledger AS gl JOIN invoice ON gl.reference_uuid = invoice.uuid
      WHERE entity_uuid IN (?) AND invoice.reversed <> 1

      UNION ALL

      SELECT record_uuid AS uuid, trans_date AS date, debit_equiv AS debit, credit_equiv AS credit,
        entity_uuid, invoice.reference, invoice.project_id
      FROM general_ledger AS gl JOIN invoice ON gl.record_uuid = invoice.uuid
      WHERE entity_uuid IN (?) AND invoice.reversed <> 1
    ) AS i
    JOIN project ON i.project_id = project.id
    JOIN uuid_map ON i.entity_uuid = uuid_map.uuid
    GROUP BY i.uuid
  `;

  // balanced or not
  // Payment must only be made for invoices whose balances are strictly greater than Zero
  sqlInvoices += params.balanced ? ' HAVING balance = 0 ' : ' HAVING balance > 0 ';

  const bid = db.bid(params.debtor_uuid);

  return db.exec(sqlDebtors, [bid])
    .then((result) => {
      if (!result.length) { return []; }
      const uuids = result.map(item => item.uuid);
      return db.exec(sqlInvoices, [uuids, uuids, uuids, uuids]);
    });
}

/**
 * @method delete
 *
 * @description
 * This method removes the debtor group from the system.
 */
async function remove(req, res) {
  const sql = 'DELETE FROM debtor_group WHERE uuid = ?;';
  const uid = db.bid(req.params.uuid);
  const rows = await db.exec(sql, [uid]);
  if (!rows.affectedRows) {
    throw new BadRequest(
      `Cannot delete the debtor group with id ${req.params.uuid}`,
      'DEBTOR_GROUP.FAILURE_DELETE',
    );
  }

  res.sendStatus(204);
}

/**
 * @function getDebtorGroupHistory
 *
 * @description
 * Finds the history of debtor group changes of a debtor.
 */
function getDebtorGroupHistory(debtorUuid, limit = 0) {
  let sql = `
    SELECT dg_prev.name AS group_prev, dg_next.name AS group_next, dgh.created_at,
      u.display_name AS 'user'
    FROM debtor_group_history dgh
    JOIN debtor_group dg_prev ON dg_prev.uuid = dgh.previous_debtor_group
    JOIN debtor_group dg_next ON dg_next.uuid = dgh.next_debtor_group
    JOIN user u ON u.id = dgh.user_id
    WHERE dgh.debtor_uuid = ?
    ORDER BY dgh.created_at DESC
  `;

  if (limit) {
    sql += `LIMIT ${limit};`;
  }

  return db.exec(sql, db.bid(debtorUuid));
}

// retrieve all informations about patient's debtor group change
async function history(req, res) {
  const { debtorUuid } = req.params;
  const limit = req.query.limit || 5;
  const rows = await getDebtorGroupHistory(debtorUuid, limit);
  res.status(200).json(rows);
}
