import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import DerivedSettlement from './DerivedSettlement'

it('al recalcular conserva visible la cobertura ya confirmada', () => {
  render(<DerivedSettlement initialDate="2026-12-31" initialCoverage={{ salary: true, variable: true }} onSave={() => {}} onCancel={() => {}} />)
  expect(screen.getByLabelText('Contratos y salarios vigentes')).toBeChecked()
  expect(screen.getByLabelText('Devengos variables del período')).toBeChecked()
  expect(screen.getByLabelText('Pagos anteriores por prestación')).not.toBeChecked()
})
