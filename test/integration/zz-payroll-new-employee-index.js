/**
 * The base index of an employee is written when they are part of a payment period for the first time.
 * Without it, the payroll by index leaves the employee out.
 */
describe('test/integration/zz-payroll-new-employee-index Base index of new employees', () => {
  const GRADE_UUID = '34032fda-2db0-40da-88a2-573386b52209'; // base index : 350
  const FUNCTION_ID = 1;

  const createEmployee = async (code, hiringDate) => {
    const res = await agent.post('/employees').send({
      code,
      display_name : `Employee ${code}`,
      sex : 'F',
      dob : new Date('1995-04-17'),
      hiring_date : new Date(hiringDate),
      nb_spouse : 0,
      nb_enfant : 0,
      grade_uuid : GRADE_UUID,
      fonction_id : FUNCTION_ID,
      locked : 0,
      service_uuid : 'aff85bdc-d7c6-4047-afe7-1724f8cd369e',
      hospital_no : `HN-${code}`,
      creditor_group_uuid : 'b0fa5ed2-04f9-4cb3-92f7-61d6404696e7',
      debtor_group_uuid : '4de0fe47-177f-4d30-b95f-cff8166400b4',
      current_location_id : '1f162a10-9f67-4788-9eff-c1fea42fcc9b',
      origin_location_id : '1f162a10-9f67-4788-9eff-c1fea42fcc9b',
    });

    expect(res).to.have.status(201);
    return res.body.uuid;
  };

  const setGrowthRate = async (rate) => {
    const res = await agent.put('/enterprises/1').send({ settings : { base_index_growth_rate : rate } });
    expect(res).to.have.status(200);
  };

  const createPeriod = async (label, employeeUuid, dateFrom, dateTo) => {
    let res = await agent.post('/employee_config').send({ label });
    expect(res).to.have.status(201);
    const employeeConfigId = res.body.id;

    res = await agent.post(`/employee_config/${employeeConfigId}/setting`).send({ configuration : [employeeUuid] });
    expect(res).to.have.status(201);

    res = await agent.post('/payroll_config').send({
      label,
      dateFrom,
      dateTo,
      config_employee_id : employeeConfigId,
      config_rubric_id : 2,
      config_accounting_id : 1,
      config_weekend_id : 1,
    });
    expect(res).to.have.status(201);
  };

  const getBaseIndexes = async (employeeUuid) => {
    const res = await agent.get('/staffing_indices').query({ employee_uuid : employeeUuid });
    expect(res).to.have.status(200);
    return res.body.map(row => row.grade_indice);
  };

  after(() => setGrowthRate(5));

  it('writes the index of an employee hired less than a year ago', async () => {
    await setGrowthRate(5);
    const uuid = await createEmployee('INDEX-1', '2025-07-01');
    await createPeriod('NEW EMPLOYEE - SEPTEMBER 2025', uuid, '2025-09-01', '2025-09-30');
    expect(await getBaseIndexes(uuid)).to.deep.equal([350]);

    // and does not write it again for the next period
    await createPeriod('NEW EMPLOYEE - OCTOBER 2025', uuid, '2025-10-01', '2025-10-31');
    expect(await getBaseIndexes(uuid)).to.deep.equal([350]);
  });

  it('writes the index of a new employee when the growth rate is zero', async () => {
    await setGrowthRate(0);
    const uuid = await createEmployee('INDEX-2', '2020-07-01');
    await createPeriod('NO GROWTH - SEPTEMBER 2025', uuid, '2025-09-01', '2025-09-30');
    expect(await getBaseIndexes(uuid)).to.deep.equal([350]);
  });

  it('applies the growth rate for each year since the hiring date', async () => {
    await setGrowthRate(5);
    const uuid = await createEmployee('INDEX-3', '2023-07-01');
    await createPeriod('GROWTH - SEPTEMBER 2025', uuid, '2025-09-01', '2025-09-30');
    expect(await getBaseIndexes(uuid)).to.deep.equal([386]); // 350 * 1.05 * 1.05
  });
});
