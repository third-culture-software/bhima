/**
 * The /journal HTTP API endpoint
 * @module finance/journal/
 * @description
 * This module is responsible for handling CRUD operations
 * against the `posting journal` table.
 * @requires lib/db
 * @requires lib/util
 * @requires lib/filter
 * @requires lib/errors/NotFound
 * @requires lib/errors/BadRequest
 */

const debug = require('debug')('bhima:journal:index');
const { uuid } = require('../../../lib/util');

// module dependencies
const db = require('../../../lib/db');
const FilterParser = require('../../../lib/filter');
const { NotFound, BadRequest } = require('../../../lib/errors');

const identifiers = require('../../../config/identifiers');

const hrRecordToTableMap = {};
Object.values(identifiers).forEach(v => {
  hrRecordToTableMap[v.key] = v.table;
});

// services
const FiscalService = require('../fiscal');
const VoucherService = require('../vouchers');

// expose to the api
exports.list = list;
exports.getTransaction = getTransaction;
exports.reverse = reverse;
exports.reverseTransaction = reverseTransaction;
exports.find = find;
exports.buildTransactionQuery = buildTransactionQuery;
exports.getTransactionEditHistory = getTransactionEditHistory;

exports.editTransaction = editTransaction;
exports.count = count;
exports.log = log;
exports.findJournalLog = findJournalLog;

const isUndefined = (value) => typeof value === 'undefined';

/**
 *
 * @param req
 * @param res
 */
async function log(req, res) {
  const options = req.query;
  const { query, parameters } = findJournalLog(options);
  const rows = await db.exec(query, parameters);
  const data = rows.map(item => {
    item.value = JSON.parse(item.value);
    return item;
  });
  res.status(200).json(data);
}

/**
 *
 * @param options
 */
function findJournalLog(options) {
  db.convert(options, ['record_uuid']);
  const filters = new FilterParser(options, { tableAlias : 'th' });

  // journal log
  const sql = `
    SELECT 
      BUID(th.uuid) AS uuid,
      BUID(th.record_uuid) AS record_uuid,
      th.timestamp AS timestamp,
      th.value AS value,
      th.action,
      u.display_name,
      dm.short_name as hrRecord
    FROM transaction_history th
    JOIN user u ON u.id = th.user_id
    LEFT JOIN uuid_map dm ON dm.uuid = th.record_uuid
  `;

  filters.fullText('description', 'value');
  filters.fullText('hrRecord', 'value');
  filters.fullText('trans_id', 'value');

  filters.equals('action');
  filters.equals('user_id');

  filters.dateFrom('custom_period_start', 'timestamp', 'th');
  filters.dateTo('custom_period_end', 'timestamp', 'th');

  filters.period('period', 'timestamp', 'th');
  filters.setOrder('ORDER BY th.timestamp DESC');

  const query = filters.applyQuery(sql);
  const parameters = filters.parameters();
  return { query, parameters };
}

/**
 * Looks up a transaction by record_uuid.
 * @param {string} record_uuid - the record uuid
 * @param recordUuid
 * @returns {Promise} object - a promise resolving to the part of transaction object.
 */
async function lookupTransaction(recordUuid) {

  debug(`Looking up transaction with record_uuid: ${recordUuid}.`);

  const options = {
    record_uuid : recordUuid,
    includeNonPosted : true,
  };

  const result = await find(options);

  debug(`Found ${result.length} records.`);

  if (result.length === 0) {
    throw new NotFound(`Could not find a transaction with record_uuid: ${recordUuid}.`);
  }

  return result;
}

// @TODO(sfount) find a more efficient way of combining multiple table sets than a union all on the final results
//               - new method should be proven as more efficient on large data sets before being accepted
//
// Current merge logic : subset 1 UNION ALL subset 2 ORDER
// 1. select all from the posting journal including all joins, conditions etc.
// 2. select all from the general ledger including all joins, conditions etc.
// 3. UNION ALL between both complete sets of data
// 4. Apply date order
/**
 *
 * @param options
 * @param includeNonPosted
 */
