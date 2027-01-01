/**
 * @overview trialbalance
 *
 * @description
 * This module contains the HTTP wrappers for the Trial Balance.  Most of the SQL
 * has been migrated to stored procedures in MySQL with lengthy descriptions of each
 * in comments above the respective methods.
 *
 * @requires db
 * @requires BadRequest
 */

const db = require('../../../lib/db');
const BadRequest = require('../../../lib/errors/BadRequest');
const role = require('../../admin/roles');
const identifiers = require('../../../config/identifiers');

// wrapper to reuse staging code
// txn is a db.transaction()
function stageTrialBalanceTransactions(txn, transactions) {
  transactions.forEach((transaction) => {
    txn.addQuery('CALL StageTrialBalanceTransaction(?);', db.bid(transaction));
  });
}

function validateTransactions(transactions) {
  const hasInvalidTransactions = !(transactions && Array.isArray(transactions) && transactions.length);
  if (hasInvalidTransactions) {
    throw new BadRequest(
      'No transactions were submitted.  Please ensure that some are selected.',
      'POSTING_JOURNAL.ERRORS.MISSING_TRANSACTIONS',
    );
  }
}

exports.runTrialBalance = async function runTrialBalance(req, res) {
  const { transactions } = req.body;

  validateTransactions(transactions);

  const txn = db.transaction();

  // stage all trial balance transactions
  stageTrialBalanceTransactions(txn, transactions);

  // compute any trial balance errors
  txn.addQuery('CALL TrialBalanceErrors()');

  // compute the trial balance summary
  txn.addQuery('CALL TrialBalanceSummary()');

  const results = await txn.execute();
  // because we do not know the number of stageTrialBalance() calls, we must index back by two
  // to get to the CALL TrialBalanceErrors() query and one for the Call TrialBalanceSummary()
  // query.
  const errorsIndex = results.length - 2;
  const summaryIndex = results.length - 1;

  const data = {
    errors : results[errorsIndex][0],
    summary : results[summaryIndex][0],
  };

  res.status(201).json(data);
};

/**
 * @function postToGeneralLedger
 *
 * @description
 * This function can be called only when there is no fatal error
 * It posts data to the general ledger.
 */
exports.postToGeneralLedger = async function postToGeneralLedger(req, res) {
  const { transactions } = req.body;

  // throws an error if the transactions are not valid
  validateTransactions(transactions);

  const txn = db.transaction();

  // stage all trial balance transactions
  stageTrialBalanceTransactions(txn, transactions);

  txn.addQuery('CALL PostToGeneralLedger();');

  await txn.execute();
  res.sendStatus(201);
};

exports.unpostTransactions = async (req, res) => {
  const { recordUuids } = req.body;
  const transaction = db.transaction();

  recordUuids.forEach(recordUuid => {
    transaction.addQuery('CALL zUnpostRecord(?)', db.bid(recordUuid));

    transaction.addQuery('INSERT INTO transaction_history SET ?', {
      uuid : db.uuid(),
      record_uuid : db.bid(recordUuid),
      user_id : req.session.user.id,
      action : 'unpost',
    });
  });

  // remove the unposted values from the totals, otherwise they are counted twice when posted again
  transaction.addQuery('CALL zRecalculatePeriodTotals()');
  transaction.addQuery('CALL zRecalculateCostCenterAggregates()');

  const permission = await role.isAllowed({
    actionId : identifiers.ACTIONS.CAN_UNPOST_TRANSACTIONS,
    userId : req.session.user.id,
  });

  if (!permission) {
    res.status(403).json(false);
    return;
  }

  await transaction.execute();
  res.sendStatus(201);

};
