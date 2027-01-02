/**
 * Payroll Configuration Controller
 *
 * This controller exposes an API to the client for reading and writing Payroll configuration
 */

const moment = require('moment');
const debug = require('debug')('bhima:payroll:configuration');
const db = require('../../../lib/db');
const util = require('../../../lib/util');

// GET /payroll_config
/**
 *
 * @param id
 */
function lookupPayrollConfig(id) {
  const sql = `
    SELECT p.id, p.label, p.dateFrom, p.dateTo, p.config_rubric_id,
    p.config_accounting_id, p.config_weekend_id, p.config_ipr_id, p.config_employee_id
    FROM payroll_configuration AS p
    WHERE p.id = ?`;

  return db.one(sql, [id]);
}

// Lists the Payroll configurations
/**
 *
 * @param req
 * @param res
 */
async function list(req, res) {
  const sql = `
    SELECT p.id, p.label, p.dateFrom, p.dateTo, p.config_rubric_id,
    p.config_accounting_id, p.config_weekend_id, p.config_ipr_id, p.config_employee_id
    FROM payroll_configuration AS p
    ORDER BY p.dateTo DESC;`;

  const rows = await db.exec(sql);
  res.status(200).json(rows);

}

/**
 * GET /PAYROLL_CONFIG/:ID
 *
 * Returns the detail of a single Payroll
 * @param req
 * @param res
 */
async function detail(req, res) {
  const record = await lookupPayrollConfig(req.params.id);
  res.status(200).json(record);

}

// POST /payroll_config
/**
 *
 * @param req
 * @param res
 */
async function create(req, res) {
  const sql = `INSERT INTO payroll_configuration SET ?`;
  const data = req.body;

  const { insertId } = await db.exec(sql, [data]);
  data.dateTo = moment(data.dateTo).format('YYYY-MM-DD');
  await updateEmployeesBasicIndice(insertId, data.dateTo);
  res.status(201).json({ id : insertId });

}

// PUT /payroll_config/:id
/**
 *
 * @param req
 * @param res
 */
async function update(req, res) {
  const sql = `UPDATE payroll_configuration SET ? WHERE id = ?;`;

  await db.exec(sql, [req.body, req.params.id]);
  const record = await lookupPayrollConfig(req.params.id);
  // all updates completed successfull, return full object to client
  res.status(200).json(record);

}

// DELETE /payroll_config/:id
/**
 *
 * @param req
 * @param res
 */
async function del(req, res) {
  await db.delete(
    'payroll_configuration', 'id', req.params.id, res,
    `Could not find a Payroll configuration with id ${req.params.id}`,
  );
}

/**
 *
 * @param req
 * @param res
 */
async function paymentStatus(req, res) {
  const sql = `SELECT payment_status.id, payment_status.text FROM payment_status`;

  const rows = await db.exec(sql);
  res.status(200).json(rows);
}

/*
  * This function returns
  * Payroll rubrics configured for a pay period based on a list of employees
  * The status of the employee report that was on vacation during the pay period
  * The status of the holiday payments report
  * The summation of the rubrics configured for all employees
  * The summation of the expenses of the employees
  * The summation of the rubrics in the expenses of the company
*/
/**
 *
 * @param idPeriod
 * @param employees
 * @param employeesPaymentUuid
 */