function naiveTransactionSearch(options, includeNonPosted) {
  // hack to ensure only the correct amount of rows are returned - this should be improved
  // in the more efficient method of selection
  let limitCondition = '';
  if (options.limit) {
    limitCondition = ` LIMIT ${Number(options.limit)}`;
  }

  if (!includeNonPosted) {
    const query = buildTransactionQuery(structuredClone(options), false);
    return db.exec(`(${query.sql}) ORDER BY trans_date DESC ${limitCondition}`, query.parameters);
  }

  // clone options as filter parsing process mutates object
  const posted = buildTransactionQuery(structuredClone(options), true);
  const nonPosted = buildTransactionQuery(structuredClone(options), false);

  const combinedParameters = posted.parameters.concat(nonPosted.parameters);

  return db.exec(
    `(${posted.sql}) UNION ALL (${nonPosted.sql}) ORDER BY trans_date DESC ${limitCondition}`,
    combinedParameters,
  );
}

// if posted ONLY return posted transactions
// if not posted ONLY return non-posted transactions
/**
 *
 * @param options
 * @param posted
 */
function buildTransactionQuery(options, posted) {
  db.convert(options, [
    'uuid', 'record_uuid', 'uuids', 'record_uuids', 'reference_uuid', 'entity_uuid', 'stockReference',
  ]);

  const filters = new FilterParser(options, { tableAlias : 'p' });

  const table = posted ? 'general_ledger' : 'posting_journal';

  // TODO(@jniles) - make this a toggle that we can turn on/off on the client.
  options.includeExchangeRate = true;
  const includeExchangeRate = options.includeExchangeRate
    ? ',   CAST(1 AS DECIMAL(27, 18)) / GetExchangeRate(pro.enterprise_id, c.id, p.trans_date) AS rate'
    : '';

  const sql = `
    SELECT BUID(p.uuid) AS uuid, ${posted} as posted, p.project_id, p.fiscal_year_id, p.period_id,
      p.trans_id, p.trans_date, BUID(p.record_uuid) AS record_uuid,
      dm1.short_name AS hrRecord, p.description, p.account_id, p.debit, p.credit,
      p.debit_equiv, p.credit_equiv, p.currency_id, c.name AS currencyName,
      BUID(p.entity_uuid) AS entity_uuid, em.short_name AS hrEntity,
      BUID(p.reference_uuid) AS reference_uuid, dm2.short_name AS hrReference,
      p.comment, p.transaction_type_id, p.user_id, pro.abbr,
      pro.name AS project_name, tp.text AS transaction_type_text,
      a.number AS account_number, a.type_id AS account_type_id, a.label AS account_label,
      p.trans_id_reference_number, p.cost_center_id, cc.label as costCenterLabel, p.created_at,
      u.display_name ${includeExchangeRate}
    FROM ${table} p
      JOIN project pro ON pro.id = p.project_id
      JOIN account a ON a.id = p.account_id
      LEFT JOIN transaction_type tp ON tp.id = p.transaction_type_id
      JOIN user u ON u.id = p.user_id
      JOIN currency c ON c.id = p.currency_id
      LEFT JOIN cost_center cc ON cc.id = p.cost_center_id
      LEFT JOIN uuid_map em ON em.uuid = p.entity_uuid
      LEFT JOIN uuid_map dm1 ON dm1.uuid = p.record_uuid
      LEFT JOIN uuid_map dm2 ON dm2.uuid = p.reference_uuid
  `;

  filters.period('period', 'trans_date');
  filters.dateFrom('custom_period_start', 'trans_date');
  filters.dateTo('custom_period_end', 'trans_date');
  filters.fullText('description');
  filters.fullText('comment');

  filters.equals('user_id');
  filters.equals('account_id');
  filters.equals('account_type_id', 'type_id', 'a');
  filters.equals('project_id');
  filters.equals('trans_id');
  filters.equals('record_uuid');
  filters.equals('reference_uuid');
  filters.equals('currency_id');

  if (options.cost_center_id > -1) {
    filters.equals('cost_center_id');
  } else {
    filters.custom('cost_center_id', 'p.cost_center_id IS NULL', 'p');
  }

  filters.equals('comment');
  filters.equals('hrEntity', 'short_name', 'em');
  filters.equals('hrRecord', 'short_name', 'dm1');
  filters.equals('hrReference', 'short_name', 'dm2');
  filters.equals('entity_uuid');
  filters.equals('stockReference', 'reference_uuid', 'p');
  filters.custom('currency_id', 'c.id=?');

  // null cost center for only expense accounts
  const nullCC = 'p.cost_center_id IS NULL AND (a.type_id = 5)';
  filters.custom('showOnlyNullCostCenter', nullCC, 'p');

  filters.custom('transaction_type_id', 'p.transaction_type_id IN (?)', options.transaction_type_id);
  filters.custom('uuids', 'p.uuid IN (?)', [options.uuids]);
  filters.custom('record_uuids', 'p.record_uuid IN (?)', [options.record_uuids]);
  filters.custom('accounts_id', 'p.account_id IN (?)', [options.accounts_id]);
  const { amount } = options;
  filters.custom(
    'amount', '(credit = ? OR debit = ? OR credit_equiv = ? OR debit_equiv = ?)',
    [amount, amount, amount, amount],
  );

  return {
    sql : filters.applyQuery(sql),
    parameters : filters.parameters(),
  };
}

