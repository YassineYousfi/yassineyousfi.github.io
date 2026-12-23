const degrees = 180 / Math.PI

// Sample at a fixed simulation interval, even when drawing frames is slow.
export function telemetry(container) {
  const colors = ['#2c7ce8', '#14a481', '#8659df', '#fc581d']
  const rows = Array.from(container.children, (row) => ({
    ctx: row.querySelector('canvas').getContext('2d'),
    output: row.querySelector('output'),
    history: [],
  }))

  function values(ride) {
    return [ride.error * degrees, ride.lean * degrees, ride.leanRate * degrees, ride.torque]
  }
  function sample(ride) {
    values(ride).forEach((value, i) => {
      const history = rows[i].history
      history.push(value)
      if (history.length > 125) history.shift()
    })
  }
  function draw(ride) {
    values(ride).forEach((value, i) => {
      const { ctx, output, history } = rows[i]
      const digits = i === 3 ? 2 : 1
      const number = Number(value.toFixed(digits)).toFixed(digits).replace('-', '−')
      output.value = number + ['°', '°', '°/s', ' N·m'][i]
      const canvas = ctx.canvas
      const w = canvas.clientWidth,
        h = canvas.clientHeight
      if (!w) return
      const ratio = Math.max(2, devicePixelRatio)
      if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
        canvas.width = Math.round(w * ratio)
        canvas.height = Math.round(h * ratio)
      }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      ctx.clearRect(0, 0, w, h)
      const max = Math.max(...history),
        min = Math.min(...history)
      const scale = (h - 7) / Math.max(i === 3 ? 0.1 : 1, max - min)
      ctx.beginPath()
      history.forEach((v, j) =>
        ctx.lineTo(
          2 + ((w - 5) * j) / Math.max(1, history.length - 1),
          h / 2 + ((max + min) / 2 - v) * scale,
        ),
      )
      ctx.lineWidth = 1.8
      ctx.lineJoin = ctx.lineCap = 'round'
      ctx.strokeStyle = colors[i]
      ctx.stroke()
    })
  }
  return { draw, sample, clear: () => rows.forEach((row) => (row.history.length = 0)) }
}

function grid(ctx, w, h, step, ox, oy) {
  ctx.fillStyle = '#edf4f8'
  ctx.fillRect(0, 0, w, h)
  ctx.strokeStyle = '#cfdee7'
  ctx.lineWidth = 1
  ctx.beginPath()
  for (let x = ox % step; x < w; x += step) {
    ctx.moveTo(x, 0)
    ctx.lineTo(x, h)
  }
  for (let y = oy % step; y < h; y += step) {
    ctx.moveTo(0, y)
    ctx.lineTo(w, y)
  }
  ctx.stroke()
}

function dot(ctx, x, y, r, color) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(x, y, r, 0, 2 * Math.PI)
  ctx.fill()
}

