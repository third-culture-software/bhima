/* global inject */
/* eslint no-unused-expressions:off */
describe('test/client-unit/controllers/AdmissionRegistryColumns', () => {
  let columns;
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
    columns = ctrl.uiGridOptions.columnDefs;
  }));

  /**
   * renders a cell of the grid
   */
  function render(field, entity) {
    const col = columns.find(column => column.field === field);
    const element = $compile(col.cellTemplate)(Object.assign($rootScope.$new(), { col, row : { entity } }));
    $rootScope.$digest();
    return element.text().trim();
  }

  it('has optional columns for the diagnosis, the referral and the pregnancy', () => {
    ['start_diagnosis_label', 'is_refered', 'is_pregnant'].forEach(field => {
      const column = columns.find(col => col.field === field);
      expect(column, field).to.exist;
      expect(column.visible, field).to.equal(false);
    });

    const visit = { is_refered : 1, is_pregnant : 0 };
    expect(render('is_refered', visit)).to.equal('FORM.LABELS.YES');
    expect(render('is_pregnant', visit)).to.equal('FORM.LABELS.NO');
  });
});
