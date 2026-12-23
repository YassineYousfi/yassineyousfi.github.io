function loop(count, sample) {
  return Array.from({ length: count }, (_, i) => sample((2 * Math.PI * i) / count))
}

// Control points and spacing from the cursive "hi" experiment.
function cursiveHi() {
  const points = [[0, 0]]
  const curves = [
    [
      [8, 0],
      [20, -1],
      [32, -1],
      [44, 0],
    ],
    [
      [44, 0],
      [50, 20],
      [59, 43],
      [79, 53],
    ],
    [
      [79, 53],
      [111, 46],
      [98, 10],
      [61, 0],
    ],
    [
      [61, 0],
      [78, 35],
      [116, 36],
      [132, 0],
    ],
    [
      [132, 0],
      [140, 2],
      [147, 5],
      [154, 8],
    ],
    [
      [154, 8],
      [159, 24],
      [170, 34],
      [183, 31],
    ],
    [
      [183, 31],
      [201, 25],
      [198, 4],
      [180, 0],
    ],
    [
      [180, 0],
      [193, 0],
      [207, 3],
      [221, 7],
    ],
  ]
  for (const [a, b, c, d] of curves) {
    for (let j = 0; j < 27; j++) {
      const t = j / 27,
        u = 1 - t
      const [x, y] = a.map((v, i) => u ** 3 * v + 3 * u * u * t * b[i] + 3 * u * t * t * c[i] + t ** 3 * d[i])
      const [px, py] = points.at(-1)
      if (Math.hypot(x - px, y - py) >= 2) points.push([x, y])
    }
  }
  return points
}

export const circle = {
  name: 'Circle',
  closed: true,
  heading: 0,
  points: loop(24, (t) => [18 * Math.sin(t), 18 * Math.cos(t) - 18]),
}
export const eight = {
  name: 'Figure eight',
  closed: true,
  points: loop(48, (t) => [32 * Math.sin(t), 14 * Math.sin(2 * t)]),
}
export const square = {
  name: 'Square',
  closed: true,
  corners: true,
  // Start aiming for the following side 1.5 seconds before the corner.
  lookAhead: (speed) => 1.5 * speed,
  points: [
    [0, 0],
    [16, 0],
    [16, 16],
    [0, 16],
  ],
}
export const hi = {
  name: 'Cursive hi',
  points: cursiveHi(),
  halfWidth: 3.3,
  // The strokes double back. Allow room for the turn as its radius grows with speed.
  lookAhead: (speed) => 0.68 * speed ** 2,
}
