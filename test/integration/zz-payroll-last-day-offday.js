/**
 * 30 June is a public holiday in the DRC, and also the last day of a payment period.
 */
describe('test/integration/zz-payroll-last-day-offday Payroll with a public holiday on the last day', () => {
  const EMPLOYEE_UUID = '251db58c-f385-4699-b66a-074d1a73ce8a';

  const offday = { label : 'Independence day 2025', date : '2025-06-30', percent_pay : 50 };

  // the same requests as in the configuration modal of an employee
  const getConfiguration = async (label, dateFrom, dateTo) => {
    let res = await agent.post('/payroll_config').send({
      label,
      dateFrom,
      dateTo,
      config_employee_id : 14,
      config_rubric_id : 6,
      config_accounting_id : 1,
      config_weekend_id : 1,
      config_ipr_id : 1,
    });
    expect(res).to.have.status(201);

    res = await agent.get(`/payroll_config/${res.body.id}`);
    expect(res).to.have.status(200);
    const period = res.body;

    res = await agent.get(`/multiple_payroll/${period.id}/configuration`)
      .query({ dateFrom : period.dateFrom, dateTo : period.dateTo, employeeUuid : EMPLOYEE_UUID });
    expect(res).to.have.status(200);

    return { offdays : res.body[5].map(row => row.label), workingDays : res.body[7][0].working_day };
  };

  before(async () => {
    const res = await agent.post('/offdays').send(offday);
    expect(res).to.have.status(201);
    offday.id = res.body.id;
  });

  after(async () => {
    const res = await agent.delete(`/offdays/${offday.id}`);
    expect(res).to.have.status(204);
  });

  it('counts the public holiday in the period that ends on this day', async () => {
    const { offdays, workingDays } = await getConfiguration('LAST DAY - JUNE 2025', '2025-06-01', '2025-06-30');
    expect(offdays).to.deep.equal([offday.label]);
    expect(workingDays).to.equal(21);
  });

  it('does not count the public holiday in the next period', async () => {
    const { offdays, workingDays } = await getConfiguration('LAST DAY - JULY 2025', '2025-07-01', '2025-07-31');
    expect(offdays).to.deep.equal([]);
    expect(workingDays).to.equal(23);
  });
});
