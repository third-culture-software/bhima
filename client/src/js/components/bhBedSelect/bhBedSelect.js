angular.module('bhima.components')
  .component('bhBedSelect', {
    templateUrl: 'js/components/bhBedSelect/bhBedSelect.html',
    controller: BedSelectController,
    transclude: true,
    bindings: {
      id: '<?',
      roomUuid: '<',
      onSelectCallback: '&',
      required: '<?',
      label: '@?',
      autoSelect: '<?',
      showOccupiedBeds: '<?',
    },
  });

BedSelectController.$inject = ['BedService', 'NotifyService'];

/**
 * Bed selection component.
 * @param {object} Bed
 * @param {object} Notify
 */
function BedSelectController(Bed, Notify) {
  const $ctrl = this;

  let requestId = 0;
  let initialized = false;

  $ctrl.$onInit = function onInit() {
    $ctrl.label = $ctrl.label || 'BED.TITLE';
    initialized = true;
    loadBeds();
  };

  $ctrl.$onChanges = function onChanges(changes) {
    if (!initialized) { return; }

    const shouldReload = changes.roomUuid
      || changes.id
      || changes.showOccupiedBeds
      || changes.autoSelect;

    if (shouldReload) { loadBeds(); }
  };

  $ctrl.onSelect = function onSelect(bed) {
    $ctrl.bed = bed;
    $ctrl.onSelectCallback({ bed });
  };

  /**
   * Load beds belonging to the selected room.
   */
  function loadBeds() {
    const roomUuid = $ctrl.roomUuid;
    const currentRequest = ++requestId;

    $ctrl.disabled = !roomUuid;
    $ctrl.loading = false;
    $ctrl.noBedAvailable = false;
    $ctrl.beds = [];
    $ctrl.bed = null;

    if (!roomUuid) { return; }

    $ctrl.loading = true;

    const params = { room_uuid: roomUuid };

    if ($ctrl.showOccupiedBeds !== undefined) {
      params.is_occupied = Number($ctrl.showOccupiedBeds);
    }

    Bed.read(null, params)
      .then(beds => {
        if (currentRequest !== requestId) { return; }

        // format the hrlabel
        $ctrl.beds = beds.map(b => {
          b.hrLabel =  [b.ward_name, b.room_label, b.label].filter(Boolean).join('/');
          return b;
        });

        $ctrl.noBedAvailable = beds.length === 0;

        if ($ctrl.id) {
          $ctrl.bed = beds.find(bed => bed.id === $ctrl.id);
        } else if ($ctrl.autoSelect === true && beds.length > 0) {
          const bed = beds[0];
          $ctrl.bed = { ...bed };
        }

        if ($ctrl.bed) {
          $ctrl.onSelectCallback({ bed: $ctrl.bed });
        }
      })
      .catch(error => {
        if (currentRequest === requestId) {
          Notify.handleError(error);
        }
      })
      .finally(() => {
        if (currentRequest === requestId) {
          $ctrl.loading = false;
        }
      });
  }
}