/**
 * @param options
 * @function find
 * @description
 * This function filters the posting journal by query parameters passed in via
 * the options object.  If no query parameters are provided, the method will
 * return all items in the posting journal
 *
 * includeNonPosted
 * includeAggregates
 */
function find(options) {
  if (options.includeNonPosted && Boolean(Number(options.includeNonPosted))) {
    delete options.includeNonPosted;
    return naiveTransactionSearch(options, true);
  }

  return naiveTransactionSearch(options, false);
}

/**
 *
 * @param rows
 * @param includeNonPosted
 */
function postProcessFullTransactions(rows, includeNonPosted) {
  // get a list of unique record uuids
  const records = rows
    .map(row => row.record_uuid)
    .filter((value, idx, arr) => arr.indexOf(value) === idx);

  return find({ record_uuids : records, includeNonPosted });
}

/**
 * @param req
 * @param res
 * @function list
 * @description
 * This function simply uses the find() method to filter the posting journal and
 * (optionally) the general ledger. If the "showFullTransactions" option is
 * passed to the query string, the entire transaction matching the filter
 * parameters will be shown.
 */
async function list(req, res) {
  // cache this the "nonposted" query in case in case we need to look up the
  // full transaction records.
  const { includeNonPosted, showFullTransactions } = req.query;
  let journalResults = await find(req.query);
  const hasEmptyResults = journalResults.length === 0;

  const hasFullTransactions = showFullTransactions
      && Boolean(Number(showFullTransactions));

  // only do a second pass if we have data and have requested the full transaction
  // records
  if (!hasEmptyResults && hasFullTransactions) {
    journalResults = await postProcessFullTransactions(journalResults, includeNonPosted);
  }

  res.status(200).send(journalResults);
}

/**
 * GET /journal/:record_uuid
 * send back a set of lines which have the same record_uuid the which provided by the user
 * @param req
 * @param res
 */
async function getTransaction(req, res) {
  const transaction = await lookupTransaction(req.params.record_uuid);
  res.status(200).json(transaction);
}

// @TODO(sfount) move edit transaction code to separate server controller - split editing process
//               up into smaller self contained methods
/**
 *
 * @param req
 * @param res
 */
