angular.module('bhima.controllers')
  .controller('DebtorGroupController', DebtorGroupController);

DebtorGroupController.$inject = [
  '$state', 'DebtorGroupService', 'ColorService',
  'GridColumnService', 'GridStateService', 'uiGridConstants',
];

/**
 * This controller is responsible for loading debtor groups and providing basic
 * sorting/ filtering utilities.
 * @param $state
 * @param DebtorGroups
 * @param Color
 * @todo  Pass debtor groups into create/update states to reduce the number of
 *        HTTP requests made - these pages should also link back to this controller
 *        without calling refresh : true and just passing back the object that changed
 * @module finance/debtors/groups
 */
function DebtorGroupController($state, DebtorGroups, Color, Columns, GridState, uiGridConstants) {
  const vm = this;
  const cacheKey = 'DebtorGroupGrid';
  // pagination configuration
  /** @todo this should all be moved to a component */
  vm.pageSize = 10;
  vm.currentPage = 1;
  vm.debtorGroups = [];

  vm.toggleFilter = toggleFilter;
  vm.setOrder = setOrder;
  vm.loading = true;

  vm.state = $state;
  vm.colors = Color.list;

  vm.research = research;
  vm.clearGridState = clearGridState;
  vm.onRemoveFilter = onRemoveFilter;
  vm.toggleInlineFilter = toggleInlineFilter;

  vm.gridOptions = {};
  vm.gridApi = {};

  vm.sortOptions = [
    { attribute : 'name', key : 'TABLE.COLUMNS.SORTING.NAME_ASC', reverse : false },
    { attribute : 'name', key : 'TABLE.COLUMNS.SORTING.NAME_DESC', reverse : true },
    { attribute : 'created_at', key : 'TABLE.COLUMNS.SORTING.CREATED_DESC', reverse : true },
    { attribute : 'created_at', key : 'TABLE.COLUMNS.SORTING.CREATED_ASC', reverse : false },
    { attribute : 'total_debtors', key : 'TABLE.COLUMNS.SORTING.TOTAL_ASC', reverse : true },
  ];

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

  // expose states
  vm.isUpdateState = isUpdateState;
  vm.isEditState = isEditState;
  vm.isCreateState = isCreateState;

  // is update state function
  /**
   *
   */
  function isUpdateState() {
    return ($state.current.name === 'debtorGroups.update' || $state.current.name === 'debtorGroups.create');
  }

  // is edit state function
  /**
   *
   */
  function isEditState() {
    return ($state.current.name === 'debtorGroups.update');
  }

  // is create state function
  /**
   *
   */
  function isCreateState() {
    return ($state.current.name === 'debtorGroups.create');
  }

  // grid default options
  const columnDefs = [{
    field : 'name',
    displayName : 'FORM.LABELS.GROUP',
    aggregationType      : uiGridConstants.aggregationTypes.count,
    aggregationHideLabel : true,
    headerCellFilter : 'translate',
    cellTemplate : '/modules/templates/grid/debtor_group.cell.html',
    width : 300,
  }, {
    field : 'type',
    displayName : 'FORM.LABELS.TYPE',
    headerCellFilter : 'translate',
    cellTemplate : '/modules/templates/grid/type.cell.html',
  }, {
    field : 'status',
    displayName : 'FORM.LABELS.STATUS',
    headerCellFilter : 'translate',
    cellTemplate : '/modules/templates/grid/status.cell.html',
  }, {
    field : 'account_number',
    displayName : 'FORM.LABELS.ACCOUNT_NUMBER',
    headerCellFilter : 'translate',
  }, {
    field : 'total_debtors',
    displayName : 'DEBTOR_GROUP.DEBTOR.SUBSCRIBED',
    headerCellFilter : 'translate',
    cellTemplate : '/modules/templates/grid/subscribed.cell.html',
  }, {
    field : 'note',
    displayName : 'FORM.LABELS.NOTE',
    headerCellFilter : 'translate',
  }, {
    field : 'created',
    displayName : 'FORM.LABELS.CREATED',
    headerCellFilter : 'translate',
    cellTemplate : '/modules/templates/grid/debtor_created.cell.html',
  }, {
    field : 'action',
    displayName : '',
    cellTemplate : '/modules/debtors/templates/action.cell.html',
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
      DebtorGroups.filters.replaceFiltersFromState($state.params.filters);
    }

    load(DebtorGroups.filters.formatHTTP(true));
    vm.latestViewFilters = DebtorGroups.filters.formatView();

    // load the cached inline filter state
    vm.gridOptions.enableFiltering = vm.filterEnabled;
  }

  /**
   *
   * @param rows
   */
  function handleDebtorGroupsResult(rows) {
    vm.gridOptions.data = rows;
  }


  /**
   *
   * @param params
   */
  function load(params) {
    vm.loading = true;
    vm.hasError = false;

    params = angular.extend({}, params, {
      detailed : 1,
    });

    return DebtorGroups.read(null, params)
      .then(handleDebtorGroupsResult)
      .catch(handleException)
      .finally(toggleLoading);
  }

  // research and filter data in Debtor Groups List
  /**
   *
   */
  function research() {
    const filtersSnapshot = DebtorGroups.filters.formatHTTP();
    return DebtorGroups.openSearchModal(filtersSnapshot)
      .then(handleSearchResult);
  }


  /**
   *
   * @param changes
   */
  function handleSearchResult(changes) {
    if (!changes) { return 0; }
    DebtorGroups.filters.replaceFilters(changes);
    DebtorGroups.cacheFilters();
    vm.latestViewFilters = DebtorGroups.filters.formatView();
    return load(DebtorGroups.filters.formatHTTP());
  }

  // remove a filter with from the filter object, save the filters and reload
  /**
   *
   * @param key
   */
  function onRemoveFilter(key) {
    DebtorGroups.removeFilter(key);
    DebtorGroups.cacheFilters();
    vm.latestViewFilters = DebtorGroups.filters.formatView();
    return load(DebtorGroups.filters.formatHTTP(true));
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

  function toggleInlineFilter() {
    vm.gridOptions.enableFiltering = !vm.gridOptions.enableFiltering;
    vm.gridApi.core.notifyDataChange(uiGridConstants.dataChange.COLUMN);
  }

  /** initial setting start */
  startup();

}
