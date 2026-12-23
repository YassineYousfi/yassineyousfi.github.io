import * as THREE from 'three'

const TAU = 2 * Math.PI
const { sin, cos } = Math
const color = (hex) => new THREE.Color(hex)
const blend = (a, b, t) => color(a).lerp(color(b), THREE.MathUtils.clamp(t, 0, 1))
const polar = (angle, radius, y) => [sin(angle) * radius, y, -cos(angle) * radius]

function randomSource(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

// Bake the static, flat-shaded scenery in batches to keep draw calls low.
class Facets {
  positions = []
  colors = []

  triangle(a, b, c, rgb) {
    this.positions.push(...a, ...b, ...c)
    const { r, g, b: blue } = rgb
    this.colors.push(r, g, blue, r, g, blue, r, g, blue)
  }

  quad(a, b, c, d, rgb) {
    this.triangle(a, b, c, rgb)
    this.triangle(a, c, d, rgb)
  }

  mesh(fog = true) {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3))
    return new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog }),
    )
  }
}

// A ring of ridges at optical infinity. The ring follows the observer but
// retains its compass orientation as the bike rounds a bend.
function mountains(faces, rand, radius, far) {
  const count = far ? 216 : 162
  const columns = []
  for (let i = 0; i < count; i++) {
    const a = (TAU * i) / count + (far ? 0.6 : 0)
    const peak =
      0.102 + 0.028 * cos(7 * a) + 0.021 * sin(13 * a) + 0.014 * sin(25 * a) + 0.038 * (rand() - 0.5)
    const height = far ? peak * 1.03 : peak * 0.78
    const snow = Math.min(height, (far ? 0.093 : 0.086) + 0.034 * (rand() - 0.5))
    const ys = [height, snow, Math.min(snow, 0.047 + 0.038 * rand()), 0.015 + 0.032 * rand(), -0.02]
    const ridge = 1 + rand() * 0.08
    columns.push(
      ys.map((h, j) => polar(a + 0.033 * j * (rand() - 0.5), radius * (ridge - j * 0.045), radius * h)),
    )
  }
  for (let i = 0; i < count; i++) {
    const left = columns[i],
      right = columns[(i + 1) % count]
    const light = 0.5 + 0.48 * Math.tanh((left[0][1] - right[0][1]) / 3)
    for (let j = 0; j < 4; j++) {
      const tile = (x) => {
        if (!j) return blend(0xbed8e7, 0xfffdf1, x)
        const rock = far ? blend(0x538fbf, 0xa2c4d8, x) : blend(0x2c618b, 0x82a6b8, x)
        return rock.lerp(color(0xd3e6ec), (far ? 0.22 : 0.05) + j * 0.12)
      }
      faces.triangle(left[j], left[j + 1], right[j + 1], tile(light))
      faces.triangle(left[j], right[j], right[j + 1], tile(light + rand() * 0.44 - 0.22))
    }
  }
}

function hills(faces, rand, radius, layer) {
  const count = 200
  const boundary = (i) => {
    const a = (TAU * i) / count
    const rise =
      0.026 + 0.011 * sin(9 * a + layer * 6.5) + 0.01 * cos(5 * a - layer * 3) + 0.003 * cos(31 * a)
    return polar(a, radius, radius * (rise + 0.013 * layer))
  }
  const tinted = layer ? 0x598c9b : 0x2b6974
  for (let i = 0; i < count; i++) {
    const l = boundary(i),
      r = boundary(i + 1)
    const shade = blend(tinted, 0xb3d5bd, 0.2 + 0.08 * sin((6 * i * TAU) / count))
    const bottomLeft = polar((TAU * i) / count, radius * 0.78, -3 + 0.8 * sin(i * 0.71))
    const bottomRight = polar((TAU * (i + 1)) / count, radius * 0.78, -3 + 0.8 * sin((i + 1) * 0.71))
    faces.triangle(l, r, bottomRight, shade)
    faces.triangle(l, bottomLeft, bottomRight, shade.clone().multiplyScalar(0.9 + 0.1 * rand()))
    for (let j = 0; j < 9; j++) {
      const angle = (TAU * (i + j / 9)) / count
      const y = l[1] + ((r[1] - l[1]) * j) / 9
      const h = radius * (0.002 + rand() * (layer ? 0.008 : 0.013))
      faces.triangle(
        polar(angle - 0.0018, radius, y - 0.18),
        polar(angle, radius, y + h),
        polar(angle + 0.0018, radius, y - 0.18),
        shade,
      )
    }
  }
}

