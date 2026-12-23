import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { WHEEL_RADIUS as R, WHEELBASE } from './ride.js'

const black = 0x151c26,
  rubber = 0x10141c,
  carbon = 0x26303c,
  metal = 0x87929a
const paint = 0xff480d,
  highlight = 0xff7823,
  shade = 0xe92f0c,
  ivory = 0xfff8dd
const v = ([x, y, z = 0]) => new THREE.Vector3(x, y, z)
const axisY = v([0, 1, 0])

// One vertex-colored mesh per moving assembly. Local +X is forward,
// +Y is up, +Z faces the drive side. All dimensions are in meters.
class Parts {
  pieces = []

  add(geometry, color) {
    const rgb = new THREE.Color(color)
    const colors = new Float32Array(geometry.attributes.position.count * 3)
    for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i)
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    geometry.deleteAttribute('uv')
    this.pieces.push(geometry)
  }

  tube(from, to, radius, color, endRadius = radius, sides = 12) {
    const a = v(from),
      b = v(to)
    const delta = b.clone().sub(a)
    const tube = new THREE.CylinderGeometry(endRadius, radius, delta.length(), sides)
    tube.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(axisY, delta.normalize()))
    this.add(tube.translate(...a.lerp(b, 0.5).toArray()), color)
  }

  cable(points, radius, color) {
    const curve = new THREE.CatmullRomCurve3(points.map(v))
    this.add(new THREE.TubeGeometry(curve, points.length * 5, radius, 8), color)
  }

  ring([x, y, z], radius, thickness, color, segments = 64) {
    this.add(new THREE.TorusGeometry(radius, thickness, 10, segments).translate(x, y, z), color)
  }

  axle([x, y, z], radius, width, color, sides = 32) {
    this.tube([x, y, z - width / 2], [x, y, z + width / 2], radius, color, radius, sides)
  }

  oval([x, y, z], a, b, c, color) {
    this.add(new THREE.SphereGeometry(1, 20, 12).scale(a, b, c).translate(x, y, z), color)
  }

  finish(material) {
    const mesh = new THREE.Mesh(mergeGeometries(this.pieces), material)
    mesh.castShadow = true
    return mesh
  }
}

function wheel(material) {
  const p = new Parts()
  p.ring([0, 0, 0], R - 0.017, 0.017, rubber, 112)
  p.ring([0, 0, 0], R - 0.028, 0.0165, 0xd49a5d, 112)
  // Deep-section carbon rim and two crossed sets of spokes.
  const profile = [
    [0.273, 0],
    [0.285, 0.011],
    [0.308, 0.016],
    [0.309, -0.016],
    [0.285, -0.011],
    [0.273, 0],
  ].map(([r, z]) => new THREE.Vector2(r, z))
  p.add(new THREE.LatheGeometry(profile, 112).rotateX(Math.PI / 2), black)
  for (const side of [-1, 1]) {
    p.axle([0, 0, side * 0.032], 0.028, 0.006, carbon)
    for (let i = 0; i < 12; i++) {
      const t = ((i + side * 0.25) * Math.PI) / 6
      const u = t + (i % 2 ? -0.96 : 0.96)
      p.tube(
        [0.024 * Math.cos(u), 0.024 * Math.sin(u), side * 0.032],
        [0.28 * Math.cos(t), 0.28 * Math.sin(t)],
        0.00155,
        carbon,
        0.0013,
        5,
      )
    }
    for (const t of [0, Math.PI]) {
      for (const offset of [0, 0.052, 0.104]) {
        const stripe = new THREE.BoxGeometry(0.019, 0.007, 0.002)
          .rotateZ(0.45)
          .translate(0.297, 0, side * 0.015)
          .rotateZ(t + offset)
        p.add(stripe, offset ? metal : ivory)
      }
    }
  }
  p.tube([0, 0.25], [0, 0.28], 0.0025, metal)
  p.axle([0, 0, 0], 0.018, 0.112, black)
  p.ring([0, 0, -0.04], 0.071, 0.006, metal)
  for (let i = 0; i < 6; i++) {
    const t = (i * Math.PI) / 3
    p.tube([0, 0, -0.04], [0.072 * Math.cos(t), 0.072 * Math.sin(t), -0.04], 0.005, metal)
  }
  return p.finish(material)
}

