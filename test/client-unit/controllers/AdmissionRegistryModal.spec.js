/* global inject */
/* eslint no-unused-expressions:off */
describe('test/client-unit/controllers/AdmissionRegistryModalController', () => {
  let $controller;
  let Visits;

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

  beforeEach(inject((_$controller_, VisitService) => {
    $controller = _$controller_;
    Visits = VisitService;
  }));

  /**
   * opens the search modal, lets the user change the form and applies the result to the registry
   */
  function search(change) {
    const ctrl = $controller('AdmissionRegistryModalController', {
      $uibModalInstance : { close : changes => Visits.grid.filters().replaceFilters(changes) },
      filters : Visits.grid.formatHTTP(),
    });

    change(ctrl);
    ctrl.submit();
    return Visits.grid.formatHTTP();
  }

  it('filters on the patients who are currently admitted or discharged', () => {
    expect(search(() => {})).to.not.have.property('is_open');

    // currently admitted
    expect(search(ctrl => { ctrl.searchQueries.is_open = 1; }).is_open).to.equal(1);

    // the filter is kept by the next search
    expect(search(() => {}).is_open).to.equal(1);

    // discharged
    expect(search(ctrl => { ctrl.searchQueries.is_open = 0; }).is_open).to.equal(0);

    // all patients
    expect(search(ctrl => { ctrl.clear('is_open'); })).to.not.have.property('is_open');
  });
});