async function editTransaction(req, res) {
  const REMOVE_JOURNAL_ROW = 'DELETE FROM posting_journal WHERE uuid = ?;';
  const UPDATE_JOURNAL_ROW = 'UPDATE posting_journal SET ? WHERE uuid = ?;';
  const INSERT_JOURNAL_ROW = 'INSERT INTO posting_journal SET ?;';
  const UPDATE_TRANSACTION_HISTORY = 'INSERT INTO transaction_history SET ?;';
  const UPDATE_RECORD_EDITED_FLAG = 'UPDATE ?? SET edited = 1 WHERE uuid = ?;';

  debug(`#editTransaction(): Beginning edit transaction for record_uuid: ${req.params.record_uuid}.`);

  const { record_uuid : recordUuid } = req.params;
  const { changed : rowsChanged, added : rowsAdded, removed : rowsRemoved } = req.body;

  const transaction = db.transaction();

  rowsRemoved.forEach(row => {
    const deletedTransactionHistory = {
      uuid : db.bid(uuid()),
      record_uuid : db.bid(row.uuid),
      user_id : req.session.user.id,
      action : 'deleted',
      value : JSON.stringify(row),
    };

    transaction.addQuery(UPDATE_TRANSACTION_HISTORY, deletedTransactionHistory);
    transaction.addQuery(REMOVE_JOURNAL_ROW, [db.bid(row.uuid)]);
  });

  // verify that this transaction is NOT in the general ledger already
  // @FIXME(sfount) this logic needs to be updated when allowing super user editing
  const transactionToEdit = await lookupTransaction(recordUuid);
  const [{ posted, hrRecord }] = transactionToEdit;
  const transactionId = transactionToEdit[0].trans_id;

  debug(`#editTransaction(): Transaction being edited is: ${transactionId} (${hrRecord}).`);
  debug(`#editTransaction(${transactionId}): This transaction is ${posted ? 'posted' : 'unposted'}`);

  // recordTableToEdit is now either voucher, invoice, or cash
  const [prefix] = hrRecord.split('.');
  const recordTableToEdit = hrRecordToTableMap[prefix];
  debug(`#editTransaction(${transactionId}): The parent table of the transaction is: ${recordTableToEdit}.`);

  // check the source (posted vs. non-posted) of the first transaction row
  if (posted) {
    debug(`#editTransaction(${transactionId}): Aborting edit.`);
    throw new BadRequest(
      `Posted transactions cannot be edited.  Transaction ${transactionId} is already posted.`,
      'POSTING_JOURNAL.ERRORS.TRANSACTION_ALREADY_POSTED',
    );
  }

  // make sure that the user tools cannot simply remove all rows without going through
  // the deletion API
  const allRowsRemoved = (rowsAdded.length === 0 && rowsRemoved.length >= transactionToEdit.length);
  const singleRow = ((rowsAdded.length - rowsRemoved.length) + transactionToEdit.length) === 1;

  debug(`#editTransaction(${transactionId}): Original transaction length ${transactionToEdit.length} rows.`);
  debug(`#editTransaction(${transactionId}): The number of rows to be added is ${rowsAdded.length} rows.`);
  debug(`#editTransaction(${transactionId}): The number of rows to be removed is ${rowsRemoved.length} rows.`);

  if (allRowsRemoved || singleRow) {
    debug(`#editTransaction(${transactionId}): Too few remaining rows after edits applied!`);
    debug(`#editTransaction(${transactionId}): Aborting edit.`);
    throw new BadRequest(
      `Transaction ${transactionId} has too few rows!  A valid transaction must contain at least two rows.`,
      'POSTING_JOURNAL.ERRORS.TRANSACTION_MUST_CONTAIN_ROWS',
    );
  }

  // retrieve the transaction date
  const transDate = getTransactionDate(transactionToEdit, rowsChanged);
  const fiscalYear = await FiscalService.lookupFiscalYearByDate(transDate);

  if (fiscalYear.locked) {
    debug(`#editTransaction(${transactionId}): The transaction date is ${transDate} in a locked fiscal year.`);
    debug(`#editTransaction(${transactionId}): Aborting edit.`);

    throw new BadRequest(
      `${fiscalYear.label} is closed and locked.  You cannot make transactions against it.`,
      'POSTING_JOURNAL.ERRORS.CLOSED_FISCAL_YEAR',
    );
  }

  // continue with editing - transform requested additional columns
  let result = await transformColumns(rowsAdded, true, transactionToEdit, fiscalYear);

  result.forEach(row => {
    db.convert(row, ['uuid', 'record_uuid', 'entity_uuid', 'reference_uuid']);
    transaction.addQuery(INSERT_JOURNAL_ROW, [row]);
  });

  // the rowsChanged is often a uuid -> object mapping
  const rc = Array.isArray(rowsChanged) ? 
    rowsChanged :
    Object.entries(rowsChanged)
      .map(([changed_uuid, changed_record]) => ({uuid: changed_uuid, ...changed_record}));

  result = await transformColumns(rc, false, transactionToEdit, fiscalYear);

  // NOTE: this "result" is an object, so it requires a different iteration
  for (const [uid, row] of Object.entries(result)) {
    db.convert(row, ['entity_uuid']);
    transaction.addQuery(UPDATE_JOURNAL_ROW, [row, db.bid(uid)]);
  }

  // record the transaction history once the transaction has been updated.
  const row = transactionToEdit[0];
  const transactionHistory = {
    uuid : db.bid(uuid()),
    record_uuid : db.bid(row.record_uuid),
    user_id : req.session.user.id,
    value : JSON.stringify(row),
  };

  transaction
    .addQuery(UPDATE_RECORD_EDITED_FLAG, [recordTableToEdit, db.bid(row.record_uuid)])
    .addQuery(UPDATE_TRANSACTION_HISTORY, [transactionHistory]);

  await transaction.execute();

  // transaction changes written successfully - return latest version of transaction
  const updatedRows = await lookupTransaction(recordUuid);
  res.status(200).json(updatedRows);

  // 1. make changes with update methods ('SET ?') etc.
  // 2. run changes through trial balance
  // 3. roll back transaction

  // edit transaction with uuid - uuid
}