const crankX = 0.407,
  crankY = 0.273
const pivot = [WHEELBASE, R, 0]

function frame(material) {
  const p = new Parts()
  const bb = [crankX, crankY],
    seat = [0.264, 0.778]
  p.tube(seat, [0.855, 0.833], 0.017, paint, 0.024)
  p.tube(bb, [0.904, 0.687], 0.037, paint, 0.031)
  p.tube(bb, [0.259, 0.796], 0.029, paint, 0.02)
  p.tube([0.911, 0.656], [0.847, 0.856], 0.03, paint, 0.026)
  p.tube([0.908, 0.667], [0.902, 0.684], 0.032, shade)
  p.axle([crankX, crankY, 0], 0.038, 0.088, shade)
  // Contrasting paint bands and a small frame graphic.
  for (const [t, width, color] of [
    [0.26, 0.024, shade],
    [0.32, 0.046, ivory],
    [0.39, 0.016, ivory],
  ]) {
    const point = (u) => [crankX + (0.904 - crankX) * u, crankY + (0.687 - crankY) * u]
    p.tube(point(t), point(t + width), 0.038 - 0.006 * t, color)
  }
  p.tube([0.263, 0.781], [0.218, 0.964], 0.016, carbon)
  p.tube([0.259, 0.79], [0.255, 0.807], 0.021, black)
  for (const s of [-1, 1]) {
    p.tube([0, R, s * 0.066], [0.283, 0.709, s * 0.013], 0.011, paint, 0.014)
    p.tube([0, R, s * 0.066], [crankX, crankY, s * 0.031], 0.012, shade, 0.021)
    p.tube([0, R, s * 0.066], [0.079, 0.327, s * 0.06], 0.013, black, 0.016)
    p.tube([0, R, s * 0.066], [0.052, 0.408, s * 0.056], 0.011, black, 0.013)
    p.cable(
      [
        [0.147, 0.994, s * 0.037],
        [0.216, 0.96, s * 0.028],
        [0.272, 0.965, s * 0.023],
        [0.324, 0.987, s * 0.017],
      ],
      0.005,
      metal,
    )
  }
  p.axle([0, R, 0], 0.014, 0.154, carbon)
  p.axle([0, R, 0], 0.007, 0.158, metal)
  p.oval([0.214, 0.96, 0], 0.028, 0.02, 0.037, black)
  p.oval([0.196, 0.998, 0], 0.109, 0.025, 0.076, black)
  p.oval([0.29, 0.994, 0], 0.107, 0.018, 0.028, black)
  // Cassette, rear derailleur, chain and bottom bracket.
  for (let i = 0; i < 6; i++)
    p.axle([0, R, 0.038 + i * 0.005], 0.064 - i * 0.006, 0.004, i % 2 ? carbon : metal)
  p.tube([0, R, 0.083], [-0.035, 0.263, 0.075], 0.016, black)
  p.tube([-0.035, 0.263, 0.075], [0.035, 0.208, 0.075], 0.011, carbon)
  p.axle([-0.035, 0.263, 0.068], 0.023, 0.017, carbon)
  p.axle([0.035, 0.208, 0.068], 0.022, 0.017, black)
  p.tube([0.007, 0.374, 0.064], [0.414, 0.368, 0.065], 0.005, carbon)
  p.tube([0.035, 0.186, 0.068], [0.407, 0.178, 0.065], 0.005, carbon)
  p.axle([crankX, crankY, 0], 0.023, 0.185, black)
  return p.finish(material)
}

