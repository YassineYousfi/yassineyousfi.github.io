import * as THREE from 'three'

// The road is scenery. Only the original waypoint coordinates go to Ride.
export function roadPath(route) {
  const points = route.points.map(([x, y]) => new THREE.Vector3(x, 0, -y))
  if (route.corners || points.length === 2) {
    if (route.closed) points.push(points[0])
    return points
  }
  const curve = new THREE.CatmullRomCurve3(points, route.closed)
  curve.arcLengthDivisions = points.length * 16
  return curve.getSpacedPoints(Math.ceil(curve.getLength() / 0.65))
}

function asphalt() {
  const size = 512
  const data = new Uint8Array(size * size * 4)
  for (let i = 0; i < data.length; i += 4) {
    const grit = 215 + 39 * (Math.random() - Math.random())
    data[i] = data[i + 1] = data[i + 2] = grit
    data[i + 3] = 255
  }
  const tex = new THREE.DataTexture(data, size, size)
  tex.generateMipmaps = true
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.magFilter = THREE.LinearFilter
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}

export function pavement(path, width, closed) {
  const road = new THREE.Group()
  const noise = asphalt()
  // Layer the shoulder, pavement and markings from wide to narrow so the
  // edge paint disappears under the other lane at a crossing.
  function strip(radius, color, level, dashed = false) {
    const positions = [],
      uvs = []
    function put(x, z) {
      positions.push(x, -0.012 + level * 0.003, z)
      uvs.push(x * 0.45, z * 0.45)
    }
    let distance = 0
    for (let i = 1; i < path.length; i++) {
      const p = path[i - 1],
        q = path[i]
      const length = p.distanceTo(q)
      const dx = (q.x - p.x) / length,
        dz = (q.z - p.z) / length
      const point = (s, w) => put(p.x + dx * s - dz * w, p.z + dz * s + dx * w)
      function panel(start, end) {
        point(start, -radius)
        point(start, radius)
        point(end, -radius)
        point(end, -radius)
        point(start, radius)
        point(end, radius)
      }
      if (dashed) {
        for (let s = -(distance % 2.65); s < length; s += 2.65) {
          if (s + 1.12 > 0) panel(Math.max(0, s), Math.min(s + 1.12, length))
        }
      } else {
        panel(0, length)
        if (i < path.length - 1 || closed) {
          const next = path[i + 1] ?? path[1]
          const angle = Math.atan2(dz, dx)
          const a = Math.atan2(next.z - q.z, next.x - q.x) - angle
          const turn = Math.atan2(Math.sin(a), Math.cos(a))
          const n = Math.ceil(Math.abs(turn) * 12)
          const arc = (j) => {
            const t = angle - (Math.sign(turn) * Math.PI) / 2 + (turn * j) / n
            put(q.x + radius * Math.cos(t), q.z + radius * Math.sin(t))
          }
          for (let j = 0; j < n; j++) {
            put(q.x, q.z)
            arc(j)
            arc(j + 1)
          }
        }
      }
      distance += length
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshLambertMaterial({
        color,
        map: noise,
        side: THREE.DoubleSide,
        shadowSide: THREE.FrontSide,
      }),
    )
    geo.computeVertexNormals()
    mesh.receiveShadow = true
    road.add(mesh)
  }
  strip(width + 0.18, 0xb9ac90, 0)
  strip(width, 0x747e89, 1)
  strip(width - 0.12, 0xfffbee, 2)
  strip(width - 0.18, 0x747e89, 3)
  strip(0.029, 0xfffbea, 4, true)
  return road
}
