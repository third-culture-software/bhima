angular.module('bhima.controllers')
  .controller('PatientDocumentsModalController', PatientDocumentsModalController);

PatientDocumentsModalController.$inject = [
  '$uibModalInstance',
  'Upload',
  'patientUuid',
  'PatientService',
  'NotifyService',
];

/**
 * @function PatientDocumentsModalController
 * @param Instance
 * @param Upload
 * @param patientUuid
 * @param PatientService
 * @param Notify
 */
function PatientDocumentsModalController(Instance, Upload, patientUuid, PatientService, Notify) {
  const vm = this;

  const PLACEHOLDER = 'assets/placeholder.gif';

  vm.thumbnail = PLACEHOLDER;
  vm.isImage = false;
  vm.uploadState = null;

  // Expose methods to the view
  vm.setThumbnail = setThumbnail;
  vm.dismiss = dismiss;
  vm.submit = submit;
  vm.close = close;

  // Load patient information
  PatientService.read(patientUuid)
    .then((patient) => {
      vm.patient = patient;
    })
    .catch(Notify.handleError);

  /**
   * Submit the selected document.
   */
  function submit() {
    if (!vm.file || vm.uploadState === 'uploading') {
      vm.documentError = !vm.file;
      return;
    }

    uploadFile(vm.file);
  }

  /**
   * Close the modal without saving.
   */
  function close() {
    Instance.dismiss('cancel');
  }

  /**
   * Remove the selected document and reset the preview.
   */
  function dismiss() {
    vm.file = null;
    vm.uploadState = null;
    setThumbnail(null);
  }

  /**
   * Set the thumbnail for the selected file.
   * @param {File} file
   */
  function setThumbnail(file) {
    vm.thumbnail = file || PLACEHOLDER;
    vm.isImage = Boolean(file && file.type && file.type.startsWith('image/'));
    vm.documentError = !file;
  }

  /**
   * Upload the selected document to the server.
   * @param {File} file
   */
  function uploadFile(file) {
    vm.uploadState = 'uploading';

    const title = vm.title || file.name;

    // Rename the file before uploading.
    Upload.rename(file, title);

    Upload.upload({
      url: `/patients/${patientUuid}/documents`,
      data: { documents: file }
    }).then(handleSuccess, handleError, handleProgress);

    /**
     * Handle successful upload.
     */
    function handleSuccess() {
      vm.uploadState = 'uploaded';
      Notify.success('PATIENT_DOCUMENT.UPLOAD_SUCCESS');
      Instance.close();
    }

    /**
     * Handle failed upload.
     * @param {Error} error
     */
    function handleError(error) {
      vm.uploadState = 'error';
      Notify.handleError(error);
    }

    /**
     * Update upload progress.
     * @param {object} evt
     */
    function handleProgress(evt) {
      if (evt.total > 0) {
        file.progress = Math.min(100, Math.round((evt.loaded / evt.total) * 100));
      }
    }
  }
}