function barsAndFork(material) {
  const p = new Parts()
  const axle = [0, R, 0]
  p.axle(axle, 0.012, 0.131, carbon)
  p.axle(axle, 0.006, 0.133, metal)
  p.tube([-0.152, 0.852], [-0.17, 0.911], 0.021, carbon)
  p.tube([-0.166, 0.896], [-0.068, 0.909], 0.019, black)
  p.axle([-0.068, 0.909, 0], 0.016, 0.31, black)
  for (const s of [-1, 1]) {
    p.tube([0, R, 0.054 * s], [-0.091, 0.641, 0.026 * s], 0.012, paint, 0.024)
    p.tube([-0.091, 0.641, 0.026 * s], [-0.1, 0.675, 0], 0.024, paint, 0.029)
    p.tube([0, R, 0.054 * s], [-0.014, 0.384, 0.05 * s], 0.013, black, 0.015)
    p.tube([-0.014, 0.384, 0.05 * s], [-0.025, 0.42, 0.046 * s], 0.015, highlight, 0.016)
    const z = 0.202 * s
    p.cable(
      [
        [-0.068, 0.909, 0.125 * s],
        [-0.054, 0.908, 0.18 * s],
        [0.023, 0.9, z],
        [0.069, 0.862, z],
        [0.066, 0.81, z],
        [0.02, 0.78, z],
        [-0.074, 0.766, z],
      ],
      0.0165,
      black,
    )
    p.tube([0.01, 0.891, z], [0.049, 0.951, z], 0.024, black, 0.015)
    p.oval([0.048, 0.951, z], 0.016, 0.014, 0.015, black)
    p.cable(
      [
        [0.046, 0.924, z],
        [0.083, 0.888, z],
        [0.098, 0.831, z],
        [0.113, 0.808, z],
      ],
      0.008,
      carbon,
    )
    p.cable(
      [
        [0.02, 0.907, z],
        [-0.04, 0.797, 0.14 * s],
        [-0.185, 0.768, 0.066 * s],
        [-0.248, 0.828, 0.015 * s],
      ],
      0.0027,
      black,
    )
  }
  const fork = p.finish(material)
  fork.geometry.translate(0, -R, 0)
  return fork
}

function cranks(material) {
  const p = new Parts()
  p.ring([0, 0, 0.065], 0.087, 0.011, black)
  p.ring([0, 0, 0.065], 0.095, 0.0035, metal)
  for (let i = 0; i < 5; i++) {
    const t = (2 * i * Math.PI) / 5
    const x = Math.cos(t) * 0.08,
      y = Math.sin(t) * 0.08
    p.tube([0, 0, 0.065], [x, y, 0.065], 0.019, carbon, 0.011)
    p.axle([x, y, 0.076], 0.004, 0.006, metal)
  }
  for (const s of [-1, 1]) {
    p.tube([0, 0, 0.086 * s], [0.165 * s, 0, 0.086 * s], 0.017, black, 0.011)
    p.axle([0.165 * s, 0, 0.116 * s], 0.008, 0.073, metal)
  }
  p.axle([0, 0, 0.105], 0.01, 0.004, metal)
  return p.finish(material)
}

export function createBicycle() {
  const material = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 32, specular: 0x212327 })
  const root = new THREE.Group()
  const rear = wheel(material),
    front = rear.clone()
  rear.position.y = R
  const fork = barsAndFork(material)
  fork.position.set(...pivot)
  fork.add(front)
  const crank = cranks(material)
  crank.position.set(crankX, crankY, 0)
  const pedal = new Parts()
  pedal.add(new THREE.BoxGeometry(0.071, 0.017, 0.075), carbon)
  pedal.add(new THREE.BoxGeometry(0.046, 0.008, 0.076), highlight)
  const left = pedal.finish(material),
    right = left.clone()
  left.position.set(-0.165, 0, -0.14)
  right.position.set(0.165, 0, 0.14)
  crank.add(left, right)
  root.add(frame(material), rear, fork, crank)
  const axis = v([-0.306, 0.952]).normalize()
  function pose(ride) {
    root.position.set(ride.x, 0, -ride.y)
    root.rotation.set(ride.lean, ride.heading, 0, 'YXZ')
    fork.quaternion.setFromAxisAngle(axis, ride.steer / axis.y)
    rear.rotation.z = -ride.distance / R
    front.rotation.z = -ride.frontDistance / R
    crank.rotation.z = (-ride.distance / R) * (16 / 44)
    left.rotation.z = right.rotation.z = -crank.rotation.z
  }
  return { root, pose }
}
