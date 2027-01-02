/* global inject */
/* eslint no-unused-expressions:off */
describe('test/client-unit/controllers/SearchModals', () => {
  let $controller;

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
    'bhima.mocks',
  ));

  beforeEach(inject((_$controller_, SessionService, MockDataService) => {
    $controller = _$controller_;
    SessionService.create(
      MockDataService.user(), MockDataService.enterprise(), MockDataService.stock_settings(), MockDataService.project(),
    );
  }));

  /**
   * opens a search modal when the registry already has some filters
   */
  function open(name, filters, onClose = () => {}) {
    return $controller(name, {
      $uibModalInstance : { close : onClose, dismiss : () => {} },
      // the modals do not use the same name for the filters of the registry
      filters,
      params : filters,
      data : filters,
    });
  }

  // a registry replaces its filters by the ones returned by the search modal: a filter that the
  // modal does not return is removed from the registry without any warning
  const modals = {
    AdmissionRegistryModalController : ['ward_uuid', 'room_uuid', 'bed_id', 'service_uuid'],
    AssetsSearchModalController : ['assigned_to_uuid'],
    InventorySearchModalController : [
      'manufacturer_brand', 'manufacturer_model', 'is_asset', 'hidden', 'updated_at_from', 'updated_at_to',
    ],
    InvoiceRegistrySearchModalController : ['patientReference'],
    SearchCashPaymentModalController : ['patientReference'],
    SearchInventoriesModalController : ['group_uuid', 'tags', 'show_only_risky'],
    SearchMovementsModalController : ['reference'],
    SearchPurchaseOrderModalController : ['responsible', 'info_purchase_number', 'info_prf_number'],
    SearchShipmentModalController : ['project_id'],
    SearchStockRequisitionModalController : ['reference'],
  };

  Object.entries(modals).forEach(([name, keys]) => {
    it(`${name} keeps the filters of a previous search`, () => {
      const filters = Object.fromEntries(keys.map(key => [key, `value of ${key}`]));

      let changes;
      const ctrl = open(name, filters, result => { changes = result; });

      // loaded by HTTP in the requisition modal
      ctrl.requisitionStatus = [];
      ctrl.submit({ $invalid : false });

      const kept = Object.fromEntries(changes.map(change => [change.key, change.value]));
      expect(kept).to.include(filters);
    });
  });

  it('AdmissionRegistryModalController forgets the room and the bed when another ward is selected', () => {
    const ctrl = open('AdmissionRegistryModalController', { ward_uuid : 'A', room_uuid : 'A1', bed_id : 1 });

    ctrl.onSelectWard({ uuid : 'A', name : 'Ward A' });
    expect(ctrl.searchQueries).to.deep.equal({ ward_uuid : 'A', room_uuid : 'A1', bed_id : 1 });

    ctrl.onSelectRoom({ uuid : 'A2', label : 'Room A2' });
    expect(ctrl.searchQueries).to.deep.equal({ ward_uuid : 'A', room_uuid : 'A2' });

    ctrl.onSelectWard({ uuid : 'B', name : 'Ward B' });
    expect(ctrl.searchQueries).to.deep.equal({ ward_uuid : 'B' });
  });
});
