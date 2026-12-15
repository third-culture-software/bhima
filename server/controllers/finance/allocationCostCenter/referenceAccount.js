/**
 * @function auxilliary
 * @description
 * This function returns the accounts that will have to be distributed,
 * This function first looks for all accounts in an reference account 
 * associated with an auxiliary cost center, but excludes those that 
 * are excluded in a refference account.
 */
const db = require('../../../lib/db');
const FilterParser = require('../../../lib/filter');

// account types allowed as "headers" in a reference
const ACCOUNT_TITLE_TYPES = [4, 5, 6]; 
// account types actually returned as children
const ACCOUNT_LEAF_TYPES = [4, 5];

// Each reference item points to a title account; every account whose number
// starts with the title's number is a child.
const FROM_CLAUSE = `
  FROM cost_center
  JOIN reference_cost_center
    ON reference_cost_center.cost_center_id = cost_center.id
  JOIN account_reference_item
    ON account_reference_item.account_reference_id = reference_cost_center.account_reference_id
  JOIN account AS title ON title.id = account_reference_item.account_id
  JOIN account
    ON account.number LIKE CONCAT(title.number, '%')
    AND account.type_id IN (${ACCOUNT_LEAF_TYPES.join(',')})
`;

const VALID_SQL = `
  SELECT DISTINCT
    cost_center.id, cost_center.label, cost_center.is_principal,
    reference_cost_center.is_cost, reference_cost_center.is_variable,
    reference_cost_center.is_turnover, reference_cost_center.account_reference_id,
    account.id AS account_id, account.number,
    account_reference_item.is_exception, account.type_id
  ${FROM_CLAUSE}
`;

const EXCEPTION_SQL = `
  SELECT DISTINCT
    reference_cost_center.account_reference_id, account.id AS account_id
  ${FROM_CLAUSE}
`;

/**
 *
 * @param options
 */
async function auxiliary(options = {}) {
  // do not mutate the caller's object
  const params = {
    ...options,
    is_principal : 0,
    type_id : ACCOUNT_TITLE_TYPES,
    is_exception : 1,
  };

  const validFilters = new FilterParser(params, { tableAlias : 'cost_center' });
  validFilters.equals('is_principal');
  validFilters.equals('cost_center_id', 'id', 'cost_center');
  validFilters.equals('typeCostCenter', 'is_cost', 'reference_cost_center');
  validFilters.custom('type_id', 'title.type_id IN (?)', [params.type_id]);

  const exceptionFilters = new FilterParser(params, { tableAlias : 'cost_center' });
  exceptionFilters.equals('typeCostCenter', 'is_cost', 'reference_cost_center');
  exceptionFilters.equals('is_exception', 'is_exception', 'account_reference_item');

  const [valids, exceptions] = await Promise.all([
    db.exec(validFilters.applyQuery(VALID_SQL), validFilters.parameters()),
    db.exec(exceptionFilters.applyQuery(EXCEPTION_SQL), exceptionFilters.parameters()),
  ]);

  if (!valids.length || !exceptions.length) {
    return valids;
  }

  // Speed up account lookups
  const excluded = new Set(
    exceptions.map(e => `${e.account_reference_id}:${e.account_id}`),
  );

  return valids.filter(
    item => !excluded.has(`${item.account_reference_id}:${item.account_id}`),
  );
}

exports.auxiliary = auxiliary;