export function backdrop() {
  const group = new THREE.Group()
  const rand = randomSource(34)
  const sky = new THREE.SphereGeometry(395, 48, 96)
  const gradients = []
  const vertices = sky.attributes.position
  for (let i = 0; i < vertices.count; i++) {
    const h = vertices.getY(i) / 395
    const shade = blend(0xfff9de, 0x82d0fc, (h - 0.032) / 0.19)
    shade.lerp(color(0x3286d0), THREE.MathUtils.clamp((h - 0.24) / 0.41, 0, 1))
    gradients.push(shade.r, shade.g, shade.b)
  }
  sky.setAttribute('color', new THREE.Float32BufferAttribute(gradients, 3))
  group.add(
    new THREE.Mesh(
      sky,
      new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false }),
    ),
  )
  const distant = new Facets()
  // Broad banks of sunlit clouds with flatter, cool undersides.
  const clouds = randomSource(56)
  for (let i = 0; i < 21; i++) {
    const angle = (i * TAU) / 21,
      base = 35 + clouds() * 39
    const span = 0.042 + clouds() * 0.095
    const p = (t, y) => polar(angle + span * t, 294, base + y * span * 300)
    for (let j = 0; j < 8; j++) {
      const mid = j / 4 - 0.875,
        w = 0.16 + 0.24 * clouds()
      const h = (1 - mid * mid) * (0.12 + clouds() * 0.43)
      for (let k = 0; k < 7; k++) {
        const a = (Math.PI * k) / 7,
          b = (Math.PI * (k + 1)) / 7
        distant.triangle(
          p(mid, 0),
          p(mid + w * cos(a), h * sin(a)),
          p(mid + w * cos(b), h * sin(b)),
          color(0xfffef9),
        )
      }
    }
    distant.quad(p(-1.18, 0), p(1.18, 0), p(0.48, -0.068), p(-0.84, -0.05), color(0xe9f6fe))
  }
  mountains(distant, rand, 237, true)
  mountains(distant, rand, 171, false)
  hills(distant, rand, 119, 1)
  hills(distant, rand, 88, 0)
  group.add(distant.mesh(false))
  return group
}

function pine(faces, rand, x, y, z, height) {
  const radius = height * (0.13 + rand() * 0.11)
  const phase = rand() * TAU
  const tint = blend(0x14444c, 0x3f7957, rand())
  const trunk = color(0x725340)
  const ring = (angle, r, h) => [x + cos(angle) * r, y + h * height, z + sin(angle) * r]
  for (let j = 0; j < 6; j++) {
    const a = phase + (TAU * j) / 6,
      b = a + TAU / 6
    faces.quad(
      ring(a, 0.078 * radius, -0.1),
      ring(b, 0.078 * radius, -0.1),
      ring(b, 0.054 * radius, 0.4),
      ring(a, 0.054 * radius, 0.4),
      trunk,
    )
    for (let k = 0; k < 4; k++) {
      const shade = tint.clone().multiplyScalar(0.69 + 0.33 * cos(a + 1) + 0.18 * k)
      const r = radius * (1 - k * 0.19)
      const bottom = 0.15 + 0.17 * k
      const top = [x, y + height * (0.54 + k * 0.153), z]
      const side = (angle) => ring(angle + k * 0.31, r * 0.78, bottom + 0.06)
      const tip = ring(a + 0.52 + k * 0.31, r, bottom + 0.06 * sin(7 * (a + k)))
      faces.triangle(side(a), tip, top, shade)
      faces.triangle(tip, side(b), top, shade.clone().multiplyScalar(1.16))
    }
  }
}

function rock(faces, rand, x, y, z, size, tint) {
  const rings = []
  for (let i = 0; i < 6; i++) {
    const a = (TAU * i) / 6
    const r = size * (0.84 + rand() * 0.3)
    rings.push([
      [x + r * cos(a), y - 0.07, z + 0.73 * r * sin(a)],
      [x + 0.73 * r * cos(a), y + size * (0.28 + 0.32 * rand()), z + 0.46 * r * sin(a)],
    ])
  }
  for (let i = 0; i < 6; i++) {
    const [a, b] = rings[i],
      [c, d] = rings[(i + 1) % 6]
    faces.quad(a, b, d, c, tint.clone().multiplyScalar(0.67 + 0.3 * rand()))
    faces.triangle(
      b,
      d,
      [x - 0.14 * size, y + 0.77 * size, z],
      tint.clone().multiplyScalar(1 + 0.21 * rand()),
    )
  }
}

// Build a distance grid once per course so foliage stays clear of the road
// even on a route that crosses itself.
function distanceGrid(path, margin) {
  const bounds = new THREE.Box3().setFromPoints(path)
  const x0 = Math.floor(bounds.min.x) - margin,
    z0 = Math.floor(bounds.min.z) - margin
  const w = Math.ceil(bounds.max.x) + margin - x0 + 1,
    h = Math.ceil(bounds.max.z) + margin - z0 + 1
  const grid = new Float32Array(w * h).fill(margin)
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i]
    const dx = b.x - a.x,
      dz = b.z - a.z
    const limitX = Math.floor(Math.max(a.x, b.x)) + margin
    const limitZ = Math.floor(Math.max(a.z, b.z)) + margin
    for (let z = Math.ceil(Math.min(a.z, b.z)) - margin; z <= limitZ; z++) {
      for (let x = Math.ceil(Math.min(a.x, b.x)) - margin; x <= limitX; x++) {
        const t = THREE.MathUtils.clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1)
        const k = x - x0 + (z - z0) * w
        grid[k] = Math.min(grid[k], Math.hypot(x - a.x - t * dx, z - a.z - t * dz))
      }
    }
  }
  return { x0, z0, w, h, grid }
}

