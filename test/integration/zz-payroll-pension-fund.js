const dataEmployees = require('./test_payroll_process_scenarios_3/dataEmployees');

/**
 * Posts the commitment of a payment period where each employee has their own pension fund share,
 * and checks that the pension fund allocation reaches the posting journal with the right amounts.
 */
describe('test/integration/zz-payroll-pension-fund Payroll commitments with a pension fund', () => {
  const PENSION_RUBRIC_ID = 47;
  const PENSION_TRANSACTION_TYPE_ID = 18;

  const RUBRIC_IDS = [1, 2, 3, 4, PENSION_RUBRIC_ID];

  const employees = dataEmployees.slice(0, 3);
  const employeeUuids = employees.map(employee => employee.employee_uuid);

  // pension fund share of each employee, 60 in total
  const shares = [10, 20, 30];

  let rubricConfigId;
  let employeeConfigId;

  const setPensionRubrics = async (getRubrics) => {
    for (const [index, employee] of employees.entries()) {
      const res = await agent.post('/multiple_payroll_indice').send({
        currency_id : 2,
        payroll_configuration_id : 1,
        employee_uuid : employee.employee_uuid,
        rubrics : getRubrics(index),
      });

      expect(res).to.have.status(201);
    }
  };

  const setPostingSettings = async (settings) => {
    const res = await agent.put('/enterprises/1').send({ settings });
    expect(res).to.have.status(200);
  };

  // configures and commits a payment period, then returns the pension fund lines of the posting journal
  const commitPayroll = async (label, dateFrom, dateTo) => {
    let res = await agent.post('/payroll_config').send({
      label,
      dateFrom,
      dateTo,
      config_employee_id : employeeConfigId,
      config_rubric_id : rubricConfigId,
      config_accounting_id : 1,
      config_weekend_id : 1,
      config_ipr_id : 1,
    });
    expect(res).to.have.status(201);
    const { id } = res.body;

    res = await agent.post(`/multiple_payroll/${id}/multiConfiguration`).send({ data : { employees, currencyId : 2 } });
    expect(res).to.have.status(201);

    res = await agent.post(`/multiple_payroll/${id}/commitment`).query({ lang : 'en' }).send({ data : employeeUuids });
    expect(res).to.have.status(201);

    res = await agent.get('/journal').query({ transaction_type_id : [PENSION_TRANSACTION_TYPE_ID] });
    expect(res).to.have.status(200);
    return res.body.filter(row => row.trans_date.startsWith(dateTo.substring(0, 7)));
  };

  before(async () => {
    let res = await agent.post('/payroll/rubric_config').send({ label : 'Pension fund rubrics', items : RUBRIC_IDS });
    expect(res).to.have.status(201);
    rubricConfigId = res.body.id;

    res = await agent.post('/employee_config').send({ label : 'Pension fund employees' });
    expect(res).to.have.status(201);
    employeeConfigId = res.body.id;

    res = await agent.post(`/employee_config/${employeeConfigId}/setting`).send({ configuration : employeeUuids });
    expect(res).to.have.status(201);

    await setPensionRubrics(index => [{ id : PENSION_RUBRIC_ID, value : shares[index], is_monetary : 1 }]);
  });

  after(async () => {
    await setPensionRubrics(() => []);
    await setPostingSettings({ posting_payroll_cost_center_mode : 'default', pension_transaction_type_id : 0 });
  });

  it('posts a single pension fund voucher in the "default" mode', async () => {
    await setPostingSettings({
      posting_payroll_cost_center_mode : 'default',
      pension_transaction_type_id : PENSION_TRANSACTION_TYPE_ID,
    });

    const rows = await commitPayroll('PENSION FUND - DEFAULT', '2025-06-01', '2025-06-29');

    const credits = rows.filter(row => row.credit > 0).map(row => row.credit).sort();
    expect(credits).to.deep.equal(shares);

    const debits = rows.filter(row => row.debit > 0).map(row => row.debit);
    expect(debits).to.deep.equal([60]);

    expect(new Set(rows.map(row => row.trans_id)).size).to.equal(1);
  });

  it('only posts the share of each employee in the "individually" mode', async () => {
    await setPostingSettings({
      posting_payroll_cost_center_mode : 'individually',
      pension_transaction_type_id : PENSION_TRANSACTION_TYPE_ID,
    });

    const rows = await commitPayroll('PENSION FUND - INDIVIDUALLY', '2025-07-01', '2025-07-30');

    // one transaction per employee, each one with the share of this employee only
    expect(new Set(rows.map(row => row.trans_id)).size).to.equal(employees.length);

    const credits = rows.filter(row => row.credit > 0).map(row => row.credit).sort();
    expect(credits).to.deep.equal(shares);

    const debits = rows.filter(row => row.debit > 0).map(row => row.debit).sort();
    expect(debits).to.deep.equal(shares);

    rows.forEach(row => expect(row.description).to.include('pension fund allocation'));
  });
});
