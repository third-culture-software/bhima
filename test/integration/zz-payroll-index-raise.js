const moment = require('moment');

/**
 * The base index of an employee grows once a year, in the first payment period that ends after the
 * anniversary of their hiring date. This must not depend on the day when the period is created.
 */
describe('test/integration/zz-payroll-index-raise Yearly raise of the base index', () => {
  const GRADE_UUID = '34032fda-2db0-40da-88a2-573386b52209'; // base index : 350
  const today = moment().startOf('day');
  const day = (offset) => today.clone().add(offset, 'days');

  // creates an employee and a list of employees to pay with this employee only
  const createEmployee = async (code, hiringDate) => {
    let res = await agent.post('/employees').send({
      code,
      display_name : `Employee ${code}`,
      sex : 'F',
      dob : new Date('1985-04-17'),
      hiring_date : hiringDate.toDate(),
      nb_spouse : 0,
      nb_enfant : 0,
      grade_uuid : GRADE_UUID,
      fonction_id : 1,
      locked : 0,
      service_uuid : 'aff85bdc-d7c6-4047-afe7-1724f8cd369e',
      hospital_no : `HN-${code}`,
      creditor_group_uuid : 'b0fa5ed2-04f9-4cb3-92f7-61d6404696e7',
      debtor_group_uuid : '4de0fe47-177f-4d30-b95f-cff8166400b4',
      current_location_id : '1f162a10-9f67-4788-9eff-c1fea42fcc9b',
      origin_location_id : '1f162a10-9f67-4788-9eff-c1fea42fcc9b',
    });
    expect(res).to.have.status(201);
    const { uuid } = res.body;

    res = await agent.post('/employee_config').send({ label : code });
    expect(res).to.have.status(201);
    const { id } = res.body;

    res = await agent.post(`/employee_config/${id}/setting`).send({ configuration : [uuid] });
    expect(res).to.have.status(201);

    return { uuid, code, employeeConfigId : id };
  };

  const createPeriod = async (employee, dateFrom, dateTo) => {
    const res = await agent.post('/payroll_config').send({
      label : `${employee.code} ${dateTo.format('YYYY-MM-DD')}`,
      dateFrom : dateFrom.format('YYYY-MM-DD'),
      dateTo : dateTo.format('YYYY-MM-DD'),
      config_employee_id : employee.employeeConfigId,
      config_rubric_id : 2,
      config_accounting_id : 1,
      config_weekend_id : 1,
    });
    expect(res).to.have.status(201);
  };

  const getBaseIndexes = async (employee) => {
    const res = await agent.get('/staffing_indices').query({ employee_uuid : employee.uuid });
    expect(res).to.have.status(200);
    return res.body.map(row => row.grade_indice).sort();
  };

  before(async () => {
    const res = await agent.put('/enterprises/1').send({ settings : { base_index_growth_rate : 5 } });
    expect(res).to.have.status(200);
  });

  it('does not raise the index twice if the period was created before the anniversary', async () => {
    // the third anniversary is in 10 days, inside the current period
    const employee = await createEmployee('RAISE-1', day(10).subtract(3, 'years'));

    await createPeriod(employee, day(0), day(20));
    expect(await getBaseIndexes(employee)).to.deep.equal([405]); // 350 * 1.05 ^ 3

    await createPeriod(employee, day(21), day(40));
    expect(await getBaseIndexes(employee)).to.deep.equal([405]);
  });

  it('raises the index even if the last period was created after the anniversary', async () => {
    // the third anniversary was 10 days ago, after the end of the last period
    const employee = await createEmployee('RAISE-2', day(-10).subtract(3, 'years'));

    await createPeriod(employee, day(-40), day(-20));
    expect(await getBaseIndexes(employee)).to.deep.equal([386]); // 350 * 1.05 ^ 2

    await createPeriod(employee, day(-19), day(5));
    expect(await getBaseIndexes(employee)).to.deep.equal([386, 405]);
  });
});
