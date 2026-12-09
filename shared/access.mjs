export const commandRoles = {
  payrollRead: ['GH', 'Gerencia'], payrollSave: ['GH', 'Gerencia'],
  payrollPreview: ['GH', 'Gerencia'], payrollImport: ['GH', 'Gerencia'],
  consent: ['Empleado'], punch: ['Empleado'], absence: ['Empleado', 'GH'], correction: ['Empleado', 'Supervisor', 'GH', 'Gerencia'],
  resolve: ['Supervisor', 'GH', 'Gerencia'], reviewAbsence: ['GH'], config: ['GH', 'Gerencia'],
  extras: ['Gerencia'], payment: ['GH', 'Gerencia'], draft: ['GH'], approve: ['GH'], reverse: ['GH'],
  import: ['GH'], confirmImport: ['GH'], brand: ['Gerencia'], customFields: ['Gerencia'],
  upsertPerson: ['GH'], upsertContract: ['GH'], upsertSchedule: ['GH'],
  upsertSite: ['GH', 'Gerencia'], upsertProject: ['GH', 'Gerencia'], assignProject: ['GH', 'Gerencia'],
  archiveEntity: ['GH', 'Gerencia'], calculateRun: ['GH', 'Gerencia'], report: ['GH', 'Gerencia'],
  saveProfile: ['Gerencia'], assignProfile: ['Gerencia'], listAccounts: ['GH', 'Gerencia'], pilotPayroll: ['GH'],
}
// Tenant-scoped administration; consent/punch remain personal employee actions.
for (const [command, permitted] of Object.entries(commandRoles)) {
  if (!['consent', 'punch'].includes(command)) permitted.push('Superadministrador')
}
commandRoles.dataInventory = ['Superadministrador']
commandRoles.getRules = ['GH', 'Gerencia', 'Superadministrador', 'Abogado']
commandRoles.proposeRule = ['GH', 'Gerencia', 'Superadministrador']
commandRoles.reviewRule = ['Abogado', 'Superadministrador']
commandRoles.removeProfile = ['Superadministrador']
export const profileAreas = ['events', 'anomalies', 'consents', 'decisions', 'payments', 'settlements', 'settings', 'operationalFacts', 'people', 'contracts', 'schedules', 'sites', 'projects', 'projectAssignments', 'calculationRuns', 'imports', 'obligations', 'pilotCases', 'pilotDocuments', 'roleProfiles', 'compensation', 'medical', 'versions', 'openingBalances']