// converts all valid posting journal editable columns into data representations
// returns valid errors for incorrect data
// @TODO Many requests are made vs. getting one look up table and using that - this can be greatly optimised
/**
 *
 * @param rows
 * @param newRecord
 * @param transactionToEdit
 * @param setFiscalData
 */
function transformColumns(rows, newRecord, transactionToEdit, setFiscalData) {
  const ACCOUNT_NUMBER_QUERY = 'SELECT id FROM account WHERE number = ?';
  const ENTITY_UUID_QUERY = 'SELECT uuid FROM uuid_map WHERE short_name = ? AND type = "entity"';
  const UUID_QUERY = 'SELECT uuid FROM uuid_map WHERE short_name = ?';
  const EXCHANGE_RATE_QUERY = `
    SELECT ? * IF(enterprise.currency_id = ?, 1, GetExchangeRate(enterprise.id, ?, ?)) AS amount FROM enterprise
    JOIN project ON enterprise.id = project.enterprise_id WHERE project.id = ?;
  `;

  const EXCHANGE_RATE_REVERSE_QUERY = `
    SELECT ? * IF(enterprise.currency_id = ?, 1, (CAST(1 AS DECIMAL(27, 18)) / GetExchangeRate(enterprise.id, ?, ?))) AS amount FROM enterprise
    JOIN project ON enterprise.id = project.enterprise_id WHERE project.id = ?;
  `;

  // these are global/shared properties of the current transaction
  // TODO(@jniles) - define these shared properties in an isomorphic way to share between
  // client and server.
  const projectId = transactionToEdit[0].project_id;
  const transactionDate = transactionToEdit[0].trans_date;
  const currencyId = transactionToEdit[0].currency_id;
  const transId = transactionToEdit[0].trans_id;

  debug(`#transformColumns(${transId}): ${newRecord ? 'Adding' : 'Editing'} the transaction columns.`);

  const databaseRequests = [];
  const databaseValues = [];
  const assignments = [];

  // this works on both the object provided from changes and the array from new
  // rows - that might be a hack
  rows.forEach(row => {

    // supports specific columns that can be edited on the client
    // accounts are required on new rows, business logic should be moved elsewhere
    if (newRecord && !row.account_number) {
      throw new BadRequest('Invalid accounts for journal rows', 'POSTING_JOURNAL.ERRORS.EDIT_INVALID_ACCOUNT');
    }

    if (row.account_number) {
      databaseRequests.push(ACCOUNT_NUMBER_QUERY);
      databaseValues.push([row.account_number]);
      assignments.push(result => {
        if (!result.length) {
          throw new BadRequest('Invalid accounts for journal rows', 'POSTING_JOURNAL.ERRORS.EDIT_INVALID_ACCOUNT');
        }

        Object.assign(row, { account_id : result[0].id });
        return result;
      });

      delete row.account_number;
    }

    if (row.account_name) {
      delete row.account_name;
    }

    if (row.account_label) {
      delete row.account_label;
    }

    if (row.hrEntity) {
      // reverse barcode lookup entity
      databaseRequests.push(ENTITY_UUID_QUERY);
      databaseValues.push([row.hrEntity]);

      assignments.push(result => {
        if (!result.length) {
          throw new BadRequest('Invalid entity for journal rows', 'POSTING_JOURNAL.ERRORS.EDIT_INVALID_ENTITY');
        }

        Object.assign(row, { entity_uuid : result[0].uuid });
        return result;
      });

      delete row.hrEntity;
    }

    if (row.hrReference) {
      // reverse barcode lookup entity
      databaseRequests.push(UUID_QUERY);
      databaseValues.push([row.hrReference]);

      assignments.push(result => {
        if (!result.length) {
          throw new BadRequest('Invalid reference for journal rows', 'POSTING_JOURNAL.ERRORS.EDIT_INVALID_REFERENCE');
        }

        row.reference_uuid = result[0].uuid;
        return result;
      });
      delete row.hrReference;
    }

    // NOTE: To update the amounts, we need to have the enterprise_id, currency_id, and date.
    // These are attained from the old transaction (transactionToEdit) or the changed transaction.

    const isDebitEquivNonZero = row.debit_equiv !== 0;
    if (!isUndefined(row.debit_equiv)) {
      // if the date has been updated, use the new date - otherwise default to the old transaction date
      const transDate = new Date(row.trans_date ? row.trans_date : transactionDate);

      databaseRequests.push(EXCHANGE_RATE_QUERY);
      databaseValues.push([row.debit_equiv, currencyId, currencyId, transDate, projectId]);

      assignments.push(result => {
        const [{ amount }] = result;

        if (!amount && isDebitEquivNonZero) {
          throw new BadRequest(
            'Missing or corrupt exchange rate for rows',
            'POSTING_JOURNAL.ERRORS.MISSING_EXCHANGE_RATE',
          );
        }

        row.debit = amount;
      });
    }

    const isDebitNonZero = row.debit !== 0;
    if (!isUndefined(row.debit)) {
      // if the date has been updated, use the new date - otherwise default to the old transaction date
      const transDate = new Date(row.trans_date ? row.trans_date : transactionDate);

      databaseRequests.push(EXCHANGE_RATE_REVERSE_QUERY);
      databaseValues.push([row.debit, currencyId, currencyId, transDate, projectId]);

      assignments.push(result => {
        const [{ amount }] = result;

        if (!amount && isDebitNonZero) {
          throw new BadRequest(
            'Missing or corrupt exchange rate for rows',
            'POSTING_JOURNAL.ERRORS.MISSING_EXCHANGE_RATE',
          );
        }

        row.debit_equiv = amount;
      });
    }

    const isCreditEquivNonZero = row.credit_equiv !== 0;
    if (!isUndefined(row.credit_equiv)) {
      // if the date has been updated, use the new date - otherwise default to the old transaction date
      const transDate = new Date(row.trans_date ? row.trans_date : transactionDate);

      databaseRequests.push(EXCHANGE_RATE_QUERY);
      databaseValues.push([row.credit_equiv, currencyId, currencyId, transDate, projectId]);

      assignments.push(result => {
        const [{ amount }] = result;

        if (!amount && isCreditEquivNonZero) {
          throw new BadRequest(
            'Missing or corrupt exchange rate for rows',
            'POSTING_JOURNAL.ERRORS.MISSING_EXCHANGE_RATE',
          );
        }

        row.credit = amount;
      });
    }

    const isCreditNonZero = row.credit !== 0;
    if (!isUndefined(row.credit)) {
      // if the date has been updated, use the new date - otherwise default to the old transaction date
      const transDate = new Date(row.trans_date ? row.trans_date : transactionDate);

      databaseRequests.push(EXCHANGE_RATE_REVERSE_QUERY);
      databaseValues.push([row.credit, currencyId, currencyId, transDate, projectId]);

      assignments.push(result => {
        const [{ amount }] = result;

        if (!amount && isCreditNonZero) {
          throw new BadRequest(
            'Missing or corrupt exchange rate for rows',
            'POSTING_JOURNAL.ERRORS.MISSING_EXCHANGE_RATE',
          );
        }

        row.credit_equiv = amount;
      });
    }

    // ensure date strings are processed correctly
    // @TODO standardise formatting vs. lookup behaviour
    if (row.trans_date) {
      row.trans_date = new Date(row.trans_date);

      // Assign the fiscal year value and the period each time the trans_date change
      row.fiscal_year_id = setFiscalData.fiscal_year_id;
      row.period_id = setFiscalData.id;
    }
  });

  const promises = databaseRequests.map(
    (request, index) => db.exec(request, databaseValues[index])
      .then(results => assignments[index](results)),
  );

  return Promise.all(promises)
    .then(() => rows);
}

