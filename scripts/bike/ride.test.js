import test from 'node:test'
import assert from 'node:assert/strict'
import { DT, Ride, oneNeuron, wrap } from './ride.js'
import { circle, square, eight, hi } from './routes.js'

function advance(ride, seconds) {
  for (let i = 0; i < Math.round(seconds / DT); i++) ride.step()
}

test('the single tanh unit uses the original gains and bounded heading error', () => {
  const torque = oneNeuron(1.4, -0.07, 0.2)
  const expected = 130 * Math.tanh(-0.0596 * Math.sin(1.4) + 0.1192 * 0.07 - 0.0945 * 0.2)
  assert.equal(torque, expected)
  assert.ok(Math.abs(oneNeuron(1.4 + 2 * Math.PI, -0.07, 0.2) - torque) < 1e-12)
  assert.equal(oneNeuron(0, 0, 5000), -130)
  assert.equal(oneNeuron(0, 0, -5000), 130)
  assert.ok(Math.abs(wrap(-2 * Math.PI + 0.1) - 0.1) < 1e-12)
})

test('a right turn starts by steering left, then leaning and turning right', () => {
  const ride = new Ride(circle)
  assert.ok(ride.error < 0 && ride.torque > 0)
  advance(ride, 0.1)
  assert.ok(ride.steer > 0 && ride.lean > 0.008)
  advance(ride, 0.6)
  assert.ok(ride.steer < 0 && ride.heading < 0)
})

test('zero torque leaves the bike on its original heading and it tips over', () => {
  const ride = new Ride(circle)
  ride.enabled = false
  ride.reset()
  advance(ride, 3)
  assert.equal(ride.status, 'fallen')
  assert.equal(ride.torque, 0)
  assert.equal(ride.heading, 0)
  assert.equal(ride.y, 0)
  assert.ok(Math.abs(ride.lean) >= 1.15)
  const distance = ride.distance
  advance(ride, 1)
  assert.equal(ride.distance, distance)
})

test('the default controller recovers from a push to either side', () => {
  for (const direction of [-1, 1]) {
    const ride = new Ride(circle)
    advance(ride, 4)
    ride.push(direction)
    assert.ok(ride.torque * direction < -10)
    advance(ride, 33)
    assert.equal(ride.status, 'riding')
    assert.equal(ride.laps, 1)
    assert.ok(Math.abs(Math.hypot(ride.x, ride.y + 18) - 18) < 1)
  }
})

test('reset retains the chosen settings, and a zero-weight controller also falls', () => {
  const ride = new Ride(square)
  ride.targetSpeed = 4.5
  advance(ride, 0.5)
  assert.ok(Math.abs(ride.speed - 4) < 1e-10)
  ride.weights = [0, 0, 0]
  ride.reset(circle)
  assert.equal(ride.distance, 0)
  assert.equal(ride.speed, 4.5)
  advance(ride, 2)
  assert.equal(ride.status, 'fallen')
})

for (const route of [circle, eight, square, hi]) {
  test(`${route.name} reaches the waypoints in order`, () => {
    for (const speed of [2.5, 3, 3.5, 4, 4.5]) {
      const ride = new Ride(route, speed)
      const expectedLaps = route.closed ? 2 : 0
      let reached = 0
      for (let i = 0; i < 240 / DT; i++) {
        const goal = ride.goal
        ride.step()
        if (goal !== ride.goal || ride.status === 'finished') reached++
        if (ride.status !== 'riding' || (route.closed && ride.laps === expectedLaps)) break
      }
      const detail = `${speed} m/s, target ${ride.goal}, t=${ride.steps * DT}`
      assert.equal(ride.status, route.closed ? 'riding' : 'finished', detail)
      assert.equal(ride.laps, expectedLaps, detail)
      assert.equal(
        reached,
        route.closed ? route.points.length * expectedLaps : route.points.length - 1,
        detail,
      )
      assert.ok(Number.isFinite(ride.lean) && Math.abs(ride.lean) < 1.15)
    }
  })
}

test('ten default laps stay within half a meter of the 18 m circle', () => {
  const ride = new Ride(circle)
  let maxError = 0
  for (let i = 0; i < 360 / DT && ride.laps < 10; i++) {
    ride.step()
    const radius = Math.hypot(ride.x, ride.y + 18)
    maxError = Math.max(maxError, Math.abs(radius - 18))
  }
  assert.equal(ride.laps, 10)
  assert.ok(maxError < 0.5, `radial error ${maxError} m`)
})
