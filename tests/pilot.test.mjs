import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildPilotCase } from '../shared/pilot.mjs'
import { execFileSync } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

test('importa OOXML con relaciones y cadenas compartidas conservando fórmula y archivo', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'pilot-fixture-'))
  try {
    execFileSync('python3', ['-c', `import sys,zipfile
from pathlib import Path
p=Path(sys.argv[1])/'fixture.xlsx'
with zipfile.ZipFile(p,'w') as z:
 z.writestr('xl/workbook.xml','<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Junio" r:id="rId1"/></sheets></workbook>')
 z.writestr('xl/_rels/workbook.xml.rels','<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>')
 z.writestr('xl/sharedStrings.xml','<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><si><t>Persona sintética</t></si></sst>')
 z.writestr('xl/worksheets/sheet1.xml','<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row><c r="B2" t="s"><v>0</v></c><c r="A7"><v>46174</v></c><c r="E7"><v>0.25</v></c><c r="K7"><f>G7+J7</f><v>0.4375</v></c></row></sheetData></worksheet>')`, folder])
    const raw = JSON.parse(execFileSync('python3', ['scripts/read-pilot.py', folder], { encoding: 'utf8' }))
    assert.equal(raw.name, 'Persona sintética')
    assert.equal(raw.sources[0].name, 'fixture.xlsx')
    assert.match(raw.sources[0].sha256, /^[a-f0-9]{64}$/)
    assert.equal(raw.sheets[0].cells.K7.formula, 'G7+J7')
    assert.equal(buildPilotCase(raw).days[0].workedMinutes, 630)
  } finally { await rm(folder, { recursive: true }) }
})

test('contrasta 10:30 registradas y 0:30 de Excel con 2:30 de exceso diario sin inventar salario', () => {
  const cells = Object.fromEntries(Object.entries({ A7: 46174, E7: .25, F7: .5, H7: 13 / 24, I7: 17.5 / 24, K7: 10.5 / 24, L7: 8 / 24, M7: .5 / 24, N7: 0, O7: 0, P7: .5 / 24, D7: 'Ordinario' }).map(([id, value]) => [id, { value, formula: id === 'M7' ? 'MAX(0,I7-17/24)' : null }]))
  const result = buildPilotCase({ name: 'Persona de prueba', sources: [{ id: 'source-a', name: 'prueba.xlsx', sha256: 'hash' }], sheets: [{ name: 'Junio', sourceId: 'source-a', cells }], documents: [] })
  const day = result.days[0]
  assert.equal(day.workedMinutes, 630)
  assert.equal(day.referenceExtraMinutes, 150)
  assert.equal(day.excelExtraMinutes, 30)
  assert.equal(day.differenceMinutes, 120)
  assert.equal(day.sourceRef, 'Junio!A7:P7')
  assert.equal(day.formulas.M7, 'MAX(0,I7-17/24)')
  assert.equal(result.payroll.salaryCop, null)
  assert.equal(result.payroll.paidCop, null)
})

test('celdas sin caché y bloques incompletos quedan como pendientes, no ausencia ni cero confirmado', () => {
  const cells = { A7: { value: 46174 }, E7: { value: .25 }, K7: { value: null, formula: 'G7+J7' }, L7: { value: 8 / 24 }, P7: { value: null, formula: 'M7+N7' } }
  const day = buildPilotCase({ name: 'Persona', sources: [], sheets: [{ name: 'Junio', sourceId: 'a', cells }], documents: [] }).days[0]
  assert.equal(day.excelExtraMinutes, null)
  assert.equal(day.differenceMinutes, null)
  assert.ok(day.flags.includes('Bloque incompleto'))
})
