import * as THREE from 'three'
import { backdrop, meadow, lake } from './landscape.js'
import { roadPath, pavement } from './road.js'
import { createBicycle } from './bicycle.js'
import { wrap } from './ride.js'

const views = {
  follow: { angle: -0.66, pitch: 0.09, distance: 3.48 },
  chase: { angle: -1.38, pitch: 0.18, distance: 4.0 },
  top: { angle: 0, pitch: 1.57, distance: 12 },
}

export function createScene(canvas, redraw) {
  const context = canvas.getContext('webgl2', { antialias: true, alpha: false })
  if (!context) return null
  const renderer = new THREE.WebGLRenderer({ canvas, context })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0xb8e5fc)
  scene.fog = new THREE.FogExp2(0xc8e3ec, 0.014)
  const camera = new THREE.PerspectiveCamera(38, 1, 0.035, 500)
  const bike = createBicycle()
  scene.add(bike.root)
  const sky = new THREE.HemisphereLight(0xfffaff, 0xc8d8f8, 1.95)
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.45)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  Object.assign(sun.shadow.camera, { left: -1.5, right: 1.5, bottom: -1.5, top: 1.5, near: 1, far: 12 })
  sun.shadow.normalBias = 0.003
  sun.shadow.bias = -0.0002
  sun.shadow.radius = 2
  scene.add(sky, sun, sun.target)
  const range = backdrop(),
    water = lake()
  const course = new THREE.Group()
  scene.add(range, water, course)

  function setRoute(route) {
    const path = roadPath(route)
    const width = route.halfWidth ?? (route.corners ? 2.7 : 1.94)
    const textures = new Set()
    course.traverse((obj) => {
      obj.geometry?.dispose()
      if (obj.material?.map) textures.add(obj.material.map)
      obj.material?.dispose()
    })
    textures.forEach((t) => t.dispose())
    course.clear()
    course.add(meadow(path, width), pavement(path, width, route.closed))
  }

  const center = new THREE.Vector3()
  let view = 'follow',
    angle,
    pitch,
    distance,
    heading
  function setView(name) {
    view = name
    ;({ angle, pitch, distance } = views[name])
    heading = undefined
    redraw()
  }
  setView(view)
  let lastPointer
  canvas.onpointerdown = (e) => {
    canvas.focus({ preventScroll: true })
    canvas.setPointerCapture(e.pointerId)
    lastPointer = [e.clientX, e.clientY]
  }
  canvas.onpointermove = (e) => {
    if (!canvas.hasPointerCapture(e.pointerId)) return
    angle -= (e.clientX - lastPointer[0]) * 0.008
    pitch = THREE.MathUtils.clamp(pitch + (e.clientY - lastPointer[1]) * 0.006, -0.04, 1.57)
    lastPointer = [e.clientX, e.clientY]
    redraw()
  }
  // A wheel gesture over an article should scroll the page until the reader
  // deliberately focuses the scene.
  canvas.onwheel = (e) => {
    if (document.activeElement !== canvas || e.ctrlKey || e.metaKey) return
    e.preventDefault()
    redraw()
    distance = THREE.MathUtils.clamp(distance * Math.exp(e.deltaY * 0.0009), 1.8, 18)
  }
  canvas.ondblclick = () => setView(view)

  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.setSize(w, h, false)
    camera.setViewOffset(w, h, 0, -0.04 * h, w, h)
    redraw()
  }
  resize()
  new ResizeObserver(resize).observe(canvas)
  function render(ride, dt) {
    bike.pose(ride)
    const theta = ride.heading
    if (heading == null) heading = theta
    heading += wrap(theta - heading) * (1 - Math.exp(-6 * dt))
    center.set(ride.x + Math.cos(theta) * 0.565, 0.52, -ride.y - Math.sin(theta) * 0.565)
    const azimuth = (view === 'top' ? 0 : heading) + angle
    const radius = distance * Math.max(0.88, 0.93 / camera.aspect)
    camera.position
      .set(Math.sin(azimuth) * Math.cos(pitch), Math.sin(pitch), Math.cos(azimuth) * Math.cos(pitch))
      .multiplyScalar(radius)
      .add(center)
    camera.position.y = Math.max(0.16, camera.position.y)
    camera.lookAt(center)
    range.position.set(camera.position.x, 0, camera.position.z)
    water.position.set(camera.position.x, 0, camera.position.z)
    sun.position.set(-2, 4.3, 2.4).add(center)
    sun.target.position.copy(center)
    renderer.render(scene, camera)
  }
  return { render, setRoute, setView }
}