export function meadow(path, width) {
  const rand = randomSource(64)
  const { x0, z0, w, h, grid } = distanceGrid(path, 16)
  const faces = new Facets()
  const vertices = []
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const x = x0 + i,
        z = z0 + j
      const d = grid[i + j * w] - width
      const rise = THREE.MathUtils.smoothstep(d, 0.6, 4.7)
      const bank = THREE.MathUtils.smoothstep(d, 3 + 1.6 * cos(z * 0.6), 10 + 2.0 * sin(x * 0.5))
      const noise = 0.27 + 0.38 * sin(z * 0.54) * cos(x * 0.37) + 0.16 * rand()
      const y = -0.052 + rise * noise - bank * 2.4
      vertices.push([x, y, z])
    }
  }
  for (let j = 0; j < h - 1; j++) {
    for (let i = 0; i < w - 1; i++) {
      const k = i + w * j,
        a = vertices[k],
        b = vertices[k + 1],
        c = vertices[k + 1 + w],
        d = vertices[k + w]
      const dist = (grid[k] + grid[k + 1] + grid[k + w] + grid[k + 1 + w]) / 4 - width
      if (dist > 12) continue
      const [x, y, z] = a
      const patch = 0.5 + 0.26 * sin(x * 0.64 + z * 0.39) + 0.09 * sin(z * 2) + 0.11 * rand()
      const shade = blend(0x66a85a, 0xd3d76a, patch).lerp(
        color(0x448455),
        Math.min(0.88, Math.max(0, dist - 1) * 0.15),
      )
      faces.triangle(a, b, c, shade)
      faces.triangle(a, c, d, shade.clone().multiplyScalar(0.93 + rand() * 0.14))
      if (dist < 0.53 || y < -1.35) continue
      if (dist > 4.5 && rand() < 0.062 + 0.115 * cos(x * 0.67) * sin(z * 0.4)) {
        pine(faces, rand, x, y - 0.15, z, 1.3 + rand() * 1.9)
      } else if (dist > 1.7 && rand() < 0.15) {
        rock(faces, rand, x, y - 0.06, z, 0.2 + rand() * 0.51, blend(0x899690, 0xc0bba4, rand()))
      } else if (dist < 3.3) {
        const blooms = rand() < 0.31
        const flower = color(rand() < 0.48 ? 0xffbc15 : 0xfff9f0)
        for (let n = 0; n < 12; n++) {
          const u = rand(),
            v = rand()
          const base = (a[1] * (1 - u) + b[1] * u) * (1 - v) + (c[1] * u + d[1] * (1 - u)) * v
          const px = x + u,
            pz = z + v,
            top = base + 0.055 + rand() * 0.13
          const green = blend(0x569042, 0xd7df6d, rand())
          faces.triangle(
            [px - 0.021, base - 0.03, pz - 0.018],
            [px + 0.021, base - 0.03, pz + 0.018],
            [px + 0.044, top, pz],
            green,
          )
          faces.triangle(
            [px - 0.01, base - 0.03, pz + 0.035],
            [px + 0.01, base - 0.03, pz - 0.035],
            [px - 0.028, top, pz],
            green,
          )
          if (blooms && n % 2 === 0) {
            faces.triangle([px - 0.055, top, pz], [px, top, pz], [px - 0.03, top + 0.038, pz], flower)
            faces.triangle([px, top, pz - 0.032], [px, top, pz + 0.032], [px, top + 0.038, pz], flower)
          }
        }
      }
    }
  }
  const ground = faces.mesh()
  ground.receiveShadow = true
  return ground
}

export function lake() {
  const water = new Facets()
  const size = 110
  const y = -1.62
  water.quad([-size, y, -size], [-size, y, size], [size, y, size], [size, y, -size], color(0x2db2bf))
  const rand = randomSource(11)
  for (let i = 0; i < 3800; i++) {
    const x = (rand() - 0.5) * 160,
      z = (rand() - 0.5) * 160
    const w = rand() * 1.75 + 0.22
    water.triangle(
      [x, y + 0.012, z],
      [x + w, y + 0.012, z + 0.07],
      [x, y + 0.012, z + 0.19],
      blend(0x32acbe, 0xb6f0e2, rand()),
    )
  }
  return water.mesh()
}
