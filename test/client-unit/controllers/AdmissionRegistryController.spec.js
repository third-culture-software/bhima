/* global inject */
/* eslint no-unused-expressions:off */
describe('test/client-unit/controllers/AdmissionRegistryController', () => {
  let column;
  let $compile;
  let $rootScope;

  beforeEach(module(
    'bhima.controllers',
    'bhima.services',
    'angularMoment',
    'ui.bootstrap',
    'ui.router',
    'ui.grid',
    'bhima.constants',
    'ngStorage',
    'pascalprecht.translate',
    'tmh.dynamicLocale',
  ));

  beforeEach(inject((_$controller_, _$compile_, _$rootScope_, $httpBackend) => {
    $compile = _$compile_;
    $rootScope = _$rootScope_;
    $httpBackend.when('GET', /^\/patients\/visits/).respond(200, []);

    const ctrl = _$controller_('AdmissionRegistryController', {
      $state : { params : {} },
      ReceiptModal : {},
    });
    column = ctrl.uiGridOptions.columnDefs.find(({ field }) => field === 'duration');
  }));

  /**
   * renders the duration cell of the grid
   */
  function render(duration) {
    const scope = $rootScope.$new();
    scope.row = { entity : { duration } };

    const filter = column.cellFilter ? ` | ${column.cellFilter}` : '';
    const template = column.cellTemplate || `<div>{{ row.entity.duration ${filter} }}</div>`;
    const element = $compile(template)(scope);
    scope.$digest();
    return element.text().trim();
  }

  it('shows the duration of a visit as a number of days', () => {
    expect(render(0)).to.match(/^0 /);
    expect(render(1)).to.match(/^1 /);
    expect(render(20)).to.match(/^20 /);
    expect(render(40)).to.match(/^40 /);
  });
});
