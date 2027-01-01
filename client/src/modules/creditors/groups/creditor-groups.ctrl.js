angular.module('bhima.controllers')
  .controller('CreditorGroupController', CreditorGroupController);

CreditorGroupController.$inject = [
  '$state', 'CreditorGroupService', 'NotifyService', 'ModalService',
  'GridColumnService', 'GridStateService', 'uiGridConstants',
];

/**
 * This controller is responsible for loading creditor groups and providing basic
 * crud operations for creditor groups
 * @param $state
 * @param CreditorGroup
 * @param Notify
 * @param Modal
 * @module admin/creditor-groups
 */
function CreditorGroupController($state, CreditorGroup, Notify, Modal, Columns, GridState, uiGridConstants) {
  const vm = this;
  const { uuid } = $state.params;

  // global variables
  vm.bundle = {};
  vm.reload = { reload : true };
  vm.state = $state;
  vm.setOrder = setOrder;

  const cacheKey = 'CreditorGroupGrid';

  vm.loading = true;
  vm.research = research;
  vm.clearGridState = clearGridState;
  vm.onRemoveFilter = onRemoveFilter;
  vm.toggleInlineFilter = toggleInlineFilter;

  vm.gridOptions = {};
  vm.gridApi = {};

  // page state
  vm.isDefaultState = ($state.current.name === 'creditorGroups');
  vm.isUpdateState = ($state.current.name === 'creditorGroups.update' && uuid);
  vm.isCreateState = ($state.current.name === 'creditorGroups.create');

  vm.toggleFilter = toggleFilter;
  vm.sortOptions = [
    { attribute : 'name', key : 'TABLE.COLUMNS.SORTING.NAME_ASC', reverse : false },
    { attribute : 'name', key : 'TABLE.COLUMNS.SORTING.NAME_DESC', reverse : true },
    { attribute : 'created_at', key : 'TABLE.COLUMNS.SORTING.CREATED_DESC', reverse : true },
    { attribute : 'created_at', key : 'TABLE.COLUMNS.SORTING.CREATED_ASC', reverse : false },
    { attribute : 'total_creditors', key : 'TABLE.COLUMNS.SORTING.TOTAL_ASC', reverse : true },
  ];

  // expose to public
  vm.submit = submit;
  vm.deleteGroup = deleteGroup;
  vm.onSelectAccount = onSelectAccount;

  // load the list state
  loadListState();

  // load the detail of the creditor group
  loadDetails();

  /**
   *
   * @param account
   */
  function onSelectAccount(account) {
    vm.bundle.account_id = account.id;
  }


  /**
   * @function loadListState
   * set the app to creditorGroup.list
   */
  function loadListState() {
    if (!vm.isDefaultState) { return; }

    $state.go('creditorGroups.list', null, vm.reload);
  }

  /**
   * @function loadDetails
   * load details of a creditor group
   */
  function loadDetails() {
    if (!vm.isUpdateState) { return; }

    CreditorGroup.read($state.params.uuid)
      .then((detail) => {
        vm.bundle = detail;
        $state.params.label = detail.name;
      })
      .catch(Notify.handleError);
  }

  /**
   * @param groupUuid
   * @function deleteGroup
   * @description delete a creditor group
   */
  function deleteGroup(groupUuid) {
    Modal.confirm()
      .then((ans) => {
        if (!ans) { return false; }
        return CreditorGroup.delete(groupUuid);
      })
      .then((ans) => {
        if (!ans) { return; }

        Notify.success('FORM.INFO.DELETE_SUCCESS');
        $state.go('creditorGroups.list', null, vm.reload);
      })
      .catch(Notify.handleError);
  }

  /**
   * @param form
   * @function submit
   * submit data to the server
   */
  function submit(form) {
    if (form.$invalid) { return 0; }

    const promise = vm.isUpdateState
      ? CreditorGroup.update(uuid, vm.bundle)
      : CreditorGroup.create(vm.bundle);

    return promise
      .then(() => {
        Notify.success(vm.isUpdateState ? 'FORM.INFO.UPDATE_SUCCESS' : 'FORM.INFO.CREATE_SUCCESS');

        // navigate back to list view
        $state.go('creditorGroups.list', null, vm.reload);
      })
      .catch(Notify.handleError);
  }

  // Naive filter toggle - performance analysis should be done on this
  /**
   *
   */
  function toggleFilter() {
    if (vm.filterActive) {
      // clear the filter
      vm.filterActive = false;
      vm.filter = '';
    } else {
      vm.filterActive = true;
    }
  }

  /**
   *
   * @param attribute
   */
  function setOrder(attribute) {
    vm.sort = attribute;
  }


  // grid default options
  const columnDefs = [{
    field : 'name',
    displayName : 'FORM.LABELS.GROUP',
    aggregationType      : uiGridConstants.aggregationTypes.count,
    aggregationHideLabel : true,
    headerCellFilter : 'translate',
    cellTemplate : '/modules/templates/grid/creditor_group.cell.html',
    width : 300,
  }, {
    field : 'number',
    displayName : 'FORM.LABELS.ACCOUNT_NUMBER',
    headerCellFilter : 'translate',
  }, {
    field : 'total_creditors',
    displayName : 'DEBTOR_GROUP.DEBTOR.SUBSCRIBED',
    headerCellFilter : 'translate',
    cellTemplate : '/modules/templates/grid/totalCreditors.cell.html',
  }, {
    field : 'action',
    displayName : '',
    cellTemplate : '/modules/creditors/groups/templates/action.cell.html',
    enableFiltering : false,
    enableSorting : false,
    enableColumnMenu : false,
  },
  ];

  vm.gridOptions = {
    appScopeProvider : vm,
    enableFiltering : vm.filterEnabled,
    enableColumnMenus : false,
    showColumnFooter : true,
    fastWatch : true,
    flatEntityAccess : true,
    columnDefs,
    onRegisterApi,
  };

  // configurations
  const gridColumns = new Columns(vm.gridOptions, cacheKey);
  const state = new GridState(vm.gridOptions, cacheKey);

  // expose methods and object
  vm.saveGridState = state.saveGridState;
  vm.openColumnConfigModal = openColumnConfigModal;

  // API register function
  /**
   *
   * @param gridApi
   */
  function onRegisterApi(gridApi) {
    vm.gridApi = gridApi;
  }

  /**
   *
   */
  function startup() {
    // if parameters are passed through the $state object, use them.
    if ($state.params.filters && $state.params.filters.length) {
      CreditorGroup.filters.replaceFiltersFromState($state.params.filters);
    }

    load(CreditorGroup.filters.formatHTTP(true));
    vm.latestViewFilters = CreditorGroup.filters.formatView();

    // load the cached inline filter state
    vm.gridOptions.enableFiltering = vm.filterEnabled;
  }


  /**
   *
   * @param rows
   */
  function handleCreditorGroupResult(rows) {
    vm.gridOptions.data = rows;
  }


  /**
   *
   * @param params
   */
  function load(params) {
    vm.loading = true;
    vm.hasError = false;

    const queryParams = angular.extend({}, params, {
      detailed : 1,
    });

    return CreditorGroup.read(null, queryParams)
      .then((rows) => {
        vm.gridOptions.data = rows;
      })
      .catch((error) => {
        vm.exception = error;
        Notify.handleError(error);
      })
      .finally(() => {
        vm.loading = false;
      });
  }

  // research and filter data in Creditor Groups List
  /**
   *
   */
  function research() {
    const filtersSnapshot = CreditorGroup.filters.formatHTTP();

    return CreditorGroup.openSearchModal(filtersSnapshot)
      .then(handleSearchResult);
  }

  /**
   *
   * @param changes
   */
  function handleSearchResult(changes) {
    if (!changes) { return 0; }

    CreditorGroup.filters.replaceFilters(changes);
    CreditorGroup.cacheFilters();
    vm.latestViewFilters = CreditorGroup.filters.formatView();
    return load(CreditorGroup.filters.formatHTTP());
  }

  // remove a filter with from the filter object, save the filters and reload
  /**
   *
   * @param key
   */
  function onRemoveFilter(key) {
    CreditorGroup.removeFilter(key);
    CreditorGroup.cacheFilters();
    vm.latestViewFilters = CreditorGroup.filters.formatView();
    return load(CreditorGroup.filters.formatHTTP(true));
  }

  // clear grid state
  /**
   *
   */
  function clearGridState() {
    state.clearGridState();
    $state.reload();
  }

  // column config
  /**
   *
   */
  function openColumnConfigModal() {
    gridColumns.openConfigurationModal();
  }

  /**
   *
   * @param error
   */
  function handleException(error) {

    // expose error to view
    vm.exception = error;
  }

  /**
   *
   */
  function toggleLoading() {
    vm.loading = !vm.loading;
  }

  /**
   *
   */
  function toggleInlineFilter() {
    console.log('toggleInlineFilter');


    vm.gridOptions.enableFiltering = !vm.gridOptions.enableFiltering;
    vm.gridApi.core.notifyDataChange(uiGridConstants.dataChange.COLUMN);
  }

  /** initial setting start */
  startup();

}
