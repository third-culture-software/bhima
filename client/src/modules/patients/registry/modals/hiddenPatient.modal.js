angular.module('bhima.controllers')
  .controller('ModalHiddenPatientController', ModalHiddenPatientController);

ModalHiddenPatientController.$inject = [
  '$uibModalInstance', 'data',
  'NotifyService', 'bhConstants',
  'PatientService', 'SessionService', '$state',
];

/**
 *
 * @param Instance
 * @param data
 * @param Notify
 * @param bhConstants
 * @param Patients
 * @param Session
 * @param $state
 */
function ModalHiddenPatientController(
  Instance, data, Notify, bhConstants, Patients, Session, $state
) {
  const vm = this;
  vm.Constants = bhConstants;
  vm.submit = submit;

  vm.cancel = () => Instance.close(false);


  vm.patient = data.patient;

    Patients.getFinancialActivity(vm.patient.uuid)
      .then((financialData) => {
        vm.data = financialData;
        const dataMovement = [];
        vm.dataMovementTotalValue = 0;

        // limit this to the most recent stock movements items
        const limitRecent = 5;

        // indicate that the patient does not have a financial history
        vm.noFinancialHistory = financialData.transactions.length === 0;

        vm.status = calculateFinancialStatus(financialData.aggregates);
        vm.groups = groupFinancialRecords(financialData.transactions);

        vm.hasWarnings = (
          vm.status.hasExcessiveDebt
          || vm.status.hasCreditorBalance
          || vm.status.hasOldDebt
        );

        // used in i18n texts
        vm.i18nValues = {
          date : new Date(financialData.aggregates.until),
          balance : Math.abs(financialData.aggregates.balance),
          currency_id : Session.enterprise.currency_id,
        };

      }).finally(() => {
        vm.loading = false;
      });

  /**
   * @param transactions
   * @param totals
   * @function calculateFinancialStatus
   * @description
   */
  function calculateFinancialStatus(totals) {
    const hasCreditorBalance = (totals.balance < 0);

    return {
      hasCreditorBalance,
    };
  }

  // returns IV, CP, VO by parsing on the document id
  const ident = (record) => record.document.slice(0, 2);

  // make a record object for tracking records
  const mkRecord = () => ({
    count : 0,
    lastDate : null,
    lastUuid : null,
    lastAmount : 0,
    totalAmount : 0,
  });

  /**
   *
   * @param transactions
   */
  function groupFinancialRecords(transactions) {
    // summary of all the types of financial records
    const records = {
      VO : mkRecord(),
      IV : mkRecord(),
      CP : mkRecord(),
    };

    transactions.forEach(record => {
      const summary = records[ident(record)];
      summary.count++;
      summary.lastDate = record.trans_date;
      summary.lastUuid = record.record_uuid;
      summary.lastAmount = Math.abs(record.balance);
      summary.totalAmount += record.balance;
    });

    const isCreditBalance = balance => balance < 0;
    records.VO.isCreditBalance = isCreditBalance(records.VO.totalAmount);
    records.IV.isCreditBalance = isCreditBalance(records.IV.totalAmount);
    records.CP.isCreditBalance = isCreditBalance(records.CP.totalAmount);

    return records;
  }

  /**
   *
   * @param form
   */
  function submit() {
    return Patients.update(vm.patient.uuid, {hidden : !vm.patient.hidden})
      .then(() => {
        Notify.success('FORM.INFO.UPDATE_SUCCESS');
        Instance.close();
        $state.go('patientRegistry', null, { reload : true });
      })
      .catch(Notify.handleError);
  }
}
