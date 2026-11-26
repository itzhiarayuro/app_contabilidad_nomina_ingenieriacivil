export const commandRoles = {
  consent: ['Empleado'], punch: ['Empleado'], absence: ['Empleado', 'GH'], correction: ['Empleado', 'Supervisor', 'GH', 'Gerencia'],
  resolve: ['Supervisor', 'GH', 'Gerencia'], reviewAbsence: ['GH'], config: ['GH', 'Gerencia'],
  extras: ['Gerencia'], payment: ['GH', 'Gerencia'], draft: ['GH'], approve: ['GH'], reverse: ['GH'],
  import: ['GH'], confirmImport: ['GH'], brand: ['Gerencia'],
  upsertPerson: ['GH'], upsertContract: ['GH'], upsertSchedule: ['GH'],
  upsertSite: ['GH', 'Gerencia'], upsertProject: ['GH', 'Gerencia'], assignProject: ['GH', 'Gerencia'],
  archiveEntity: ['GH', 'Gerencia'], calculateRun: ['GH', 'Gerencia'], report: ['GH', 'Gerencia'],
  saveProfile: ['Gerencia'], assignProfile: ['Gerencia'], listAccounts: ['GH', 'Gerencia'], pilotPayroll: ['GH'],
}
export const profileAreas = ['events', 'anomalies', 'consents', 'decisions', 'payments', 'settlements', 'settings', 'operationalFacts', 'people', 'contracts', 'schedules', 'sites', 'projects', 'projectAssignments', 'calculationRuns', 'imports', 'obligations', 'pilotCases', 'pilotDocuments', 'roleProfiles', 'compensation', 'medical', 'versions', 'openingBalances']
