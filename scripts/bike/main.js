import { Ride, DT, WEIGHTS } from './ride.js'
import { circle, square, eight, hi } from './routes.js'
import { createScene } from './scene.js'
import { telemetry, routeMap, setupEditor } from './plots.js'

const demo = document.querySelector('#bicycle')
const $ = (selector) => demo.querySelector(selector)
const all = (selector) => demo.querySelectorAll(selector)
const ride = new Ride(circle)
const world = $('#world')
const chart = telemetry($('#signals'))
const map = routeMap($('#map'))
let dirty = true
const redraw = () => {
  dirty = true
}
const scene = createScene(world, redraw)
let paused = matchMedia('(prefers-reduced-motion: reduce)').matches
let view = 'follow'
let last = performance.now(),
  remainder = 0
let hasGL = !!scene

function closeMenus() {
  for (const menu of all('details')) menu.open = false
}
document.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('details')) closeMenus()
})
function iconButton(button, icon, label, shortcut = '') {
  button.querySelector('use').setAttribute('href', '#i-' + icon)
  button.setAttribute('aria-label', label)
  button.title = label + shortcut
}
function checkButton(button, checked) {
  button.setAttribute('aria-pressed', checked)
  if (checked && !button.querySelector('svg')) {
    button.insertAdjacentHTML('beforeend', '<svg><use href="#i-check"/></svg>')
  } else if (!checked) {
    button.querySelector('svg')?.remove()
  }
}

function playback() {
  const done = ride.status !== 'riding'
  const stopped = paused || done
  iconButton($('#play'), stopped ? 'play' : 'pause', stopped ? 'Play' : 'Pause', ' (Space)')
  $('#nudge').disabled = done
  $('#result').hidden = !done
  $('#result strong').textContent = ride.status === 'fallen' ? 'Bike fell' : 'Route complete'
}
function restart(route = ride.route) {
  if (route !== ride.route) scene?.setRoute(route)
  ride.reset(route)
  chart.clear()
  map.clear()
  chart.sample(ride)
  map.sample(ride)
  if (view !== 'map') scene?.setView(view)
  remainder = 0
  last = performance.now()
  playback()
}
function togglePlay() {
  if (ride.status !== 'riding') {
    paused = false
    restart()
  } else {
    paused = !paused
    last = performance.now()
    playback()
  }
}
function nudge(direction) {
  if (ride.status !== 'riding') return
  ride.push(direction)
  if (paused) togglePlay()
}
$('#play').onclick = togglePlay
$('#restart').onclick = $('#again').onclick = () => restart()
$('#nudge').onclick = () => nudge(1)
$('#draw').onclick = () => {
  closeMenus()
  $('#editor').showModal()
}
for (const dialog of all('dialog')) {
  dialog.onclick = (e) => {
    if (e.target !== dialog) return
    const { left, right, top, bottom } = dialog.getBoundingClientRect()
    if (e.clientX < left || e.clientX > right || e.clientY < top || e.clientY > bottom) dialog.close()
  }
}

function selectRoute(route) {
  closeMenus()
  $('#route-name').textContent = route.name
  for (const button of all('#routes [data-route]')) checkButton(button, button.dataset.route === route.name)
  restart(route)
}
for (const route of [circle, eight, square, hi]) {
  const button = document.createElement('button')
  button.textContent = button.dataset.route = route.name
  button.onclick = () => selectRoute(route)
  $('#routes').insertBefore(button, $('#draw'))
}
setupEditor($('#editor'), selectRoute)

function setView(name) {
  redraw()
  view = hasGL ? name : 'map'
  closeMenus()
  world.hidden = view === 'map'
  $('#map').hidden = !world.hidden
  $('#fallback').hidden = hasGL
  for (const button of all('[data-view]')) {
    const selected = button.dataset.view === view
    checkButton(button, selected)
    if (selected) $('#camera-name').textContent = button.textContent
    button.disabled = !hasGL && button.dataset.view !== 'map'
  }
  if (!world.hidden) scene.setView(view)
}
for (const button of all('[data-view]')) button.onclick = () => setView(button.dataset.view)
world.addEventListener('webglcontextlost', () => {
  hasGL = false
  setView('map')
})
world.addEventListener('webglcontextrestored', () => {
  hasGL = true
  setView('follow')
})

function configureSlider(input, value, onValue, format) {
  input.value = value
  input.oninput = () => {
    const n = input.valueAsNumber
    input.style.setProperty('--value', (100 * (n - input.min)) / (input.max - input.min) + '%')
    input.previousElementSibling.value = format(n)
    onValue(n)
  }
  input.oninput()
}
configureSlider(
  $('#speed'),
  ride.speed,
  (n) => (ride.targetSpeed = n),
  (n) => n.toFixed(1) + ' m/s',
)
function resetWeights() {
  WEIGHTS.forEach((value, i) => {
    configureSlider(
      $('#c' + (i + 1)),
      value,
      (n) => {
        ride.weights[i] = n
      },
      (n) => n.toFixed(4),
    )
  })
}
$('#defaults').onclick = () => {
  resetWeights()
  restart()
}
resetWeights()
$('#enabled').onchange = () => {
  ride.enabled = $('#enabled').checked
  $('#weights').hidden = !ride.enabled
  $('#disabled-note').hidden = ride.enabled
  restart()
}

demo.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeMenus()
  if (e.altKey || e.ctrlKey || e.metaKey || e.repeat || $('dialog[open]')) return
  if (e.target.matches('input') || (e.key === ' ' && e.target.matches('summary,button'))) return
  if (e.key === ' ') {
    e.preventDefault()
    togglePlay()
  }
  if (e.key.toLowerCase() === 'r') restart()
  if (e.key === 'ArrowLeft') nudge(-1)
  if (e.key === 'ArrowRight') nudge(1)
})

// A paused simulation only needs frames for UI, camera, and layout changes.
for (const event of ['click', 'keydown', 'input', 'resize', 'close']) {
  window.addEventListener(event, redraw, true)
}
document.fonts.ready.then(redraw)
let visible = true
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting
  last = performance.now()
  redraw()
}).observe(demo)
function loop(now) {
  requestAnimationFrame(loop)
  if (!visible) return
  const dt = Math.max(0, Math.min((now - last) / 1000, 0.25))
  last = now
  const moving = !paused && ride.status === 'riding' && !$('dialog[open]')
  if (!moving && !dirty) return
  dirty = false
  if (moving) {
    remainder += dt
    while (remainder >= DT) {
      ride.step()
      remainder -= DT
      if (ride.steps % 20 === 0) {
        chart.sample(ride)
        map.sample(ride)
      }
      if (ride.status !== 'riding') {
        playback()
        break
      }
    }
  }
  if (view === 'map') map.draw(ride)
  else scene.render(ride, dt)
  chart.draw(ride)
}
scene?.setRoute(circle)
selectRoute(circle)
setView('follow')
requestAnimationFrame(loop)
