// SI units, angles in radians. Positive heading/steering turns left.
// As in the original experiment, positive roll tips the bike to the right.
export const DT = 0.002
export const WHEEL_RADIUS = 0.34
export const WHEELBASE = 1
export const MAX_TORQUE = 130
export const WEIGHTS = [-0.0596, -0.1192, -0.0945]

const GRAVITY = 9.81
const HEIGHT = 0.82 // effective pendulum height
const OFFSET = 0.43 // center of mass ahead of the rear contact
const STEER_INERTIA = 0.05
const DAMPING = 1.2
const CENTERING = 0.35
const STEER_LIMIT = 0.95
const FALL_ANGLE = 1.15

export function oneNeuron(error, lean, leanRate, [c1, c2, c3] = WEIGHTS) {
  return MAX_TORQUE * Math.tanh(c1 * Math.sin(error) + c2 * lean + c3 * leanRate)
}

export function wrap(angle) {
  return Math.atan2(Math.sin(angle), Math.cos(angle))
}

export class Ride {
  constructor(route, speed = 3.5) {
    this.enabled = true
    this.weights = WEIGHTS.slice()
    this.targetSpeed = speed
    this.reset(route)
  }

  reset(route = this.route) {
    this.route = route
    const [[x, y], [x1, y1]] = route.points
    this.x = x
    this.y = y
    this.heading = route.heading ?? Math.atan2(y1 - y, x1 - x)
    this.speed = this.targetSpeed
    this.lean = 0.008 // small initial disturbance, also visible with zero torque
    this.leanRate = this.steer = this.steerRate = 0
    this.distance = this.frontDistance = this.steps = 0
    this.goal = 1
    this.laps = 0
    this.status = 'riding'
  }

  get error() {
    const [x, y] = this.route.points[this.goal]
    return wrap(Math.atan2(y - this.y, x - this.x) - this.heading)
  }

  get torque() {
    return this.enabled ? oneNeuron(this.error, this.lean, this.leanRate, this.weights) : 0
  }

  push(direction = 1) {
    this.leanRate += direction * 1.1
  }

  // The dynamics have no access to the course or to a desired pose.
  integrate(torque) {
    const acceleration = Math.max(-1, Math.min(1, (this.targetSpeed - this.speed) / DT))
    const curvature = Math.tan(this.steer) / WHEELBASE
    const yawRate = this.speed * curvature
    const yawAccel =
      acceleration * curvature + (this.speed * this.steerRate) / (WHEELBASE * Math.cos(this.steer) ** 2)
    const lateral = this.speed * yawRate + OFFSET * yawAccel
    const rollAccel = (GRAVITY * Math.sin(this.lean) + lateral * Math.cos(this.lean)) / HEIGHT
    const steerAccel = (torque - DAMPING * this.steerRate - CENTERING * this.steer) / STEER_INERTIA

    const travel = this.speed * DT
    this.distance += travel
    this.frontDistance += travel / Math.cos(this.steer)
    this.x += travel * Math.cos(this.heading)
    this.y += travel * Math.sin(this.heading)
    this.heading = wrap(this.heading + yawRate * DT)
    this.speed += acceleration * DT
    this.leanRate += rollAccel * DT
    this.lean += this.leanRate * DT
    this.steerRate += steerAccel * DT
    this.steer += this.steerRate * DT
    if (Math.abs(this.steer) > STEER_LIMIT) {
      this.steer = Math.sign(this.steer) * STEER_LIMIT
      this.steerRate = 0
    }
  }

  step() {
    if (this.status !== 'riding') return
    this.integrate(this.torque)
    this.steps++
    const { points, closed, lookAhead } = this.route
    const [x, y] = points[this.goal]
    const lastWaypoint = !closed && this.goal === points.length - 1
    const radius = lastWaypoint ? 1.8 : (lookAhead?.(this.speed) ?? Math.max(2.5, this.speed - 1))
    if (Math.abs(this.lean) >= FALL_ANGLE) {
      this.status = 'fallen'
    } else if (Math.hypot(x - this.x, y - this.y) < radius) {
      if (this.goal === 0) this.laps++
      if (lastWaypoint) this.status = 'finished'
      else this.goal = (this.goal + 1) % points.length
    }
  }
}
