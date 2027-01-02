/* global inject */
/* eslint no-unused-expressions:off */
describe('test/client-unit/controllers/VisitsAdmissionController', () => {
  const PATIENT_UUID = '274c51ae-efcc-4238-98c6-f402bfb39866';
  const VISIT_UUID = '5d3f87d5-c107-a4b9-4af6-984c3be232f9';

  let $controller;
  let $httpBackend;

  beforeEach(module(
    'bhima.controllers',
    'bhima.services',
    'angularMoment',
    'ui.bootstrap',
    'ui.router',
    'bhima.constants',
    'ngStorage',
    'pascalprecht.translate',
    'tmh.dynamicLocale',
  ));

  beforeEach(inject((_$controller_, _$httpBackend_) => {
    $controller = _$controller_;
    $httpBackend = _$httpBackend_;
    $httpBackend.when('GET', `/patients/${PATIENT_UUID}`).respond(200, { uuid : PATIENT_UUID, sex : 'F' });
  }));

  /**
   * submits the form and returns the data sent to the server
   */
  function submit(route, isAdmission, currentVisit, details = {}) {
    const ctrl = $controller('VisitsAdmissionController', {
      $uibModalInstance : { close : () => {} },
      patient : PATIENT_UUID,
      isAdmission,
      currentVisit,
    });

    Object.assign(ctrl.visit, details);

    let sent;
    $httpBackend.expect('POST', `/patients/${PATIENT_UUID}/visits/${route}`, data => {
      sent = JSON.parse(data);
      return true;
    }).respond(201, { uuid : VISIT_UUID });

    ctrl.admit({ $invalid : false });
    $httpBackend.flush();
    return sent;
  }

  it('sends the default admission information on admission', () => {
    const sent = submit('admission', true);
    expect(sent).to.deep.equal({
      hospitalized : 0,
      inside_health_zone : 1,
      is_new_case : 1,
      is_refered : 0,
      is_pregnant : 0,
    });
  });

  it('only sends the discharge information on discharge', () => {
    const visit = { uuid : VISIT_UUID, is_pregnant : 1, is_refered : 1, is_new_case : 0 };
    const sent = submit('discharge', false, visit, { discharge_type_id : 1, notes : 'Healthy' });

    // the information recorded on admission must not be overwritten
    expect(sent).to.deep.equal({ uuid : VISIT_UUID, discharge_type_id : 1, end_notes : 'Healthy' });
  });
});