/**
 * @param req
 * @param res
 * @function reverse
 * @description
 * This is a generic wrapper for reversing any transaction in the posting
 * journal or general ledger.
 *
 * POST /journal/:uuid/reverse
 */
async function reverse(req, res) {
  const recordUuid = db.bid(req.params.uuid);

  const reverseResult = await reverseTransaction(recordUuid, req.session.user.id, req.body.description);
  const voucher = await VoucherService.lookupVoucher(reverseResult.uuid);
  res.status(201).json({ uuid : voucher.uuid, voucher });
}

/**
 * @param recordUuid
 * @param userId
 * @param reverseDescription
 * @function reverseTransaction
 * @description
 * Reverses a transaction in the database by creating a reversing voucher.
 */
async function reverseTransaction(recordUuid, userId, reverseDescription) {
  const voucherUuid = uuid();
  const params = [
    recordUuid,
    userId,
    reverseDescription,
    db.bid(voucherUuid), // this is the reversal voucher uuid
  ];

  // Check to see if the record is already canceled.
  const CANCELLED_ID = 10;
  const query = `
    SELECT uuid FROM voucher
    WHERE voucher.type_id = ${CANCELLED_ID} AND voucher.reference_uuid = ?
  `;

  // create and execute a transaction if necessary
  const rows = await db.exec(query, [recordUuid]);

  if (rows.length > 0) {
    // transaction already cancelled
    throw new BadRequest(
      'The transaction has been already cancelled',
      'POSTING_JOURNAL.ERRORS.MULTIPLE_CANCELLING',
    );
  }

  // wrap call in transaction to reverse anything that needs to be reversed if
  // an error happens
  await db.transaction()
    .addQuery('CALL ReverseTransaction(?, ?, ?, ?, TRUE);', params)
    .execute();

  return { uuid : voucherUuid };
}

