// Positions in a square half, relative to its center. The denser faces use
// smaller pips. Some sets turn the pattern by 90° or reverse the diagonal.
export type Spot = [number, number]
const corners: Spot[] = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
]
const center: Spot = [0, 0]
const six: Spot[] = [...corners, [0, -1], [0, 1]]
const eight: Spot[] = [...six, [-1, 0], [1, 0]]
const ten: Spot[] = [...corners, [-1, 0], [1, 0], [-1 / 3, 1], [-1 / 3, -1], [1 / 3, -1], [1 / 3, 1]]
const twelve: Spot[] = [...ten, [-1 / 3, 0], [1 / 3, 0]]
const basic: Spot[][] = [
  [],
  [center],
  [
    [-1, -1],
    [1, 1],
  ],
  [[-1, -1], center, [1, 1]],
  corners,
  [...corners, center],
  six,
  [...six, center],
  eight,
  [...eight, center],
  ten,
  [...ten, center],
  twelve,
]
export const faces = basic.map((ps, n) =>
  ps.map(([x, y]): Spot => [x * (n >= 10 ? 0.323 : 0.285), y * 0.285]),
)
export const patterns = [
  ...faces.slice(1),
  ...[2, 3, 6, 7, 10, 11, 12].map((n) => faces[n].map(([x, y]): Spot => [-y, x])),
]
for (let count = 1; count <= 3; count++) {
  const dense: Spot[] = []
  for (const x of [0.39, 0.6, 0.81]) for (const y of [-0.32, -0.107, 0.107, 0.32]) dense.push([x - 0.5, y])
  for (let j = 0; j < count; j++) dense.push([-0.32, (j - (count - 1) / 2) * 0.24])
  patterns.push(
    dense,
    dense.map(([x, y]) => [-x, y]),
  )
}
