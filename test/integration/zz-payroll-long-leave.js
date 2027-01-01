const dataEmployees = require('./test_payroll_process_scenarios_3/dataEmployees');

/**
 * Configures a payment period while some employees are on leave during the whole period.
 */
describe('test/integration/zz-payroll-long-leave Payroll of employees on leave during the whole period', () => {
  // September 2025 has 22 working days, since Saturday and Sunday are week end days in this configuration
  const WORKING_DAYS = 22;
  const period = { dateFrom : '2025-09-01', dateTo : '2025-09-30' };

  // grade salaries : 425, 300 and 150
  const [maternity, unpaid, present] = dataEmployees.slice(0, 3);
  const employees = [maternity, unpaid, present];

  const leaves = [
    {
      label : 'Maternity leave', employee_uuid : maternity.employee_uuid,
      dateFrom : '2025-08-10', dateTo : '2025-11-15', percentage : 80,
    },
    {
      label : 'Unpaid leave', employee_uuid : unpaid.employee_uuid,
      dateFrom : '2025-07-01', dateTo : '2025-12-31', percentage : 0,
    },
  ];

  let payrollConfigId;

  before(async () => {
    for (const leave of leaves) {
      const res = await agent.post('/holidays').send(leave);
      expect(res).to.have.status(201);
      leave.id = res.body.id;
    }

    let res = await agent.post('/employee_config').send({ label : 'Long leave employees' });
    expect(res).to.have.status(201);
    const employeeConfigId = res.body.id;

    res = await agent.post(`/employee_config/${employeeConfigId}/setting`)
      .send({ configuration : employees.map(employee => employee.employee_uuid) });
    expect(res).to.have.status(201);

    res = await agent.post('/payroll_config').send({
      ...period,
      label : 'LONG LEAVE',
      config_employee_id : employeeConfigId,
      config_rubric_id : 6,
      config_accounting_id : 1,
      config_weekend_id : 1,
      config_ipr_id : 1,
    });
    expect(res).to.have.status(201);
    payrollConfigId = res.body.id;
  });

  it('finds the leave of an employee when it starts before the period and ends after it', async () => {
    let res = await agent.get(`/payroll_config/${payrollConfigId}`);
    const { dateFrom, dateTo } = res.body;

    res = await agent.get(`/multiple_payroll/${payrollConfigId}/configuration`)
      .query({ dateFrom, dateTo, employeeUuid : maternity.employee_uuid });
    expect(res).to.have.status(200);

    const holidays = res.body[2];
    expect(holidays).to.have.length(1);
    expect(holidays[0].label).to.equal('Maternity leave');
    expect(holidays[0].numberOfDays).to.equal(WORKING_DAYS);
  });

  it('pays the leave at its own percentage, and does not block the other employees', async () => {
    let res = await agent.post(`/multiple_payroll/${payrollConfigId}/multiConfiguration`)
      .send({ data : { employees, currencyId : 2 } });
    expect(res).to.have.status(201);

    res = await agent.get('/multiple_payroll')
      .query({ payroll_configuration_id : payrollConfigId, currency_id : 2 });
    expect(res).to.have.status(200);

    const salaries = Object.fromEntries(res.body.map(row => [row.display_name, [row.working_day, row.basic_salary]]));
    expect(salaries).to.deep.equal({
      [maternity.display_name] : [0, 340], // 80% of 425
      [unpaid.display_name] : [0, 0],
      [present.display_name] : [WORKING_DAYS, 150],
    });
  });
});
