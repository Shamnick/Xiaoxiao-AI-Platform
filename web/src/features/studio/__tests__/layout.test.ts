import { expect, it } from 'vitest'

import { justifyRows } from '../layout'

const GAP = 8
const span = (widths: number[]) =>
  widths.reduce((sum, width) => sum + width, 0) + GAP * (widths.length - 1)

it('fills every full row with mixed shapes without cropping them', () => {
  const ratios = [1, 16 / 9, 9 / 16, 1.5, 1, 9 / 16, 16 / 9, 1, 2 / 3, 1]
  const rows = justifyRows(ratios, 900, 210, GAP)
  expect(rows.flatMap((row) => row.widths)).toHaveLength(ratios.length)
  let index = 0
  for (const row of rows.slice(0, -1)) {
    expect(span(row.widths)).toBeCloseTo(900)
    for (const width of row.widths) {
      expect(width / row.height).toBeCloseTo(ratios[index])
      index += 1
    }
  }
})

it('keeps a last row that is not full at the wanted height', () => {
  expect(justifyRows([1], 900, 210, GAP)).toEqual([
    { height: 210, widths: [210] },
  ])
})

it('fits a wide picture into a narrow screen', () => {
  const [row] = justifyRows([16 / 9], 300, 210, GAP)
  expect(span(row.widths)).toBeCloseTo(300)
})

it('limits extreme and unknown shapes to a usable tile', () => {
  const widths = justifyRows([1 / 8, Number.NaN], 900, 200, GAP)[0].widths
  expect(widths).toEqual([100, 200])
})

it('has no rows before the page is measured', () => {
  expect(justifyRows([1, 1], 0, 210, GAP)).toEqual([])
})