export function routeMap(canvas) {
  const font = getComputedStyle(canvas).fontFamily
  const ctx = canvas.getContext('2d')
  const trail = []
  function sample(ride) {
    if (trail.length >= 6000) trail.shift()
    trail.push([ride.x, ride.y])
  }
  function draw(ride) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    const dpi = devicePixelRatio
    if (canvas.width !== Math.round(w * dpi) || canvas.height !== Math.round(h * dpi)) {
      canvas.width = Math.round(w * dpi)
      canvas.height = Math.round(h * dpi)
    }
    ctx.setTransform(dpi, 0, 0, dpi, 0, 0)
    const { points, closed } = ride.route
    const xs = points.map((p) => p[0]),
      ys = points.map((p) => p[1])
    const left = Math.min(ride.x, ...xs),
      right = Math.max(ride.x, ...xs)
    const top = Math.max(ride.y, ...ys),
      bottom = Math.min(ride.y, ...ys)
    const margin = 16
    const y1 = 85,
      y2 = h - 36
    const scale = Math.min((w - 2 * margin) / (right - left + 6), (y2 - y1) / (top - bottom + 6))
    const ox = (w - (right + left) * scale) / 2,
      oy = (y1 + y2 + (top + bottom) * scale) / 2
    const toPixel = ([x, y]) => [ox + x * scale, oy - y * scale]
    grid(ctx, w, h, 10 * scale, ox, oy)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    function line(path, loop, stroke, width) {
      ctx.beginPath()
      for (const p of path) ctx.lineTo(...toPixel(p))
      if (loop) ctx.closePath()
      ctx.strokeStyle = stroke
      ctx.lineWidth = width
      ctx.stroke()
    }
    ctx.setLineDash([6, 6])
    line(points, closed, '#4c647d', 1.8)
    ctx.setLineDash([])
    for (const p of points) dot(ctx, ...toPixel(p), 3.3, '#4c647d')
    line(trail, false, '#fb541c', 3.2)
    dot(ctx, ...toPixel(points[ride.goal]), 7, '#197ed9')
    dot(ctx, ...toPixel(points[ride.goal]), 3, 'white')
    ctx.save()
    ctx.translate(...toPixel([ride.x, ride.y]))
    ctx.rotate(-ride.heading)
    ctx.fillStyle = '#fb541c'
    ctx.beginPath()
    ctx.moveTo(14, 0)
    ctx.lineTo(-10, 9)
    ctx.lineTo(-6, 0)
    ctx.lineTo(-10, -9)
    ctx.closePath()
    ctx.strokeStyle = 'white'
    ctx.lineWidth = 4
    ctx.stroke()
    ctx.fill()
    ctx.restore()
    ctx.font = '15px ' + font
    ctx.textAlign = 'center'
    ctx.fillStyle = '#233b50'
    ctx.fillText(
      [
        closed ? 'Lap ' + (ride.laps + 1) : ride.route.name,
        ride.distance.toFixed(1) + ' m',
        'Target ' + (ride.goal + 1) + ' / ' + points.length,
      ].join('   ·   '),
      w / 2,
      69,
    )
    ctx.font = '14px ' + font
    ctx.textAlign = 'left'
    const legend = [
      ['Waypoints', '#4c647d'],
      ['Target', '#197ed9'],
      ['Bike trail', '#fb541c'],
    ]
    legend.forEach(([name, ink], i) => {
      const x = w / 2 - 34 + (i - 1) * Math.min(99, (w - 30) / 3)
      dot(ctx, x, y2 + 16, 4, ink)
      ctx.fillStyle = '#233b50'
      ctx.fillText(name, x + 9, y2 + 20)
    })
  }
  return { sample, draw, clear: () => (trail.length = 0) }
}

export function setupEditor(dialog, onRide) {
  const canvas = dialog.querySelector('canvas')
  const ctx = canvas.getContext('2d')
  const points = []
  const undo = dialog.querySelector('#undo'),
    clear = dialog.querySelector('#clear')
  const start = dialog.querySelector('#ride-path')
  function draw() {
    grid(ctx, canvas.width, canvas.height, 80, 0, 0)
    ctx.beginPath()
    for (const [x, y] of points) ctx.lineTo(x, y)
    ctx.strokeStyle = '#435f79'
    ctx.lineWidth = 4
    ctx.stroke()
    points.forEach(([x, y], i) => dot(ctx, x, y, 9, i ? '#435f79' : '#fb541c'))
    start.disabled = points.length < 2
    undo.disabled = clear.disabled = !points.length
  }
  canvas.onclick = (e) => {
    const x = (e.offsetX * canvas.width) / canvas.clientWidth
    const y = (e.offsetY * canvas.height) / canvas.clientHeight
    const last = points.at(-1)
    if (!last || Math.hypot(last[0] - x, last[1] - y) > 32) points.push([x, y])
    draw()
  }
  undo.onclick = () => {
    points.pop()
    draw()
  }
  clear.onclick = () => {
    points.length = 0
    draw()
  }
  start.onclick = () => {
    dialog.close()
    const [a, b] = points[0]
    onRide({ name: 'Custom', points: points.map(([x, y]) => [(x - a) / 8, (b - y) / 8]) })
  }
  draw()
}