function payrollReportElements(idPeriod, employees, employeesPaymentUuid) {
  debug('Retrieving payroll report elements for period %d', idPeriod);
  const sql = `
    SELECT rubric_payment.payment_uuid, rubric_payment.value AS result,
    BUID(payment.employee_uuid) AS employee_uuid, rubric_payroll.abbr, UPPER(rubric_payroll.label) AS label,
    rubric_payroll.is_percent, rubric_payroll.value, rubric_payroll.is_discount,
    rubric_payroll.is_social_care, rubric_payroll.is_employee, payment.currency_id
    FROM rubric_payment
    JOIN payment ON payment.uuid = rubric_payment.payment_uuid
    JOIN employee ON employee.uuid = payment.employee_uuid
    JOIN rubric_payroll ON rubric_payroll.id = rubric_payment.rubric_payroll_id
    WHERE payment.payroll_configuration_id = ? AND employee.uuid IN (?)
    AND rubric_payroll.is_monetary_value = 1 AND rubric_payroll.is_linked_pension_fund = 0
    ORDER BY rubric_payroll.label, rubric_payroll.is_social_care ASC, rubric_payroll.is_discount ASC
  `;

  const sqlHolidayPayment = `
    SELECT holiday_payment.holiday_nbdays, holiday_payment.holiday_nbdays, holiday_payment.holiday_percentage,
    holiday_payment.label, holiday_payment.value, BUID(holiday_payment.payment_uuid) AS payment_uuid
    FROM holiday_payment
    WHERE holiday_payment.payment_uuid IN (?)
  `;

  const sqlOffDayPayment = `
    SELECT offday_payment.offday_percentage, BUID(offday_payment.payment_uuid) AS payment_uuid,
    offday_payment.label, offday_payment.value
    FROM offday_payment
    WHERE offday_payment.payment_uuid IN (?)
  `;

  const getRubricPayrollEmployee = `
    SELECT config_rubric_item.id, config_rubric_item.config_rubric_id, config_rubric_item.rubric_payroll_id,
    payroll_configuration.label AS PayrollConfig, rubric_payroll.*
    FROM config_rubric_item
    JOIN rubric_payroll ON rubric_payroll.id = config_rubric_item.rubric_payroll_id
    JOIN payroll_configuration ON payroll_configuration.config_rubric_id = config_rubric_item.config_rubric_id
    WHERE payroll_configuration.id = ?
    AND (rubric_payroll.is_discount = 0 OR (rubric_payroll.is_discount = 1 AND rubric_payroll.is_employee = 1))
    AND rubric_payroll.is_monetary_value = 1 AND rubric_payroll.is_linked_pension_fund = 0
    ORDER BY rubric_payroll.is_employee ASC, rubric_payroll.is_social_care ASC, rubric_payroll.is_discount ASC,
    rubric_payroll.label ASC;
  `;

  const getRubricPayrollEnterprise = `
    SELECT config_rubric_item.id, config_rubric_item.config_rubric_id, config_rubric_item.rubric_payroll_id,
    payroll_configuration.label AS PayrollConfig, rubric_payroll.*
    FROM config_rubric_item
    JOIN rubric_payroll ON rubric_payroll.id = config_rubric_item.rubric_payroll_id
    JOIN payroll_configuration ON payroll_configuration.config_rubric_id = config_rubric_item.config_rubric_id
    WHERE payroll_configuration.id = ?
    AND (rubric_payroll.is_discount = 1 AND rubric_payroll.is_employee = 0)
    AND rubric_payroll.is_monetary_value = 1 AND rubric_payroll.is_linked_pension_fund = 0
    ORDER BY rubric_payroll.is_employee ASC, rubric_payroll.is_social_care ASC, rubric_payroll.is_discount ASC,
    rubric_payroll.label ASC;
  `;

  const sqlRubricPayrollIndice = `
    SELECT BUID(spi.employee_uuid) AS employee_uuid, spi.payroll_configuration_id, spi.rubric_id, spi.rubric_value,
    rub.is_indice, rub.is_monetary_value, rub.label AS rubric_label, rub.indice_type
    FROM stage_payment_indice AS spi
    JOIN rubric_payroll AS rub ON rub.id = spi.rubric_id
    WHERE spi.payroll_configuration_id = ? AND spi.employee_uuid IN (?)
    AND rub.is_indice = 1 AND rub.is_monetary_value = 0 AND rub.is_linked_pension_fund = 0
    ORDER BY rub.label ASC;
  `;

  return Promise.all([
    db.exec(sql, [idPeriod, employees]),
    db.exec(sqlHolidayPayment, [employeesPaymentUuid]),
    db.exec(sqlOffDayPayment, [employeesPaymentUuid]),
    db.exec(getRubricPayrollEmployee, [idPeriod]),
    db.exec(getRubricPayrollEnterprise, [idPeriod]),
    db.exec(sqlRubricPayrollIndice, [idPeriod, employees]),
  ]);
}

/**
 *
 * @param idPeriod
 * @param payrollConfigurationId
 * @param dateTo
 */
