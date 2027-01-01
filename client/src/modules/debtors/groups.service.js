angular.module('bhima.services')
  .service('DebtorGroupService', DebtorGroupService);

DebtorGroupService.$inject = [
  '$uibModal', 'SessionService', '$translate', 'PrototypeApiService',
  'FilterService', '$httpParamSerializer', '$uibModal', 'appcache',
];

/**
 * Debtor Group Service
 *
 * This service implements CRUD operations for the /debtor_groups API endpoint
 * @param Modal
 * @param Session
 * @param $translate
 * @param Api
 */
function DebtorGroupService(Modal, Session, $translate, Api, Filters, $httpParamSerializer, $uibModal, AppCache) {
  const baseUrl = '/debtor_groups/';
  const service = new Api(baseUrl);

  const debtorGroupFilters = new Filters();
  const filterCache = new AppCache('debtor-group-filters');

  const modalParameters = {
    size : 'md',
    keyboard : false,
    animation : false,
    backdrop : 'static',
  };

  /** Exposed method read */
  service.create = create;
  service.update = update;
  service.updateInvoicingFees = updateInvoicingFees;
  service.updateSubsidies = updateSubsidies;
  service.invoices = invoices;
  service.history = history;
  service.remove = service.delete;

  service.manageInvoicingFees = manageInvoicingFees;
  service.manageSubsidies = manageSubsidies;
  service.filters = debtorGroupFilters;
  service.openSearchModal = openSearchModal;

  /**
   * @function create
   * @param {object} debtorGroup The debtor group object
   * @description This function is responsible for create new debtor group
   */
  function create(debtorGroup) {

    // augment object with session values
    /** @todo standardise throughout services/ APIs where this information is populated; client vs. server */
    debtorGroup.enterprise_id = Session.enterprise.id;

    return service.$http.post(baseUrl, debtorGroup)
      .then(service.util.unwrapHttpResponse);
  }

  /**
   * @function update
   * @param {string} uuid The debtor group uuid
   * @param {object} debtorGroup The debtor group object
   * @description This function is responsible for updating a debtor group
   */
  function update(uuid, debtorGroup) {
    const url = baseUrl.concat(uuid);

    // ensure we are never sending a UUID to update
    delete debtorGroup.uuid;

    return service.$http.put(url, debtorGroup)
      .then(service.util.unwrapHttpResponse);
  }

  /**
   * @function updateInvoicingFees
   * @description
   * Replaces a debtor groups invoicing fees subscriptions with a provided
   * set of invoicing fee IDs
   * @param {string}  debtorGroupUuid   UUID of debtor group that will be updated
   * @param {Array}   subscriptions     Array of invoicing fee ids that this
   *                                    debtor group will now be subscribed to
   */
  function updateInvoicingFees(debtorGroupUuid, subscriptions) {
    const path = '/groups/debtor_group_invoicing_fee/'.concat(debtorGroupUuid);
    const options = { subscriptions };
    return service.$http.post(path, options)
      .then(service.util.unwrapHttpResponse);
  }

  /**
   *
   * @param debtorGroupUuid
   * @param subscriptions
   */
  function updateSubsidies(debtorGroupUuid, subscriptions) {
    const path = '/groups/debtor_group_subsidy/'.concat(debtorGroupUuid);
    const options = { subscriptions };
    return service.$http.post(path, options)
      .then(service.util.unwrapHttpResponse);
  }

  /**
   *
   * @param debtorGroup
   * @param subscriptions
   */
  function manageInvoicingFees(debtorGroup, subscriptions) {
    return Modal.open({
      templateUrl : '/modules/debtors/subscriptions.modal.html',
      controller : 'InvoicingFeeSubscriptions as SubCtrl',
      animation : false,
      size : 'md',
      resolve : {
        Subscriptions : () => subscriptions,
        DebtorGroup : () => debtorGroup,
      },
    });
  }

  /**
   *
   * @param debtorGroup
   * @param subscriptions
   */
  function manageSubsidies(debtorGroup, subscriptions) {
    return Modal.open({
      templateUrl : '/modules/debtors/subscriptions.modal.html',
      controller : 'SubsidySubscriptions as SubCtrl',
      animation : false,
      size : 'md',
      resolve : {
        Subscriptions : () => subscriptions,
        DebtorGroup : () => debtorGroup,
      },
    });
  }

  /**
   * @function invoices
   * @param {string} uuid The debtor group uuid
   * @param {object} parameters The query string object
   * @description This function is responsible for getting debtor group invoices
   */
  function invoices(uuid, parameters) {
    const url = `${baseUrl}${uuid}/invoices`;
    return service.$http.get(url, { params : parameters })
      .then(service.util.unwrapHttpResponse);
  }

  /**
   *
   * @param debtorUuid
   * @param parameters
   */
  function history(debtorUuid, parameters) {
    const url = `${baseUrl}history/${debtorUuid}`;
    return service.$http.get(url, { params : parameters || {} })
      .then(service.util.unwrapHttpResponse);
  }



  /**
   *
   */
  function assignDefaultFilters() {
    // get the keys of filters already assigned - on initial load this will be empty
    const assignedKeys = Object.keys(debtorGroupFilters.formatHTTP());

    // assign default limit filter
    if (assignedKeys.indexOf('limit') === -1) {
      debtorGroupFilters.assignFilter('limit', 100);
    }
  }

  service.removeFilter = function removeFilter(key) {
    debtorGroupFilters.resetFilterState(key);
  };

  // load filters from cache
  service.cacheFilters = function cacheFilters() {
    filterCache.filters = debtorGroupFilters.formatCache();
  };

  service.loadCachedFilters = function loadCachedFilters() {
    debtorGroupFilters.loadCache(filterCache.filters || {});
  };

  service.download = function download(type) {
    const filterOpts = debtorGroupFilters.formatHTTP();
    const defaultOpts = {
      renderer : type,
      lang : Languages.key,
    };

    // combine options
    const options = angular.merge(defaultOpts, filterOpts);

    // return  serialized options
    return $httpParamSerializer(options);
  };

  debtorGroupFilters.registerDefaultFilters([{
    key : 'limit',
    label : 'FORM.LABELS.LIMIT',
  }]);

  debtorGroupFilters.registerCustomFilters([{
    key : 'name',
    label : 'FORM.LABELS.GROUP',
  }, {
    key : 'account_number',
    label : 'FORM.LABELS.ACCOUNT_NUMBER',
  }, {
    key : 'note',
    label : 'FORM.LABELS.NOTE',
  }, {
    key : 'is_convention',
    label : 'DEBTOR_GROUP.POLICIES.CONVENTIONED',
    valueFilter : 'boolean',
  }, {
    key : 'is_insolvent',
    label : 'DEBTOR_GROUP.POLICIES.INSOLVENT',
    valueFilter : 'boolean',
  }, {
    key : 'is_non_client_debtor_groups',
    label : 'DEBTOR_GROUP.POLICIES.NOT_ASSIMILATED_CLIENT',
    valueFilter : 'boolean',
  }, {
    key : 'locked',
    label : 'FORM.LABELS.LOCKED',
    valueFilter : 'boolean',
  },
  ]);

  if (filterCache.filters) {
    // load cached filter definition if it exists
    debtorGroupFilters.loadCache(filterCache.filters);
  }


  /**
   * @function openSearchModal
   * @param {object} filters - an object of filter parameters to be passed to
   *   the modal.
   * @returns {Promise} modalInstance
   */
  function openSearchModal(filters) {
    const params = angular.extend(modalParameters, {
      templateUrl  : 'modules/debtors/modals/search.modal.html',
      controller   : 'DebtorGroupSearchModalController as ModalCtrl',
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
