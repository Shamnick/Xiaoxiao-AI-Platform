export type JustifiedRow = { height: number; widths: number[] }

// Very long or tall results keep a usable tile; the viewer shows them whole.
const MIN_RATIO = 0.5
const MAX_RATIO = 3

export function tileRatio(ratio: number): number {
  if (!Number.isFinite(ratio) || ratio <= 0) return 1
  return Math.min(MAX_RATIO, Math.max(MIN_RATIO, ratio))
}

/**
 * Packs tiles of any aspect ratio into rows that all span the full width, so
 * mixed sizes line up without cropping. The last row keeps the target height
 * instead of being stretched.
 */
export function justifyRows(
  ratios: readonly number[],
  width: number,
  target: number,
  gap: number
): JustifiedRow[] {
  const rows: JustifiedRow[] = []
  if (width <= 0) return rows
  const heightOf = (row: readonly number[]) =>
    (width - gap * (row.length - 1)) / row.reduce((sum, item) => sum + item, 0)
  const push = (row: readonly number[], limit = Number.POSITIVE_INFINITY) => {
    const height = Math.min(heightOf(row), limit)
    rows.push({ height, widths: row.map((ratio) => ratio * height) })
  }
  let row: number[] = []
  for (const raw of ratios) {
    const ratio = tileRatio(raw)
    const next = [...row, ratio]
    const height = heightOf(next)
    if (height > target) {
      row = next
      continue
    }
    // The row is full: break where its height is closest to the target.
    if (row.length > 0 && heightOf(row) - target < target - height) {
      push(row)
      row = [ratio]
      if (heightOf(row) > target) continue
      push(row)
    } else {
      push(next)
    }
    row = []
  }
  if (row.length > 0) push(row, target)
  return rows
}
