angular.module('bhima.services')
  .service('CreditorGroupService', CreditorGroupService);

CreditorGroupService.$inject = ['PrototypeApiService', 'FilterService', '$httpParamSerializer', '$uibModal', 'appcache'];

/**
 * Creditor Group Service
 *
 * This service implements CRUD operations for the /creditor-groups API endpoint
 * @param Api
 */
function CreditorGroupService(Api, Filters, $httpParamSerializer, $uibModal, AppCache) {
  const service = Api('/creditors/groups/');

  const creditorGroupFilters = new Filters();
  const filterCache = new AppCache('creditor-group-filters');

  const modalParameters = {
    size : 'md',
    keyboard : false,
    animation : false,
    backdrop : 'static',
  };

  service.filters = creditorGroupFilters;
  service.openSearchModal = openSearchModal;


  /**
   *
   */
  function assignDefaultFilters() {
    // get the keys of filters already assigned - on initial load this will be empty
    const assignedKeys = Object.keys(creditorGroupFilters.formatHTTP());

    // assign default limit filter
    if (assignedKeys.indexOf('limit') === -1) {
      creditorGroupFilters.assignFilter('limit', 100);
    }
  }

  service.removeFilter = function removeFilter(key) {
    creditorGroupFilters.resetFilterState(key);
  };

  // load filters from cache
  service.cacheFilters = function cacheFilters() {
    filterCache.filters = creditorGroupFilters.formatCache();
  };

  service.loadCachedFilters = function loadCachedFilters() {
    creditorGroupFilters.loadCache(filterCache.filters || {});
  };

  service.download = function download(type) {
    const filterOpts = creditorGroupFilters.formatHTTP();
    const defaultOpts = {
      renderer : type,
      lang : Languages.key,
    };

    // combine options
    const options = angular.merge(defaultOpts, filterOpts);

    // return  serialized options
    return $httpParamSerializer(options);
  };

  creditorGroupFilters.registerDefaultFilters([{
    key : 'limit',
    label : 'FORM.LABELS.LIMIT',
  }]);

  creditorGroupFilters.registerCustomFilters([{
    key : 'name',
    label : 'FORM.LABELS.GROUP',
  }, {
    key : 'number',
    label : 'FORM.LABELS.ACCOUNT_NUMBER',
  }, {
    key : 'locked',
    label : 'FORM.LABELS.LOCKED',
    valueFilter : 'boolean',
  },
  ]);

  if (filterCache.filters) {
    // load cached filter definition if it exists
    creditorGroupFilters.loadCache(filterCache.filters);
  }

  /**
   * @function openSearchModal
   * @param {object} filters - an object of filter parameters to be passed to
   *   the modal.
   * @returns {Promise} modalInstance
   */
  function openSearchModal(filters) {
    const params = angular.extend(modalParameters, {
      templateUrl  : 'modules/creditors/groups/modals/search.modal.html',
      controller   : 'CreditorGroupSearchModalController as ModalCtrl',
      resolve : {
        filters : function filtersProvider() { return filters; },
      },
    });

    const instance = $uibModal.open(params);
    return instance.result;
  }

  assignDefaultFilters();
  return service;
}
