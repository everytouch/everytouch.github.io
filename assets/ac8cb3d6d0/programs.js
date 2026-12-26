// The programs of the Physics Lab's code page. They are checked against the lab itself in test/python.test.mjs.
const AIMED = `x, y, z = -4, 0, 0.11
vx = speed * cos(radians(up)) * sin(radians(right))
vy = speed * cos(radians(up)) * cos(radians(right))
vz = speed * sin(radians(up))`,
  AXES = `# x is meters to the right, y is meters toward the goal,
# and z is the height. The goal line is at y = 23.`;
export const PROGRAMS = {
  kick: {
    name: 'Full free kick',
    try: 'Try spin = -8, then spin = 0. For the Moon, set g to 1.62 and rho to 0.',
    code: `# "Bend it" from the free kick page, all three forces.
${AXES}
from math import *

speed = 26        # m/s
up = 17           # degrees above the grass
right = 27.9      # degrees to the right
spin = 8          # turns a second, -8 bends it right

g = 9.8           # gravity, m/s²
m = 0.424         # the ball, kg
A = 0.0373        # the area it shows the air, m²
rho = 1.2         # air, kg/m³
CD = 0.22         # drag number

def lift(spin):
    size = 0.35 * (1 - exp(-abs(spin) / 4.3))
    return size if spin > 0 else -size

CL = lift(spin)
${AIMED}

t = 0
dt = 0.002        # one small step, in seconds
while y < 23 and z > 0.1:
    v = sqrt(vx**2 + vy**2 + vz**2)
    k = 0.5 * rho * A * v / m

    # F = ma, so every force becomes an acceleration.
    ax = -k * CD * vx - k * CL * vy    # drag, Magnus
    ay = -k * CD * vy + k * CL * vx    # drag, Magnus
    az = -k * CD * vz - g              # drag, gravity

    vx, vy, vz = vx + ax*dt, vy + ay*dt, vz + az*dt
    x, y, z = x + vx*dt, y + vy*dt, z + vz*dt
    t = t + dt
    ball(x, y, z, t)

print("Speed at the end:", round(v * 3.6), "km/h")
`,
  },
  gravity: {
    name: 'Gravity only',
    try: 'Find an angle that brings the ball under the bar. Then make dt 0.1 and watch the two answers move apart.',
    code: `# A kick with no air. Gravity is the only force.
${AXES}
from math import *

speed = 26        # m/s
up = 17           # degrees above the grass
right = 9.9       # degrees to the right

g = 9.8           # gravity, m/s²
${AIMED}

t = 0
dt = 0.01         # one step, in seconds
while y < 23 and z > 0.1:
    vz = vz - g * dt
    x = x + vx * dt
    y = y + vy * dt
    z = z + vz * dt
    t = t + dt
    ball(x, y, z, t)

# The formula from class should give the same height.
start = speed * sin(radians(up))
h = 0.11 + start * t - g * t**2 / 2
print("Step by step:", round(z, 2), "m high")
print("By formula:  ", round(h, 2), "m high")
`,
  },
  drag: {
    name: 'Gravity and drag',
    try: 'Set rho to 0.84, the air of La Paz, 3,582 m up. Then set it to 0.',
    code: `# The same kick through air, without any spin.
${AXES}
from math import *

speed = 26        # m/s
up = 17           # degrees above the grass
right = 9.9       # degrees to the right

g = 9.8           # gravity, m/s²
m = 0.424         # the ball, kg
A = 0.0373        # the area it shows the air, m²
rho = 1.2         # air, kg/m³
CD = 0.22         # drag number
${AIMED}

t = 0
dt = 0.002        # one small step, in seconds
while y < 23 and z > 0.1:
    v = sqrt(vx**2 + vy**2 + vz**2)
    drag = 0.5 * rho * CD * A * v**2    # newtons
    a = drag / m                        # F = ma

    # Drag points against the motion.
    vx = vx - a * vx/v * dt
    vy = vy - a * vy/v * dt
    vz = vz - a * vz/v * dt - g * dt

    x, y, z = x + vx*dt, y + vy*dt, z + vz*dt
    t = t + dt
    ball(x, y, z, t)

print("Drag at the end:", round(drag, 1), "N")
print("Weight:", round(m * g, 1), "N")
`,
  },
  sprint: {
    name: 'A sprint',
    try: 'Make tau 1, a much harder push at the start. How many meters does that win?',
    code: `# Leroy Sané's fastest sprint in the tracked games,
# from one rule: the faster you go, the less you push.
top = 10.4        # m/s, where the speed levels off
tau = 1.85        # seconds, how slowly it gets there

t = 0
x = 0
v = 1.7           # m/s. The clock starts at 6 km/h.
dt = 0.01

while t < 5.36:
    a = (top - v) / tau
    v = v + a * dt
    x = x + v * dt
    t = t + dt
    plot(t, v * 3.6, "speed in km/h")

print("Speed:", round(v * 3.6, 1), "km/h")
print("Distance:", round(x, 1), "m")
`,
  },
  own: {
    name: 'Your own',
    try: 'Anything goes: a bounce, a penalty, a planet.',
    code: `# ball(x, y, z, t) puts the ball somewhere at time t.
# plot(a, b) adds a point to a graph.
# print(...) writes a line under the picture.
from math import *

for i in range(150):
    t = i / 50
    plot(t, abs(cos(4 * t)) * exp(-t / 2))
`,
  },
};
