angular.module('bhima.components')
  .component('bhPatientHiddenFilter', {
    bindings : {
      value : '<',
      label : '@',
      name : '@',
      excludeLabel : '@',
      includeLabel : '@',
      includeOnlyLabel : '@',
      helpText : '@?',
      onChangeCallback : '&',
    },
    transclude : true,
    templateUrl : 'modules/templates/bhPatientHiddenFilter.tmpl.html',
    controller : PatientHiddenFilterController,
  });

/**
 * @function PatientHiddenFilterController
 * @description
 * This component simplifies the patient filtering for hidden patient option
 */
function PatientHiddenFilterController() {
  const $ctrl = this;

  $ctrl.$onInit = () => {
    $ctrl.value = Number.parseInt($ctrl.value, 10);
  };

  $ctrl.onChange = (value) => {
    $ctrl.onChangeCallback({ value });
  };
}