/**
 * @param req
 * @param res
 * @function count
 *
 *
 * GET /journal/count
 * @description
 * Returns the number of transactions in the posting journal.
 */
async function count(req, res) {
  const sql = `
    SELECT COUNT(DISTINCT posting_journal.record_uuid) AS number_transactions
    FROM posting_journal;
  `;

  const rows = await db.exec(sql);
  res.status(200).send(rows);
}

/**
 * @param oldRows
 * @param changedRows
 * @function getTransactionDate
 * @description
 * This function computes the date of the transaction from the submitted data.
 * It will prefer changed rows over the underlying transaction, if the user changed the trans_date.
 */
function getTransactionDate(oldRows, changedRows = {}) {
  // for some reason, changedRows is an object while all others are arrays.
  // we must convert it to an array.
  const changes = Object.values(changedRows);

  const rows = [...oldRows, ...changes];
  return rows
    .filter(row => row.trans_date)
    .map(row => row.trans_date)
    .pop();
}

/**
 * @param req
 * @param res
 * @function getTransactionEditHistory
 * @description
 * A lightweight function to scan the transaction_history and check if
 * a transaction has previously been edited.  If so, it pulls out the user
 * that edited it and return that record to the client.
 */
async function getTransactionEditHistory(req, res) {
  const sql = `
    SELECT u.display_name, timestamp FROM transaction_history
    JOIN user AS u ON u.id = transaction_history.user_id
    WHERE record_uuid = ?;
  `;

  const record = await db.exec(sql, [db.bid(req.params.uuid)]);
  res.status(200).json(record);

}