async function updateEmployeesBasicIndice(payrollConfigurationId, dateTo) {
  debug('Updating employees basic indice for period %d', payrollConfigurationId);
  // This query is executed when running payroll with index for the very first time or
  // when dealing with employees who are configured for the very first time,
  // this query searches for the date of hire, their relative base index with their rank,
  // their responsibility index linked to their function,
  const sqlFindNewEmployees = `
    SELECT emp.uuid, emp.hiring_date, sgi.value, sfi.value AS function_indice_value, emp.grade_uuid, 
        emp.fonction_id, pa.display_name, 'new' AS type
    FROM employee AS emp
      INNER JOIN patient AS pa ON pa.uuid = emp.patient_uuid
      INNER JOIN grade AS gr ON gr.uuid = emp.grade_uuid
      INNER JOIN staffing_grade_indice AS sgi ON sgi.grade_uuid = emp.grade_uuid
      LEFT JOIN staffing_function_indice AS sfi ON sfi.fonction_id = emp.fonction_id
      INNER JOIN config_employee_item AS it ON it.employee_uuid = emp.uuid
      INNER JOIN config_employee AS conf ON conf.id = it.config_employee_id
      INNER JOIN payroll_configuration AS pay ON pay.config_employee_id = conf.id
      LEFT JOIN staffing_indice AS stf ON stf.employee_uuid = emp.uuid
    WHERE pay.id = ? 
      AND stf.employee_uuid IS NULL
    ORDER BY pa.display_name ASC;
  `;

  // The following query is executed when dealing with employees who have already been configured,
  // this query the date of the very first increment as well as the last value of the base index,
  // the responsibility index linked to the function and date of hire
  const sqlFindOldEmployees = `
    WITH LatestStaffing AS (
      SELECT employee_uuid, grade_indice, date AS lastDateIncrease,
        ROW_NUMBER() OVER (PARTITION BY employee_uuid ORDER BY date DESC) as rn
      FROM staffing_indice
    )
    SELECT 
      emp.uuid, emp.hiring_date, ls.lastDateIncrease, ls.grade_indice AS value, sfi.value AS function_indice_value, 
      emp.grade_uuid, emp.fonction_id, pa.display_name, 'old' as type
    FROM employee AS emp
    INNER JOIN patient AS pa ON pa.uuid = emp.patient_uuid
    INNER JOIN grade AS gr ON gr.uuid = emp.grade_uuid
    INNER JOIN config_employee_item AS it ON it.employee_uuid = emp.uuid
    INNER JOIN config_employee AS conf ON conf.id = it.config_employee_id
    INNER JOIN payroll_configuration AS pay ON pay.config_employee_id = conf.id
    LEFT JOIN staffing_function_indice AS sfi ON sfi.fonction_id = emp.fonction_id
    INNER JOIN LatestStaffing ls ON ls.employee_uuid = emp.uuid AND ls.rn = 1
    WHERE pay.id = ?
    ORDER BY pa.display_name ASC;
  `;

  const sqlGetBaseIndexGrowthRate = `
    SELECT base_index_growth_rate FROM enterprise_setting LIMIT 1;
  `;

  const [newEmployees, oldEmployees, dataEnterprise] = await Promise.all([
    db.exec(sqlFindNewEmployees, payrollConfigurationId),
    db.exec(sqlFindOldEmployees, payrollConfigurationId),
    db.one(sqlGetBaseIndexGrowthRate),
  ]);


  const employees = [...newEmployees, ...oldEmployees];
  const baseIndexGrowthRate = dataEnterprise.base_index_growth_rate;

  const transaction = db.transaction();

  employees.forEach(employee => {
    debug('processing:', employee);

    employee.hiring_date = moment(employee.hiring_date).format('YYYY-MM-DD');
    const yearsOfSeniority = parseInt(moment(dateTo).diff(employee.hiring_date, 'years'), 10);

    // be default, we will increase the base index (assuming we've never increased it before)
    let yearsToIncrease = yearsOfSeniority;

    // For employees who have already been configured, we will compare the number of years of seniority
    // and the difference in years between the date of the last increment of the base index,
    // if this difference is greater than zero, the we will have to increment
    // the base index in relation to this difference
    if (employee.type === 'old') {
      employee.lastDateIncrease = moment(employee.lastDateIncrease).format('YYYY-MM-DD');
      const yearLastIncrementation = parseInt(moment(employee.lastDateIncrease).diff(employee.hiring_date, 'years'),
        10);
      // the employee has already had their base index increased in the past, so
      // we will increase from their previous value to their current value.
      yearsToIncrease = yearsOfSeniority - yearLastIncrementation;
    }

    // ignore increases for this employee.  New employees always need their first index, even without an
    // increase, otherwise they are left out of the payroll.
    const hasIncrease = yearsToIncrease > 0 && baseIndexGrowthRate > 0;
    if (employee.type === 'old' && !hasIncrease) {
      return;
    }

    // Here we increment the base index based on the number of years
    for (let i = 0; i < yearsToIncrease; i++) {
      employee.value += (employee.value * (baseIndexGrowthRate / 100));
    }

    const dataStaffingIndice = {
      uuid : db.uuid(),
      employee_uuid : employee.uuid,
      grade_uuid : employee.grade_uuid,
      fonction_id : employee.fonction_id,
      grade_indice : util.roundDecimal(employee.value, 0),
      function_indice : employee.function_indice_value || 0,
      date : new Date(),
    };

    transaction.addQuery('INSERT INTO staffing_indice SET ?', dataStaffingIndice);
  });

  return transaction.execute();
}

// get list of Payroll configuration
exports.list = list;

// get details of a Payroll configuration
exports.detail = detail;

// create a new Payroll configuration
exports.create = create;

// update Payroll configurationinformations
exports.update = update;

// Delete a Payroll configuration
exports.delete = del;

// get list of Payment Status
exports.paymentStatus = paymentStatus;

exports.lookupPayrollConfig = lookupPayrollConfig;

exports.payrollReportElements = payrollReportElements;

exports.updateEmployeesBasicIndice = updateEmployeesBasicIndice;
