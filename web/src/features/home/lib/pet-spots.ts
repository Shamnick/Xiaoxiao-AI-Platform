export type PetPosition = { x: number; y: number }
type Box = { left: number; top: number; right: number; bottom: number }

/** Things people read or press; the pets should not stand on them. */
const CONTENT =
  'h1, h2, h3, p, pre, a, button, input, textarea, [data-slot="card"], .xx-card, .xx-protocol'
const GRID_STEP = 72
/** Room above the head for the speech bubble. */
const BUBBLE_HEIGHT = 56

function overlapArea(box: Box, boxes: Box[]): number {
  let area = 0
  for (const other of boxes) {
    const width =
      Math.min(box.right, other.right) - Math.max(box.left, other.left)
    const height =
      Math.min(box.bottom, other.bottom) - Math.max(box.top, other.top)
    if (width > 0 && height > 0) area += width * height
  }
  return area
}

export function constrainPet(position: PetPosition): PetPosition {
  return {
    x: Math.max(58, Math.min(Math.max(58, window.innerWidth - 58), position.x)),
    y: Math.max(
      140,
      Math.min(Math.max(140, window.innerHeight - 72), position.y)
    ),
  }
}

export function readContentBoxes(): Box[] {
  const boxes: Box[] = []
  for (const element of document.querySelectorAll<HTMLElement>(CONTENT)) {
    if (element.closest('.xx-home-pets')) continue
    const box = element.getBoundingClientRect()
    const isOnScreen = box.bottom > 0 && box.top < window.innerHeight
    if (box.width > 0 && box.height > 0 && isOnScreen) boxes.push(box)
  }
  return boxes
}

/** How much content a pet covers when it stands at the position. */
export function coveredContent(
  position: PetPosition,
  size: { width: number; height: number },
  content: Box[],
  headroom = 0
): number {
  return overlapArea(
    {
      left: position.x - size.width / 2,
      right: position.x + size.width / 2,
      top: position.y - size.height / 2 - headroom,
      bottom: position.y + size.height / 2,
    },
    content
  )
}

/**
 * Picks a place that covers as little content as possible, away from the other
 * pet. Among equally good places it takes one of the nearer half, so the pets
 * do not keep crossing the page.
 */
export function findFreeSpot(options: {
  from: PetPosition
  size: { width: number; height: number }
  content: Box[]
  companion: PetPosition
}): PetPosition {
  const { width, height } = options.size
  const min = constrainPet({ x: 0, y: 0 })
  const max = constrainPet({ x: Infinity, y: Infinity })
  let best = Infinity
  let spots: PetPosition[] = []
  // The far edges are often the only free strip, so the grid always ends there.
  for (let bottomUp = max.y; bottomUp >= min.y; bottomUp -= GRID_STEP) {
    for (let x = min.x; x <= max.x + GRID_STEP; x += GRID_STEP) {
      const spot = { x: Math.min(x, max.x), y: bottomUp }
      const distance = Math.hypot(
        spot.x - options.companion.x,
        spot.y - options.companion.y
      )
      if (distance < width * 1.3) continue
      const covered = coveredContent(
        spot,
        { width, height },
        options.content,
        BUBBLE_HEIGHT
      )
      if (covered < best) {
        best = covered
        spots = []
      }
      if (covered === best) spots.push(spot)
    }
  }
  if (spots.length === 0) return options.from
  const distanceTo = (spot: PetPosition) =>
    Math.hypot(spot.x - options.from.x, spot.y - options.from.y)
  spots.sort((a, b) => distanceTo(a) - distanceTo(b))
  const nearer = Math.ceil(spots.length / 2)
  return spots[Math.min(nearer - 1, Math.floor(Math.random() * nearer))]
}
