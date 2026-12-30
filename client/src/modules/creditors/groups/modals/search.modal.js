angular.module('bhima.controllers')
  .controller('CreditorGroupSearchModalController', CreditorGroupSearchModalController);

CreditorGroupSearchModalController.$inject = [
  '$uibModalInstance', 'filters', 'CreditorGroupService', 'Store', 'util',
  'SearchModalUtilService',
];

/**
 * @param ModalInstance
 * @param filters
 * @param CreditorGroup
 * @param Store
 * @param util
 * @param SearchModal
 * @class CreditorGroupSearchModalController
 * @description
 * This controller is responsible for setting up the filters for the Creditor Group
 * search functionality on the CreditorGroup list.  Filters that are already
 * applied to the grid can be passed in via the filters inject.
 */
function CreditorGroupSearchModalController(ModalInstance, filters, CreditorGroup, Store, util, SearchModal) {
  const vm = this;

  const searchQueryOptions = [
    'name', 'number', 'locked',
  ];

  const changes = new Store({ identifier : 'key' });

  // displayValues will be an id:displayValue pair
  const displayValues = {};

  vm.filters = filters;

  // bind methods
  vm.submit = submit;
  vm.cancel = cancel;
  vm.clear = clear;

  vm.today = new Date();
  vm.defaultQueries = {};
  vm.searchQueries = {};

  // assign default limit filter
  if (filters.limit) {
    vm.defaultQueries.limit = filters.limit;
  }

  const lastDisplayValues = CreditorGroup.filters.getDisplayValueMap();

  // assign already defined custom filters to searchQueries object
  vm.searchQueries = util.maskObjectFromKeys(filters, searchQueryOptions);

  // default filter limit - directly write to changes list
  vm.onSelectLimit = function onSelectLimit(val) {
    // input is type value, this will only be defined for a valid number
    if (angular.isDefined(val)) {
      changes.post({ key : 'limit', value : val });
    }
  };


  // returns the parameters to the parent controller
  /**
   *
   */
  function submit() {
    const loggedChanges = SearchModal.getChanges(
      vm.searchQueries,
      changes,
      displayValues,
      lastDisplayValues
    );

    return ModalInstance.close(loggedChanges);
  }

  /**
   *
   * @param value
   */
  function clear(value) {
    delete vm.searchQueries[value];
  }

  // dismiss the modal
  /**
   *
   */
  function cancel() {
    ModalInstance.dismiss();
  }
}
