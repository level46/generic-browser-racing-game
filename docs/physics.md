# Generic Browser Racing Game: how inputs, physics and outputs are calculated

This is the calculation reference: every step from a key press to the new position of the car, and from there to the lap time, display, picture and sound, with the formulas and constants. The [README](../README.md) says what the game is and where to change things.

File names are relative to `src/`. Where text and code differ, the code is right.

1. [From input to output](#1-from-input-to-output)
2. [Conventions and state](#2-conventions-and-state)
3. [Inputs: from the device to a number](#3-inputs-from-the-device-to-a-number)
4. [Driving help: what changes the input](#4-driving-help-what-changes-the-input)
5. [The road under the car](#5-the-road-under-the-car)
6. [Figures worked out once per car](#6-figures-worked-out-once-per-car)
7. [One physics step](#7-one-physics-step)
8. [Motorcycles](#8-motorcycles)
9. [Jumps, verges, walls and contact](#9-jumps-verges-walls-and-contact)
10. [Damage](#10-damage)
11. [Setup](#11-setup)
12. [Weather, tyres and fuel](#12-weather-tyres-and-fuel)
13. [The ideal speed](#13-the-ideal-speed)
14. [Computer drivers and traffic](#14-computer-drivers-and-traffic)
15. [Outputs](#15-outputs)
16. [Worked example](#16-worked-example)
17. [What is physics and what is tuning](#17-what-is-physics-and-what-is-tuning)

## 1. From input to output

```
keys, touch, tilt, controller
        │  Input.poll                once per picture
        ▼
{ steer −1…1, throttle 0…1, brake 0…1, handbrake 0/1, gear −1/0/+1 }
        │  Race.step: driving help   240 times a second
        ▼
the same five values, changed
        │  Car.step                  240 times a second
        ▼
state of the car: x, z, th, u, v, r, gear, rpm, skid, damage …
        │
        ├─ Race: laps, sectors, positions, gaps
        ├─ display, camera, pose of the model, tyre smoke and marks
        ├─ engine, tyres, wind, controller rumble
        └─ replay and ghost
```

A computer driver enters at the third line: it produces the same five values itself.

| What | How often | Where |
|---|---|---|
| Reading the controls, display of speed, gear and revs, picture | every picture | `advance` in `main.js` |
| Physics, driving help, contact, time | 240 Hz (`DT` = 1/240 s) | `Race.step` |
| Cars on *Four wheels* ([7.10](#710-four-wheels)) and with *Full physics* ([7.12](#712-full-physics)): the physics alone | 480 Hz, two half steps | `Car.step` |
| The wheels of *Full physics* | 1920 Hz | `rig` |
| Autopilot | 120 Hz | `Race.step` |
| Rivals | 60 Hz | `Race.step` |
| Slipstream, decisions of the traffic | 30 Hz | `Race.step`, `Traffic.step` |
| Replay | 20 Hz | `Tape.take` |
| Ghost; lists, gaps and map on the display | 10 Hz | `clockIt`, `hud` |
| Order of the race | 5 Hz | `Race.order` |
| Weather | 4 Hz | `Race.step` |

**Fixed steps.** `Race.update(dt)` adds the time of the picture to an account (at most 0.1 s) and takes physics steps from it for as long as there are 1/240 s left. A minute at Track 02 driven by the computer ends at the same place to the millimetre with 30, 60 and 120 pictures a second.

For the picture only, `ahead()` moves every car on by the time left over (`x += speed · rest`) and `back()` puts it back. Without this the cars would twitch.

## 2. Conventions and state

SI units throughout: metres, seconds, kilograms, radians, newtons, watts. `G` = 9.81.

| Sign | Positive means |
|---|---|
| World axes | `x` east, `z` south, `y` up |
| Heading `th`, yaw rate `r`, steering | to the right |
| `v`, sideways speed | to the right |
| `off`, distance from the centre line | to the **left** |
| Curvature `kap`, `lkap` | bend to the right |

What `Car` keeps between steps:

| Name | Meaning |
|---|---|
| `x`, `z`, `th` | Place and heading |
| `u`, `v`, `r` | Speed forwards and sideways in the car's own axes; yaw rate |
| `steer` | Angle of the front wheels (rad) |
| `ax`, `ay` | Smoothed acceleration, moves the load |
| `gripF`, `gripR` | Slip angles as the tyres feel them, delayed (section 7.5) |
| `gear`, `shift`, `rpm`, `spool` | Gear, time left in a gear change, revs, turbo pressure 0…1 |
| `i`, `s`, `along`, `off` | Nearest sample, metres along the lap, metres past the sample, distance from the centre line |
| `lap`, `dist` | Laps counted; distance driven, for the order |
| `bank`, `roll`, `arc` | Motorcycles: lean, rate of leaning, curvature ridden |
| `h`, `Y`, `vy` | Stages: height above the road, own height, vertical speed |
| `dmg`, `flat`, `fit` | Damage by part, air lost, how fast it can still be driven |

In the formulas below `clamp(x, a, b)` keeps x between a and b.

## 3. Inputs: from the device to a number

`Input.poll` in `input.js`. Everything ends as `steer` −1…1, `throttle` and `brake` 0…1.

### Keyboard

A key is on or off, so the value moves towards its target at a limited rate (per second):

| | Towards the key | Back |
|---|---|---|
| Steering, first half of the way | 4 | 5 |
| Steering, second half | 1.5 | 5 |
| Throttle | 7 | 12 |
| Brake | 5.5 | 14 |

In a car both steering rates towards the key are also multiplied by `1 − min(0.45, 0.006 · speed)`. Full steering takes 0.46 s at a standstill and 0.69 s at 200 km/h.

### Touch

```
steering   d = way of the thumb / 40 px, −1…1        steer = sign(d) · |d|^1.5
throttle   clamp(height / 54 px · 1.12, 0, 1) · min(1, 2 − 2k)
brake      min(1, 2k)          k = clamp((x + 22) / 44, 0, 1)
```

The brake is on the left, the throttle to its right. `x` is the distance in pixels from the seam between the two, counted towards the brake. Within 22 px on either side both are pressed. The pedals then run through the same rates as the keys.

### Tilting the phone

`tiltOf` works out from the sensor how far the right edge hangs below the left one, in degrees:

```
steer = sign(deg) · clamp((|deg| − 1.2) / (full − 1.2), 0, 1) ^ p
```

`full` is 20° (direct), 28° (normal) or 38° (gentle); `p` is 1.5 in cars and 1.15 on motorcycles. The value is smoothed at 30/s. It is used only if the sensor has reported within the last second.

### Controller

```
stick or half axis   a = clamp((raw − dead) / (0.96 − dead), 0, 1)        dead = 0.1 unless changed
steering             steer = sign(a) · |a| ^ (curve · √lively)            curve = 1.6 unless changed; 1: straight through
throttle, stick      a ^ gas                                              gas = 1.7 unless changed
throttle, trigger    a ^ (1 + (gas − 1) / 2)
brake                a
```

- `lively` (1 to 2.6) says how hard the car can corner right now against an ordinary one: `mu · grip · (G + 0.6 · u² · clA / m) / 16`. A formula car at speed therefore reacts more gently to the first half of the stick.
- With a softened throttle, a stick can rise by at most `9 / gas` per second.
- If one stick steers and works the pedals, a small push up or down while steering is not taken as throttle or brake.
- Buttons are on or off and get rates like the keys: steering `4.4 − min(2, 0.026 · speed)` out and 6 back, pedals as in the table above.

### Several devices at once

For steering, the later ones win: keys, then touch, then tilt (if no key is pressed), then a controller that is moved. For the pedals the greatest value counts.

## 4. Driving help: what changes the input

`Race.step` passes the player's input through these methods in this order. They work with `aids` 1 (some) or 2 (full); only `hill` also works without help. None of them acts while the autopilot drives. The setting *Only ABS and traction* (3) counts as 0 here and in every formula with `aids`; only the limits on brakes and drive (`Car.holds`) work as with some help.

| Order | Method | When |
|---|---|---|
| 1 | `hill` | Cars on stages |
| 2 | `calm` | Motorcycles with a controller |
| 3 | `ride` | Motorcycles; keys; cars that corner harder or have less wing than usual |
| 4 | `help` | Full help only, above 9 m/s |
| 5 | `slide` or `tuck` | While drifting; otherwise in cars on asphalt |
| 6 | `ease` | Motorcycles on soft ground |

On the grid and during repairs the input is then replaced by *brake pressed, no throttle*. The throttle still turns the engine (`input.rev`).

**`hill`**: softer steering for cars with much grip on narrow roads.

```
k     = clamp((lively − 1.02) / 0.14, 0, 1)
x     = steer · (1 − e · k · (1 − |steer|))          e = 0.2 / 0.42 / 0.42 for help none / some / full
steer follows x at 11 / max(0.05, k) per second
```

**`calm`**: the stick is smoothed twice at 14/s, and the motorcycle leans at most 2.4 rad/s.

**`ride`**: a hidden `Driver` works out how it would steer (`to`) along the line drawn on the road (`Race.way`): the track's own line on circuits and stages, the lane or the ideal line on public roads and town laps. The guard of full help at the edge of the road steers back to the same line. Its line is shifted sideways by what the player holds against it, by up to 4 m (2 m with a controller on a motorcycle).

```
steer = steer + (to − steer) · (share + (1 − share) · agree) · fade
```

| `share` | Some help | Full help |
|---|---|---|
| Motorcycle, stick | 0.50 | 0.70 |
| Motorcycle, keys (up to 35 % less on straights) | 0.50 | 0.80 |
| Car, keys | 0.40, up to 0.60 for very fast cars | 0.65 |
| Car, stick, tilt or touch | up to 0.35 | up to 0.45 |

For cars on a stick the share grows with `lively` from 1.08 to 1.58. Cars without big wings get at least 45 % of it (25 % in arcade). `agree` is up to 0.7 while a key is held the way the road goes: it then means "along with the bend", not full lock.

With keys, some help accepts a line of the player's own: 95 % of the way beside the line stays as it is (`HOLD`), with full help 60 %, so that leads back to the line. The 0.40 of a car rises to 0.60 while `lively` goes from 1.5 to 2.0 (`FIRM`): a formula car is too quick for keys with less. `node test/ideal.test.mjs own` measures how often the help steers against somebody beside the line.

**`help`**: brakes for bends and guards the edge.

```
target = min(ideal speed 0.06 s ahead, 0.13 s ahead) · fit · run · (1 − wide)       (looking 4 m further in both cases)
x      = u − target + slide
x > 0:   throttle · max(0, 1 − 0.5x)     brake = max(brake, min(1, 0.3x))
```

`wide` (up to 18 %) grows with the distance from the racing line, `slide` with a front slip angle above 0.11 rad. `x` > 2.5 m/s sets `sure`: stopping then comes before cornering (section 7.6). Near the edge of the road up to 75 % of the difference to the steering of the hidden driver is added.

**`tuck`**: with more than half steering at a front slip above 1.05 times the peak, the throttle goes away and up to 30 % brake is added. Only for cars with little downforce.

**`slide`**: mixes in 40 % (some) or 55 % (full) of the steering towards the road ahead, and takes away up to 60 % or 75 % of the throttle when the car runs wide.

**`ease`**: on grass the help may lean the motorcycle only to 60 % of the lean allowed there and brake to 35 % of the braking allowed. What the rider asks for is never reduced.

## 5. The road under the car

`Track` in `track.js` works these out once from `x`, `z`, `y` and `line`. Samples are about 3 m apart (`ds`).

```
heading     th[i]    = atan2(z[i+1] − z[i−1], x[i+1] − x[i−1])
normal      n[i]     = (dz, −dx) / length                    points left
curvature   kap[i]   = angle between (i−2 → i) and (i → i+2) / mean length of the two
slope[i]             = (y[i+1] − y[i−1]) / 2ds
crest[i]             = (slope[i+1] − slope[i−1]) / 2ds       negative on a crest, positive in a dip
```

`kap`, `slope` and `crest` are smoothed twice with a moving average. `lkap` and `lds` are curvature and spacing on the racing line instead of the centre line.

**Where is the car?** `locate` looks for the nearest sample among the eight before and after the last one. Then `off` is the distance along the normal and `along` the share of the way to the next cross-line, times `ds`. That share, not plain metres, is used because cross-lines lie closer together on the inside of a bend.

**Banking.** `tilt` is the tangent of the angle across the road, blended in over about 55 m on either side.

**Surface.** `surface(i, off)` gives 0 road, 1 kerb or edge, 2 grass, 3 gravel. It is looked up under the left and the right side at 85 % of the half width:

```
grip share      (grips[left] + grips[right]) / 2
rolling drag    (ROLL[left] + ROLL[right]) / 2       ROLL = 0.012, 0.02, 0.11, 0.42
```

The values of `grips` for asphalt, gravel and snow are in the table below; rain lowers them (section 12). In arcade each value moves 45 % closer to that of the road, and `ROLL` is halved.

| Road | On the road | Edge, kerb | Grass | Gravel trap | Slip angle taken as the limit | Extra rolling drag |
|---|---|---|---|---|---|---|
| Asphalt | 1.00 | 0.96 | 0.50 | 0.40 | 7° | 0 |
| Gravel | 0.70 | 0.68 | 0.46 | 0.40 | 12° | 0.012 |
| Snow | 0.52 | 0.50 | 0.30 | 0.30 | 11° | 0.015 |

**A player's car on soft ground** (`SOIL`, setting *Grass and gravel*). `mire` = share of the sides on grass or gravel · min(1, u / 30 m/s). The throttle is multiplied by 1 − slip · `mire`, and drag · `mire` is added to the rolling drag:

| Level | drag | slip |
|---|---|---|
| Harmless | – | – |
| Mild | 0.2 | 0.35 |
| Medium | 0.4 | 0.75 |
| Severe | 0.8 | 1 |

Rivals, the autopilot and motorcycles (they have `TURF`) are not affected.

**More than two lanes.** On motorways the road is wider on its right-hand side, by `rx` metres at each sample (`widen`); everywhere else `rx` is 0:

```
rx        = (lanes − 2) · 3.8                          blended in and out over 150 m
out(off)  = |off| − w/2 − (rx if off < 0)              metres beyond the edge, below 0: on the road
```

Surface, verge, driving help and computer drivers all measure the edge with `out`.

## 6. Figures worked out once per car

Input is the entry in `cars.js` (`spec`), replaced by `real.js` with *real* performance, multiplied by 1.14 grip in arcade, and changed by the setup.

```
L       = a + b                                    wheelbase
Iz      = 1.05 · m · a · b                         moment of inertia about the vertical
cap     = 1.03 · vmax                              here the power fades out
ratio_g = first · (cap / first) ^ ((g−1)/(n−1))^0.86          speed at the limiter in gear g of n
          top gear: 1.1 · cap, so that it runs free below the limiter
peak    = 0.125 / bite                             slip angle taken as the limit: 7.2° asphalt, 11.6° gravel, 10.9° snow
squash  = 0.6 · clA · vmax² / (m·G) + 0.6          how far the springs are pressed at top speed
```

Without a setup the downforce is split like the weight (`aeroF = b / L`), so its balance does not change with speed.

**Real performance.** `real()` sets mass, power (PS · 735.5), `mu`, `clA`, `cdA`, `vmax`, gears, shift time and driven axles. `launch` is scaled with the change in `mu`, except for the cars where it is set by hand (`PULL`). On Track 17, high up in the mountains, `thin()` multiplies `clA` and `cdA` by 0.72; engines without a turbo lose the same share of power, turbo engines a quarter of it, electric ones none.

**Rivals** get 5 % (Club) or 1.5 % (Pro) less power through `boost`.

## 7. One physics step

`Car.step(dt, input)` in `physics.js`. The model has one wheel per axle and three degrees of freedom: forwards, sideways, yaw. This section is for cars; [section 8](#8-motorcycles) says what differs on a motorcycle. Terms for damage are left out here and listed in [section 10](#10-damage).

### 7.1 Steering

The input is a share of the **useful** lock, the angle at which the front tyres give their most at this speed:

```
ay      = mu · grip · (G + 0.6 · clA · u² / m)
lockAt  = min(lock, (0.92 · L · ay / max(16, u²) + 0.8 · peak) · (1 − 0.12 · brake))       arcade: 0.22
target  = steer · lockAt + counter-steering while drifting
```

The first part is the angle the bend needs, the second the slip angle of the tyre. For the GT-01 this gives 16.6° at 50 km/h, 8.6° at 100, 6.6° at 200 and 6.3° at 280.

The wheel turns towards `target` at `clamp(1.9 − 0.032 · |u|, 0.85, 1.9)` rad/s, 15 % faster in arcade.

**Neutral cars** (`evenly`, player only): the lock is limited to what the present bend needs plus part of the peak slip angle. The rest is kept in `eased` and costs speed (7.7).

### 7.2 Gearbox and revs

```
f = u / ratio_gear                    share of the limiter speed
```

- Automatic: up at f > 0.985. Down when the next lower gear would run below 0.78, or 0.9 while braking. A change up interrupts the drive for `swap` seconds, down for 0.05 s.
- By hand: a gear is refused if it would run above 1.06. The change takes 0.07 s.
- `rpm` follows `max · clamp(f + 0.25 · wheelspin, idle/max, 1.02)` at 22/s. In first gear it is at least `0.25 + 0.3 · throttle`, as with a slipping clutch.

### 7.3 Engine

```
blow  = turbo share of the engine, 0…1
low   = 0.42 + 0.2 · blow
band  = low + (1 − low) · sin(90° · clamp((f − 0.2) / (0.68 − 0.1 · blow), 0, 1.12))          electric: 1
P     = 0.93 · power · boost · feed · band · fade · (1 − 0.16 · blow · max(0, throttle − spool))
fade  = clamp(51 − 50 · u / cap, 0, 1)                      full up to cap, nothing from 1.02 · cap
drive = throttle · min(P / max(u, 7), launch · m · G)
```

| f | 0.2 | 0.4 | 0.6 | 0.8 | 1.0 |
|---|---|---|---|---|---|
| `band`, naturally aspirated | 0.42 | 0.68 | 0.88 | 0.99 | 0.99 |
| `band`, turbo | 0.62 | 0.82 | 0.96 | 1.00 | 0.99 |

`spool` follows the throttle at `1.6 + 3f` per second and falls at 2.2. Engines with `lag` lose 0.34 instead of 0.16; arcade halves the loss. During a gear change and above f = 1.01 the power is 0. With the throttle closed above 5 m/s the engine brakes with `0.9 · m · f` newtons.

`feed` is 1, or 0.22 on an empty tank. A car with a `nitro` entry in `cars.js` gets a turbo button: more power and a higher top speed for a few seconds, then it has to fill up again. No car has one at the moment.

### 7.4 Loads

```
q     = 0.6 · u²                                           half the air density times speed squared
af0   = q · clA · aeroF           ar0 = q · clA · (1 − aeroF)
crest = clamp(crest[i] · u², −0.6 G, 1.1 G)
press = m · clamp(u² · lkap · sin(banking), 0, 1.4 G)
W     = m · (G + crest) + press
N     = W + af0 + ar0
shift = clamp(m · ax · h / L, ±0.3 · N)
Nf    = W · b/L + af0 − shift
Nr    = W · a/L + ar0 + shift                              each at least 8 % of N
```

`ax` is the acceleration of the last steps, smoothed at 14/s (about 0.07 s). It stands for the time the body takes to pitch.

**Scraping.** `deep = ((N − press) / (m·G) − 1) / squash − travel`. Above 0 the floor touches: `scrape = min(1, 3 · deep)` costs up to 10 % grip and adds up to 10 % drag. `travel` is 1.9 without a setup.

**Grip and the limits of each axle:**

```
mu_eff = mu · grip · worn · (grip share of the surface + kerb) · (1 − 0.1 · scrape)
F      = mu_eff · Nx · long                                lengthways
S      = mu_eff · Nx^(1−k) · Nx0^k · lat                   sideways;  Nx0: load without the shift
```

`k` is 0.55 in the simulation and 0.8 in arcade: only part of the load transfer changes the sideways grip. `long` and `lat` come from the setup.

### 7.5 Slip and sideways force

```
front   αf = steer − atan2(v + a · r, max(|u|, 4))
rear    αr =       − atan2(v − b · r, max(|u|, 4))
delay   grip_x += (α_x − grip_x) · min(1, dt · max(|u|, 4) / 0.45)
force   Y_x = S_x · sin(1.45 · atan(11 · bite · grip_x))
```

The delay means a tyre has to roll about 0.45 m before the force is there. The curve on asphalt:

| Slip angle | 1° | 2° | 3° | 4° | 6° | 7.2° | 9.8° | 15° | 20° | 30° |
|---|---|---|---|---|---|---|---|---|---|---|
| Share of the greatest force | 0.27 | 0.51 | 0.69 | 0.81 | 0.95 | 0.98 | 1.00 | 0.98 | 0.94 | 0.90 |

It falls only gently beyond the maximum, so a slide can be caught.

The handbrake leaves 45 % of the rear sideways force and brakes with 60 % of the rear grip. With *drifting* on, the throttle also takes away up to 20, 34 or 46 % of the rear hold in a bend.

### 7.6 Brakes, and sharing the grip

```
brake force  = 1.85 · brake · force · mu · (m·G + 0.6 · clA · u²)          mu of the car, dry; force: setup
front share  = clamp(Nf / (Nf + Nr) + 0.03 + 1.6 · (bias − 0.58), 0.4, 0.95)
```

The pedal thus asks for the same share of the dry grip in every car at every speed; the limit is reached at 1 / 1.85 = 54 %.

Drive goes to the rear with share `drive`, to the front with the rest. Each axle then has a wish X lengthways and a force Y sideways:

| | Within the limit | Beyond it |
|---|---|---|
| **With help** (ABS, traction control) | X and Y as they are | X = 0.98 · limit, Y stays |
| **Without help** | Y · √(1 − (X/F)²) | X = F · (0.94 − 0.1 k), Y · (0.72 − 0.3 k) |

```
limit with help = F · √(max(0.06, 1 − 0.96 · (Y/S)²))          cornering comes first
over            = min(1, |X| / F − 1)        k = min(1, 1.8 · over)
```

`over` becomes wheelspin (`spin`) or locking (`lockup`). One exception: with full help and far too much speed (`sure`), the front brakes get up to 62 % of the grip even if cornering suffers.

### 7.7 Resistance

```
drag  = 0.6 · cdA · (1 + 0.1 · scrape) · (1 − 0.38 · tow) · u²
roll  = (ROLL of the surface + roll of the road) · m · G
slope = m · G · slope · cos(angle between car and road)
eased = Yf · sin(eased lock) · (1 + brake)
```

`tow` is the slipstream: `1 − distance / 45` for a car 3 to 45 m ahead and within 1.8 m sideways. The drag falls by at most 35 % that way.

### 7.8 Sums and yaw moments

```
X = Xf · cos δ − Yf · sin δ + Xr − drag − roll − slope − eased
Y = Yf · cos δ + Xf · sin δ + Yr
M = a · (Yf · cos δ + Xf · sin δ) − b · Yr
```

On a banked road the share of the weight that pulls to the inside is added to X and Y.

Then come moments that are not tyre physics. All are multiplied by `Iz`, so the numbers are 1/s or 1/s². `ask = u · tan(steer) / L` is the yaw rate the front wheels ask for. `most = (mu_eff · N / m + |inward pull|) / max(8, u)` is the greatest yaw rate the tyres can sustain (the first and third row use at least 6 m/s instead of 8).

| Moment | Formula | Strength |
|---|---|---|
| Stability control | −c · (r − ask, limited to 1.05 · most) | c = 5.5 full help, 2.6 some, 1.3 none (there limited to mu·G/u). On loose ground 60 % of it with help |
| Own damping | −r · (0.5 + 0.3 · differential lock) | |
| Nose help | towards `ask` while the car turns less than that | Player only: 6 (arcade 8) · `blunt` |
| Neutral balance | 34 · (αf − αr), while the front slips more | Player only, classes with `neutral` |
| Rotation limit | −c · (\|r\| − 0.96 · most) | 13; without help in the simulation 8. On loose ground 40 % of it |
| Tail catch | −c · (\|αr\| − free) | c = 60 / 34 / 10 for help full / some / none; +26 in arcade |

`free` is how far the tail may step out: 0.75, 0.95 or 1.1 times the peak for full, some or no help, plus up to 0.22 for a neutral car. With *drifting* it is at least 0.30, 0.55 or 0.85 rad (17°, 32°, 49°). The handbrake weakens the rotation limit and the tail catch to 15 % for up to 0.9 s. Most terms fade in up to 12 m/s (43 km/h).

### 7.9 The new state

```
u  += (X/m + v · r) · dt
v  += (Y/m − u · r) · dt                     (u, v, r on the right: the old values)
r  +=  M / Iz · dt
th +=  r · dt
x  += (u · cos th − v · sin th) · dt         (with the new values)
z  += (u · sin th + v · cos th) · dt
```

Afterwards the car is located on the track again, laps are counted, and the barriers are checked. Below 1.5 m/s `v` and `r` are damped so that the car comes to rest.

**Standing and reverse.** The brake pressed at a standstill selects reverse, if it was released once since the start. The car then goes back at 3.2 m/s² times the brake, up to 8 m/s (29 km/h). A standing car stays put on a slope until the engine can pull it away.

**Tyre slip for smoke and sound:**

```
skid = clamp(max(|αf| / peak − 1, 1.1 · |αr| / peak − 1, spin, lockup), 0, 1)
```

**How exact is it?** The step is explicit Euler: forces from the old state, then one step forward. At 240 Hz a car ends 10 to 90 cm from the exact answer after a bend of 50 to 180 m, and the error halves whenever the steps are doubled. It is the same every time, so times and ghosts stay comparable.

### 7.10 Four wheels

The setting *Two axles* or *Four wheels* (`S.model`, `car.four`, `wheels.js`) is independent of arcade and simulation. *Four wheels* replaces the axles of 7.4 to 7.6 by four wheels. Everything else stays: steering, engine, the load on each axle, resistance, jumps, walls. Motorcycles never use it, they have a choice of their own (8.1). Such a car takes two steps of 1/480 s for every 1/240 s.

**Body roll.** The body leans after the sideways push of the tyres `p = Y / m`, as a weight on springs:

```
sway'' = 16² · (p − sway) − 2 · 0.7 · 16 · sway'
over   = m · h / track · (0.3 · p + 0.7 · sway)              load that moves to the outer wheels
front  = over · share         share: rear drive 0.6, all 0.54, front 0.5; + 0.06 · roll stiffness of the setup
```

If the inner wheel of an axle has nothing left to give (it is in the air), the rest moves across at the other axle.

**Each wheel** has a load `N`, half of its axle's plus or minus that, its own ground (asphalt, kerb, grass) and its own limits:

```
F = F_axle · N / N_axle · ground / mean ground · (1 − 0.065 · (N / half − 1))
S = S_axle · N / N_axle · ground / mean ground · (1 − 0.13 · (N / half − 1)) / (1 − 0.13 · most²)
```

The last factors are load sensitivity: a wheel that carries twice as much holds less than twice as much, so an axle that leans on one wheel loses grip. The divisor (`most`: load moved at the limit) gives the average back, so that lap times stay those measured against real ones. The rear tyres are 12 to 25 % stiffer and 3 to 4 % stronger than the front ones, by driven axle (`FOUR.back`), which is what keeps a real car straight.

- **Braking:** each wheel locks by itself, the unloaded inner one first; the others keep holding. With help each wheel has its own ABS.
- **Drive:** both wheels of an axle get half. Of what one cannot put down, 45 % (plus 35 % · differential lock) goes to the other.
- **Left against right:** unequal braking or drive turns the car: `M += (X_left − X_right) · track / 2`. Two wheels on grass pull it round under braking.

**Added moments.** Of the table in 7.8 only a share remains: 25 % without help, 45 % with some, 70 % with full help. The nose help stays whole while there is any help. Without help the tail of a powerful car comes round under full throttle in a slow bend, because the tyres say so.

**In arcade** (`FOUR.easy`) the same model is milder: 80 % of the added moments without help and all of them with it, 70 % of the load sensitivity, 30 % of the advantage of the rear tyres, and 15 % of the turning that comes from braking harder on one side. All of that turning would push a car wide that brakes in a bend: the loaded outer wheel brakes more than the inner one.

`node test/wheels.test.mjs` checks it with every car. Pulling the handbrake swings front-wheel drive cars out further than on two axles in the simulation, 25° to 31° instead of up to 24°.

Still simplified: the wheels have no rotation of their own (locking and spinning follow from the force asked for), the springs no travel, and pitch acts through the load alone. *Full physics* (7.12) computes all of that.

### 7.11 The physics by slider

*Physics sliders* in the menu and *Physics* in the pause (`laws.js`) changes figures of this chapter, each by -5 to 5 clicks; 0 is the game as it was made, and then nothing is computed differently. Each combination of *Handling* and *Physics model* has clicks of its own. They hold for every car of a race, not for motorcycles.

| Slider | What it changes | From … to |
|---|---|---|
| Grip | `mu` of the car, also for the ideal speed | 75 % … 125 % |
| Grip at the rear | `latR` | 90 % … 110 % |
| Tyre stiffness | `bite`; the peak moves the other way | 60 % … 140 % |
| Way until a tyre holds | the 0.45 m of 7.5 | 18 … 112 cm |
| Loss on the loaded wheel * | the 0.13 of 7.10 | 0 … 200 % |
| Stabilising forces | all added moments of 7.8 but the nose help | 0 … 200 % |
| Help into the bend | nose help and neutral balance (player only) | 0 … 200 % |
| Speed of the steering | the rate in 7.1 | 50 % … 150 % |
| Load shift, braking and throttle | how much of the shift counts sideways, 1 − `k` of 7.4 | 0 … 200 % |
| Load shift in bends * | `over` | 50 % … 150 % |
| Roll held by the front * | `share` | -15 … +15 points |
| Springs of the body * | the 16/s of the roll | 57 % … 176 % |
| Downforce, air resistance | `clA`, `cdA` | 50 … 150 %, 60 … 140 % |
| Differential lock * | the 45 % of 7.10 | -45 … +45 points |
| Pull of uneven brakes * | the moment left against right | 0 … 200 %; arcade 0 … 100 % of the real one, 15 % as made |

\* with four wheels and full physics. Autopilot, its practice laps, rivals and comparisons use the same figures. `node test/laws.test.mjs` drives every slider at both ends.

### 7.12 Full physics

The third model (`S.model = 'full'`, `car.full`, `rig.js`), for the simulation only; arcade uses *Four wheels* instead. It keeps the steering, the power curve, resistance, jumps and walls of this chapter and replaces the loads, the tyres and the drive line. 480 steps a second, the wheels in four parts of each (1920). Speeds of wheels and engine are those of the tread in m/s, inertia is what has to be moved there in kg. Constants: `RIG`.

**Springs.** Front and rear of the body move up and down by themselves (mass `m·b/L` and `m·a/L`), and the body leans as a whole:

```
corner = weight share + k · travel + c · speed + 9 · k · (travel beyond the stop) ± bar        never below 0
tyre   = corner ± 0.28 · roll through the linkages + 0.25 · dive through the linkages          never below 0
```

Springs follow from the weight (1.6 Hz road car, 2.1 rally, 2.9 racing) and are stiff enough that the downforce at top speed takes 45 mm. The bars are sized by how far a car leans at 1 g: 5° road, 3° rally, 0.6 to 1.7° racing, less the 28 % that goes through the linkages (ROAD-01 leans 2.9° in a fast bend); their share in front is 57, 54 or 58 % (rear, all, front driven) plus the setup. A wheel in the air carries nothing, and what it would have carried is missing until the body has moved. Kerbs lift a wheel by 14 mm, grass and gravel shake it.

**Slip of each wheel** comes from its own way over the road: speed of the car, yaw, its place, its angle (toe, 60 % of Ackermann). Both slips build up over a distance, 0.45 m sideways and 0.16 m lengthways, and share one curve:

```
r = √((1.5 · κ)² + α²)       D = sin(1.45 · atan(11 · stiffness · r)) / r
X = F · D · 1.5 · κ          Y = S · D · α
```

So a wheel that stands (`κ = −1`) hardly steers, and one that spins hardly holds the car. `F`, `S` have the load sensitivity of 7.10; sideways a leaning body costs a little (camber). Up to the limit a tyre also turns itself straight (trail 50 mm).

**Wheels and engine.** `mass · w' = drive − brake − X`, solved implicitly, because a wheel answers within a millisecond. The engine has its own revs and flywheel. A clutch joins it to the gearbox: it takes hold as the revs rise from idle, slips up to its limit and is open while changing gear, with the handbrake and on the grid. Whoever holds the revs there and lets go drops the clutch. The drive goes through a differential per axle that locks by 22 % of the pull (18 % more per unit of the setup) and one between the axles. The power is raised by what turning parts take, as the known performance contains it.

**Electronics.** With any help each wheel has ABS and traction control that hold it at 85 % of its best slip, less while it also has to hold the bend. Without help there is none.

**Added moments** (7.8): none without help, 30 % with some, 60 % with full help, as stability control. The nose help stays while there is help.

**Neutral without help** (`EVEN4`, `evened`, `balance` in `wheels.js`; *Four wheels* in the simulation, *Full physics*, *Full physics plus*). Cars with `neutral`, driven by a player without help on tarmac, have a chassis that does what stability control does for the others. The size of the rear tyres is worked out from the loads of a steady bend at the present speed:

```
rear = rear standard · cap(front) / cap(rear) · (1 + hold)        cap = 1 − sens · (load moved across / half the load of the axle)²
```

so both axles reach their limit together. `hold` is +0.05 with four wheels and −0.11 with full physics, where turned front wheels and the differential hold the nose back as well. The rear tyres are 1.1 times as stiff, the differential locks 0.1 N per kg without pull (else 0.25), a tyre keeps 90 % of what it would lose beyond its best slip, and the damping of the yaw (7.8) counts 0.7 and 1.0 of what two axles have without help. ABS and traction control stay off: wheels still lock and spin. The setup shifts the balance as before.

| Without help, every second car | Front slides more in a steady bend, in the middle of all cars and at most | Tail at full throttle in a bend, caught 0.2 s late, at most |
|---|---|---|
| Four wheels | 0.8 to 1.6°, 5.0° | 18° |
| Full physics | 0.7°, 4.9° | 18° |

`node test/even.test.mjs` measures it. Every class of cars has `neutral`, Formula too.

**Gearbox and limiter.** The driven wheels run ahead of the car, and the engine with them. So the automatic gearbox changes up when the *engine* reaches 0.985 of its limit, as long as the car itself does 0.86 of the speed for it (or it would change up because of mere wheelspin). Between 0.992 and 1.012 (`LIMIT` in `physics.js`) the limiter takes the power away step by step, and the revs stand still there; motorcycles in full physics have the same.

Checked with `node test/rig.test.mjs`: 40 cars; lap times within 2 % of two axles; ABS keeps every wheel at 0.9 of the road speed, without it they stand and the way from 100 km/h is 18 % longer. Without help and without the neutral chassis 33 of 40 cars spin under full throttle in a slow bend.

Still simplified: no weight of its own for wheel and hub, no roll-over (the lean ends at 12.6°), no tyre temperature (7.13 and 7.14 have them), brakes that always follow the weight, a clutch and downshifts worked by the car, wheels that do not visibly move in their arches.

### 7.13 Full physics plus

The fourth model (`S.model = 'plus'`, `car.heat`, `heat.js`): 7.12 and tyres and brakes with a warmth of their own. With the other models `car.heat` is empty and the factors below are exactly 1.

**What warms.** Each wheel rubs off `Q = |X · slip speed lengthways| + |Y · slip speed sideways|` (W), 2 to 16 kW on average over a lap. A tyre is made for its car: `P` is what it rubs off in an ordinary lap, a share of `mu · load · v` in a bend of 80 m (`SHARE`: 1.65 % formula, 2.9 % GT, 6.2 % GP 1930s; measured with the autopilot), more on driven axles. With `up` = best temperature − 22 °C of air, `x = Q / P` and `v` = speed against the one in that bend:

```
tread   T' = (0.8 · x · up − (T − K) − (0.35 + 0.65 · v) · (1 + 1.4 · wet) · (T − 22)) / 14 s
core    K' = (T − K − 0.2 · (0.4 + 0.6 · v) · (1 + 0.5 · wet) · (K − 22) + 0.14 · up · v · load) / 80 s
```

**What it does.** The grip goes by `(T + K) / 2` and its distance d from the best:

```
grip = 1 − cold · (1 − exp(−(d / 46)²))      too hot: the same with `hot`; the width is 46 to 55 °C
```

| Tyre | Classes | Best | Most lost cold, hot | Start of a race |
|---|---|---|---|---|
| `slick` | Formula, prototypes, GT, V8 touring | 90 °C | 15, 13 % | 59 °C |
| `race` | other touring cars, hill climb | 85 °C | 12, 12 % | 54 °C |
| `old` | up to the seventies, classic rally | 72 °C | 9, 10 % | 47 °C |
| `gravel` | rally | 62 °C | 6, 8 % | 42 °C |
| `road` | road cars, supercars | 58 °C | 6, 11 % | 40 °C |

Soft tyres warm up 10 % faster and work best 5 °C cooler, hard ones 8 % slower and 6 °C warmer. On a wet road the best is up to 30 °C lower. A flying start against the clock begins at 55 % of the way to the best, a stage at 35 %; new tyres from a stop come as at the start of a race.

**Pressure** follows the core: `p = (bar + 1) · ((K + 273) / (best + 273) − 1)` bar more or less than the setup, which is the pressure of a warm tyre. One bar less makes the tyre 35 % softer, costs grip by the square (at most 6 %) and warms it more.

**Brakes.** What a brake turns into warmth is its force times the turning speed of the wheel; a wheel that is locked warms its tyre and not its brake. With `m` = a quarter of the car, 1.2 of it in front and 0.8 behind:

```
B' = power / (store · m) − (still + wind · |u| · (1 + 0.5 · wet)) · (B − 22) · (1 + B / 900)
```

| Brakes | Classes | Bite from | Fade from, over | Most lost cold, faded | store J/(kg °C) | still, wind (1/s) | Start |
|---|---|---|---|---|---|---|---|
| `carbon` | Formula, prototypes, V8 touring, hill climb | 260 °C | 880, 300 °C | 30, 70 % | 10 | 0.006, 0.00042 | 300 °C |
| `steel` | GT, other touring cars, legends, rally | 120 °C | 620, 260 °C | 12, 75 % | 12 | 0.004, 0.0003 | 180 °C |
| `road` | all others | 40 °C | 420, 260 °C | 0, 80 % | 11 | 0.003, 0.00028 | 60 °C |
| `drum` | GP 1930s, 1950s | 40 °C | 380, 220 °C | 0, 80 % | 12 | 0.003, 0.0004 | 60 °C |

The 22 °C here and above are the standard; 7.14 says what other temperatures change. The factor multiplies the force of the pedal, not that of the handbrake. A full pedal asks for 1.85 times what the tyres hold, so the first loss only takes more pedal, and stopping gets longer once much has gone. A tyre change does not cool the brakes.

**Wear.** `h.scrub` multiplies the wear of 9: `1 + 0.25 · min(1, (d / width)²)` too cold, `1 + 1.2 · min(2, (d / width)²)` too hot, mean by load.

**Drivers.** `car.warm` is the mean grip by load, `car.eager = warm^(0.5 + 0.35 · share of downforce)` the speed rivals and autopilot take a bend with, as with worn tyres. Once the brakes have lost more than the pedal has in hand (`left · 1.6 < 1`), they go slower by the root of it.

Checked with `node test/heat.test.mjs`: all 40 cars; warm laps within 2.2 % of full physics, the first one slower; from 120 km/h GT-01 needs 34.5 m on warm tyres, 41.2 m on cold ones; twelve stops from 160 km/h straight after one another take ROAD-01 from 93 to 181 m, and 90 s of driving bring its brakes back. In ordinary laps no brake of the autopilot fades: on Track 07 the front ones of FORMULA-01 have 260 to 610 °C, of GT-01 220 to 380 °C, of ROAD-01 140 to 230 °C. The cost is that of full physics.

Still simplified: a tread with one temperature across its width, brakes that do not warm the tyre beside them or boil their fluid.

### 7.14 What else belongs to full physics plus

Each part hangs on something only this model gives the car (`car.sphere`, `car.dirt`, `car.cell`); without it the formulas of the other models are unchanged. `node test/plus.test.mjs` checks all of it.

**Temperature** (`Air` in `air.js`). The standard is 22 °C with the road 12 °C warmer. *Auto* follows the light, against the clock it is the standard; the slider sets 0 to 40 °C.

| Light | Air | Road against the air (dry) |
|---|---|---|
| Day | 22 °C | +12 °C |
| Evening | 17 °C | +4 °C |
| Night | 12 °C | −2 °C |

A soaking rain takes 6 °C from the air, and the road is then 1 °C below it. With `more` and `ground` the differences of air and road from what is usual on a day in this weather, the tread cools towards `22 + 0.35 · more + 0.65 · ground`, core and brakes towards `22 + more`. The density `dense = 295.15 / (273.15 + T)` multiplies downforce, drag and the pedal's share of downforce; the power goes with `dense^0.9`, with a turbocharger `dense^0.5`, electric cars excepted. Lap times count as best times only at the standard (`air.counts`). A lap of Track 07 at 0, 22 and 40 °C: ROAD-01 104.6, 104.2 and 105.1 s, GT-01 74.2, 74.6 and 75.6 s, FORMULA-03 52.8, 53.3 and 54.1 s.

**Dirty air** (`wakes`, `loss`, `fouled`). Behind another car, `d` metres back and `w` to the side:

```
wake   → (1 − (d − 2) / 58) · max(0, 1 − (w / 2.4)²)          2 to 60 m, follows within about 0.2 s
loss   = min(0.35, 0.07 · clA) · wake                          Formula 35 %, GT about 15 %, road cars nothing
front  = 1 − 1.15 · loss        rear = 1 − 0.85 · loss
```

The lower drag of 4 stays. Rivals and autopilot know it: a second speed profile with the lost downforce says how much slower each metre is in bends and braking zones (`car.dirt`), and they slow down by the share of the wake they are in. Not when two players drive against the clock, nor on the open road network.

**Hybrids** (`cell.js`, 4 cars). The engine has `power − motor · duty`, the motor adds up to `motor`. `duty` is what the motor gives on average (measured with the autopilot), so lap times stay where they were: within 0.7 % on Tracks 02, 07 and 12.

```
without the button    share = throttle · q²                    q: charge, 0 to 1
with it               share = throttle, until the battery is empty or the brake is above 0.4
q' = (hot · throttle · 0.85 − share · motor / 0.85) / store
braking               q' = min(take, 0.6 · force · v) · 0.85 / store; the brake discs get that much less
```

| Car | Motor | Store | Helps |
|---|---|---|---|
| FORMULA-03 | 170 kW | 4 MJ | fades from 288 to 346 km/h, not with the button |
| PROTOTYPE-03 | 160 kW | 3.5 MJ | from 191 km/h, with the button always |
| RALLY 4X4-03 | 100 kW | 3 MJ | always |
| SUPERCARS-02 | 162 kW | 20 MJ | always |

The figures are made up like the cars, in the range usual for each kind. Rivals and autopilot press the button in a slipstream or with someone 3 to 25 m behind.

**Wheels with a weight** (`HOP` in `rig.js`). Each wheel weighs `6 + 0.026 · mass` kg and stands on a tyre of `120 000 + 2.5 · spring` N/m. The ground has two waves (2.7 and 1.3 m): 1.1 mm on a race track, 2.5 mm on public roads, 6 mm on kerbs, 7 to 9 mm on grass, gravel and rally roads. The tyre pushes, it cannot pull: a wheel that flies has no load. The steps stay at 480 a second. On a kerb the load of a wheel swings about five times as much as on the road.

**Tipping over** (`tip.js`). Once the inner wheels carry nothing, the car turns about the outer ones, `heel` = angle, `I = 0.25 + (track / 2)² + h²`:

```
heel'' = (a · (h · cos + track / 2 · sin) − load / mass · (track / 2 · cos − h · sin)) / I
```

Tyres on a flat road slide before that. What trips a car: gravel (up to 1.4 g more against a slide faster than 6 m/s) and grass (0.7 g), a kerb hit sideways, a landing at an angle. On two wheels it can still come back; past the balance point it rolls on in a set motion (2 to 9 quarter turns by speed), slides at 0.62 g, lies for 1.3 s and is put back on the road. With *Damage* on it costs bodywork. Sideways at 94 km/h into gravel without help, 15 of 40 cars roll over; at 29 km/h none. With full help most are caught before.

Still simplified: the wind, tyres and brakes behind another car that get less cooling, height and weather of the place, and what a roof does to a barrier.

## 8. Motorcycles

The input asks for a share of the greatest lean, not for a steering angle:

```
g      = max(3, G + crest + press)
most   = atan(mu · grip · g / G · 0.975)                         0.99 without full help
curve  = min(G · tan(most) / u², 0.24)                           tightest bend: handlebars limit it at walking pace
want   = atan(curve · tan(steer · most) / tan(most) · u² / G)
```

The lean follows `want` with weight of its own (`LEAN` = 4.2, 9, 50): wished rate = 9 · difference, at most 4.2 rad/s and up to 30 % less at speed; the actual rate follows that at 50/s. The bend then follows from the lean:

```
arc = G · tan(bank) / u²            steer = atan(L · arc)
```

Differences in the step: a leaning tyre adds `tan(bank) · load` of sideways force at once, up to its limit. Load transfer goes up to 46 % of the weight instead of 30 %. A moment of `30 · (u · arc − r)` (6 without help) turns the machine into the bend. Wheelies and stoppies are only drawn. This is the model *Simple*, the standard; [8.1](#81-motorcycles-in-full-physics) is the other one.

**Soft ground** (`snake`, player only, above 5 m/s). `TURF` has a limit each for lean, brake, throttle and speed:

```
much   = √((bank/lean)² + (brake/brakeMax)² + (throttle/gasMax)² + (u/fast)²) − 1
upset += dt · (quick · min(2, much)  if much > 0,  else −0.5 on soft ground, −1.4 off it)
```

At `upset` = 1 the machine falls. Before that it snakes with up to 0.3 of the steering range at 10 rad/s.

| Level | Lean | Brake | Throttle | Speed | `quick` | Drag |
|---|---|---|---|---|---|---|
| Mild | 0.60 rad | 1.0 | 2.0 | 75 m/s | 1.4 | 0.06 |
| Medium | 0.42 rad | 0.7 | 1.4 | 50 m/s | 2.6 | 0.11 |
| Severe | 0.33 rad | 0.5 | 1.05 | 31 m/s | 4.0 | 0.17 |

**Falling** lasts 2.8 s. The rider is thrown off to the side with 1.2 to 2.8 m/s more, slows down at 8.5 m/s² or more, and stays inside the barriers.

### 8.1 Motorcycles in full physics

The other choice (`S.ride` = `'full'` or `'plus'`, `spec.moto`, `moto.js`), in the simulation only. Steering by leaning stays as above: counter-steering is done for the rider. Everything else gets a motion of its own. `ridden()` prepares a machine: its weight sits 12 % higher (`h`, the rider included), the clutch puts down 1.45 g.

**Leaning** takes effort. The fastest rate is `3.4 · nimble / (1 + (u / 62)²)` rad/s with `nimble = (250 / mass)^0.4 ·` a figure for the machine (SUPERBIKES-03 0.96, GP BIKES-01 1.1), it starts more slowly the faster it goes, and a third is left on one wheel. 45° of lean take 0.30 s at 72 km/h and 0.54 s at 234 km/h (SUPERBIKES-01); the simple model takes 0.25 s.

**Load** (`loads`). What braking and throttle move from wheel to wheel, `mass · a · h · cos(bank) / L`, goes over at 40 % at once, the rest with the fork: a spring of 15 rad/s, damping 0.7. It can be all of it. In *plus* the wheels also bounce on their tyres, as in 7.14.

**Wheels** (`tyres`, four parts a step) turn, spin and lock by themselves, with the tyre of 7.12 (`B` = 11, `C` = 1.45, slip lengthways counted 1.5 times). Sideways each tyre carries `load · tan(bank)`; the front one adds at most a tenth from its slip angle, because it turns into a slide by itself. A pulled lever asks for 1.22 times the braking that lifts the rear wheel, drum brakes (two-strokes) for 0.8, shared by load.

**A wheel comes up** (`balance`) once `X · h > load · L₁`, `L₁` = distance to the wheel that stays down, `I = 0.15 + L₁² + h²`:

```
loft'' = (X · (h · cos + L₁ · sin) − load · (L₁ · cos − h · sin)) / (mass · I)
```

| Falls without help | When | What the player reads |
|---|---|---|
| Over backwards | front wheel beyond 0.92 rad | Too much throttle: over backwards |
| Over the bars | rear wheel beyond 0.8 rad | Braked too hard: over the bars |
| Front | the front tyre lacks more than 12 % of the sideways force it needs, or slips 1.25 times its best, for a few tenths of a second | The front wheel slid away |
| Rear | more than 0.52 rad of slip angle | The rear wheel slid away |
| Highside | a rear wheel that spun bites again while it slides sideways faster than 3.4 m/s | Throttle shut in a slide: thrown off |

**Help.** Full help holds drive and braking at 95 % of what lifts a wheel and at what the tyre has left beside the lean: nothing lifts, slides or falls. Some help allows 105 % and a wheel up to about 7° in the air. Without help nothing holds back.

**Speeds** (`Track.profile`): braking at most 0.9 of what lifts the rear wheel, drive the same for the front, and slower where the line changes sides faster than the machine leans (`sways`).

***Plus*** adds the temperatures of 7.13 and 7.14 for two tyres and two brakes (carbon on GP bikes, steel on superbikes, drums on two-strokes) and the bouncing wheels. No dirty air, no battery.

Checked with `node test/moto.test.mjs`: all 7 machines; laps of Track 07 within 1.1 % of the simple model; races of twelve without a fall; the simulated rider with a controller comes round with full, some and no help.

Still simplified: no wobble of the bars, no gyroscopic moments of their own (they are in the slower leaning), a rider who does not move the weight about.

## 9. Jumps, verges, walls and contact

**Jumps** (`fly`, stages only). The car has its own height `Y` and vertical speed `vy`. On the road `vy = slope · u`. In every step gravity acts, plus downforce on cars not marked `rally`. If `Y` would be below the road, the car is on it; otherwise it flies. Above 10 cm there is no yaw moment, rolling resistance or slope, and only 2 % of the tyre load is left (it fades out over 13 cm). Landing speed = climb of the road − `vy`.

**Verge of a public road** (`verge`): beyond 0.3 m past the edge the car is turned and pushed back gently, at 4 m/s² plus 3/s times its outward speed.

**Soft limit** (`rough`): where no wall stands, speed is lost at 1 to 3.5 per second and the outward part at 5 to 35 per second.

**Hard hits** (`push`): barriers, house walls and trees use one impulse at the point of contact:

```
vn = closing speed at the point, rotation included
J  = −(1 + e) · vn / (1/m + (r×n)²/Iz)
Jt = clamp(−0.3 · m · vt, ± μ · J)                      friction along the surface
```

| Contact | e | μ simulation | μ arcade |
|---|---|---|---|
| Barrier, house | 0.12 | 0.22 | 0.05 |
| Tree (0.32 m) | 0.15 | 0.30 | 0.10 |

Only 70 % of the impulse goes into the rotation, which is limited to 4 rad/s. The barriers are tested with the four corners of the car.

**Two vehicles** (`collide`, `contact.js`) are boxes with corners rounded by up to 30 cm. `touching` finds the direction in which they overlap least and one or two points of contact. Then, in up to six rounds over these points, impulses are added until the vehicles no longer close in:

```
Jn = −(vn − e · v₀) / (1/m₁ + 1/m₂ + (r₁×n)²/I₁ + (r₂×n)²/I₂)       e = 0.06 + 0.2 · exp(−v₀ / 4)
Jt = −vt / (the same along the surface),  at most ± μ · Jn           μ = 0.28, arcade 0.14
```

`v₀` is the closing speed (m/s): a gentle knock springs back a little, a hard one hardly at all. Momentum is kept. A push in the middle moves a car on, one at a rear corner turns it. With full help the car resists turning as if its `Iz` were a third greater, in arcade 1.8 times as great. The rotation is limited to 6 rad/s. A motorcycle falls above 4.5 m/s closing speed (7 with full help, 8 in arcade).

## 10. Damage

`harm` gets the car's **own change of speed** Δv from the impulse, so the lighter car suffers more:

```
e = level · (Δv − 2.5)² / 200              level: 0 off, 0.4 light, 1 full;  nothing below 2.5 m/s
```

| Part | Gets | If hit |
|---|---|---|
| `front` / `rear` | e | at that end |
| `engine` | 0.2e front, 0.3e rear | at that end |
| `cool` | 1.3 · (e − 0.1) | in front, from e = 0.1 |
| `left` / `right` | e · (0.2 + 0.6 · how far out) | always |
| Tyre at that corner | 1.1e | near a corner |

Scraping along a wall faster than 8 m/s, and landings above 7.5 m/s (rally cars 11), damage the wheels as well. A tyre from 0.5 on loses the rest of its air by itself (+1/9 per second). A leaking radiator heats the engine: `0.011 · cool · (0.12 + 0.88 · throttle)` per second.

What it does in the step (each value 0…1, `air` = the part above 0.5, doubled):

| Quantity | Factor |
|---|---|
| Downforce front, rear | 1 − 0.6 · damage of that end |
| Drag | 1 + 0.1 · (front + rear) |
| Grip, both axles | 1 − 0.2 · max(left, right) |
| Grip of an axle with flat tyres | 1 − 0.27 · sum of `air` |
| Rolling drag | + 0.035 · sum of `air` |
| Pull to one side | 0.026 · (right − left) + 0.03 · (front right − front left, `air`) rad |
| Power | 1 − 0.5 · engine; from 0.45 on it misfires at certain places, where 15 % of the power is left |
| Gear change | longer from 0.4 on, up to 2.8 times |

`left`, `right` or `engine` at 1 ends the race. With light damage everything stops at 0.85. `fit = 1 − 0.12 · wheels − 0.07 · bodywork − 0.2 · min(1, flat)` tells the help and the computer drivers how fast bends can still be taken.

## 11. Setup

`tune` in `setup.js`. Below, n is the number of clicks divided by 5 (−1…1).

```
stiff = (springF + springR) / 2           roll = (0.6 · (barF − barR) + 0.4 · (springF − springR)) / 2
plat  = (1 − 0.05 · ride) · (1 + 0.015 · stiff)
clA front = clA · b/L · (1 + 0.28 · wingF) · plat          rear: a/L, wingR
cdA   = cdA · (1 + w · (0.03 · wingF + 0.10 · wingR) + 0.015 · ride)        w = 2.6 Formula, 1.7 Prototype, 1.6 Hill climb, 1.4 V8 touring, else 1
mech  = 1 − 0.024 · stiff · (bumps of the track − 0.25)
lat   = (1 − 0.006p − 0.014p²) · mech · (1 + 0.016c − 0.01c²) · (1 ∓ 0.05 · roll)       p pressure, c camber;  − front, + rear
long  = (1 − 0.006p − 0.014p²) · mech · (1 − 0.02c − 0.006c²)
bite  = 1 + 0.1p             kerb = −0.04 · stiff + 0.02 · min(0, ride)          travel = 1.9 + 0.8 · ride + 0.5 · stiff
vmax  = vmax · (1 + 0.125 · final)     bias = 0.58 + 0.06 · bias     brake force = 1 + 0.2 · brake
```

What the menu shows (`readout`):

```
top speed   min(∛(0.93 · power / (0.6 · cdA)), 1.03 · vmax)
downforce   0.6 · (200 km/h)² · clA / G, in kg
balance     sideways grip per share of the weight, front against rear, at 160 km/h, in %; above 0 the rear lets go first
```

Example, GT-01: standard 301 km/h, 415 kg, balance 0. Rear wing +5: 292 km/h, 480 kg, balance −4.4 (pushes wide).

## 12. Weather, tyres and fuel

**Weather** (`weather.js`, every 0.25 s):

```
rain  moves towards its target within 14 s from none to full
want  = 0.35 + 0.7 · rain, at most 1;  0 without rain
wet   rises by at most 1/24 per second and falls by at most 1/75
grip  = dry grip · (1 − (1 − soaked) · wet)              for each surface
```

Light rain is 0.4, heavy rain 1. *Changeable*: first change after 25 to 65 s, then rain for 60 to 150 s and dry spells of 80 to 170 s, longer in races with pit stops.

**Tyres** (`pits.js`, only with pit stops on):

```
wear per metre = 1 / life · (1 + 1.5 · skid) · k · scrub          k = 2.5 wet tyres on a dry road, 0.6 dry tyres in the wet, else 1
life           = min(share · race length, km of the compound)
grip           = compound · (a − b · wet) · max(0.6, 1 − 0.07 · min(1, w) − 0.35 · max(0, w − 1))
```

`w` is the wear, 1 at the end of the life. `worn` in the physics is this grip divided by what the weather has already taken from the road, so that rain is not counted twice.

**Fuel:** use per metre = 1 / range · (0.5 + 0.75 · throttle), with range at most 62 % of the race. The mass is `car + tank · fill`, and `Iz` follows it. An empty tank sets `feed` to 0.22.

**Without stops** (`Wear`) the same formulas count with one kind of tyre, whatever the weather:

```
life     = race length (at least 3 laps)          against the clock 10 laps
range    = 1.3 · race length                      against the clock 5.3 laps
grip     = 1 − 0.07 · min(1, w) − 0.05 · min(1, w − 1)      the last part only beyond w = 1
mass     = car + tank · fill                      against the clock car + carry · (fill − 1)
```

`carry` is what the class burns over five laps, at most over 25 km.

**Stopping** (`choose`): for every lap j on which the car could stop and every tyre, the lost seconds are added up: `0.45 · lap time · (1 − grip)` for each lap ahead, plus the time for the pit lane and the crew. The cheapest wins. Rivals and the hint to the player use the same sum. Standing time is the longest of tyres, fuel and repairs, plus 0.8 s.

## 13. The ideal speed

`Track.profile(spec, grip)` answers how fast one car can go at every sample of the racing line. With `df = 0.6 · clA / m`, `dr = 0.6 · cdA / m`, κ = |curvature| and `lean` = sine of the banking:

```
1  bend      v² = (mu + lean) · G / (κ · (1 − mu · lean) − mu · (df + crest))        at most vmax
             banked: also v² ≤ (2.4 · mu + lean) · G / (κ − mu · (df + crest))
2  room      a  = mu · N · √(1 − (sideways part / (mu · N))²)                        what is left of the friction circle
3  backwards v[i]²   ≤ v[i+1]² + 2 · (0.8 · room + dr · v² + G · slope) · ds
4  forwards  v[i+1]² ≤ v[i]²   + 2 · (min(room · traction, 0.93 · power / (m · max(8, v))) − dr · v² − 0.15 − G · slope) · ds
```

3 and 4 run twice round the lap. The time is the sum of `ds / v`.

`grip` differs with the purpose:

| For | Grip |
|---|---|
| Medals, autopilot | 1.00 |
| Rivals, starting order, `lapTime` | 0.965 |
| Driving help (`guide`) | 0.93, up to 0.035 less on narrow roads, 0.07 less on loose ground |

In rain a second profile for a soaked road is calculated and both are blended by `wet`.

Example, GT-01 at Track 02 on a dry road: 1:37.5, between 98 km/h in Turn 3 and 274 km/h.

## 14. Computer drivers and traffic

### `Driver.think`

**Steering** goes towards a point on the racing line (*pure pursuit*):

```
look  = 5 + 0.36 · u                 0.45 motorcycles (0.6 in full physics, where leaning takes time), 0.58 GP cars of the 1930s in full physics, 0.44 rally cars on circuits, 0.46 on loose stages
κ     = 2 · sin(angle to the point) / distance
need  = L · κ + 0.042 / bite · (share of the grip κ needs) + 0.13 · (κ · u − r)
steer = need / lockAt(u)
```

The angle is measured from where the car is going, not from where it points. The second term is the slip angle of the tyres, the third damps the rotation (0.28 instead of 0.13 for the GP cars of the 1930s in full physics, which otherwise sway when braked from high speed). A motorcycle turns κ into lean (`leanFor`).

**Speed:**

```
target   = ideal speed (2 m + 0.07 s ahead) · fit · run · (skill ± 0.006) · reductions off the line      0.14 s for cars without downforce
e        = target − u
throttle = clamp(0.35 + 0.6 · e, 0, 1), all of it above 1.5 m/s
brake    = clamp(−0.12 − 0.35 · e, 0, 1)
```

A slower car ahead lowers the target; the driver changes its lane by 2.6 m/s to the side with room. `skill` is 0.90 (Club), 0.955 (Pro) or 1.00 (Ace), up to 3.5 % less towards the last rival, a little chance added, 3 % less on public roads and asphalt stages, 6 % on loose ones and 4.5 % on motorcycles.

**Rivals on stages** are not simulated: `time = ideal time · (1.20 / 1.10 / 1.035) · (1 + up to 5.5 % by place) ± 0.6 %`, and each of the four parts ± 1.5 %.

### Autopilot

The `Coach` (`coach.js`) drives a copy of the car with 2 % less grip and keeps a factor for every 10 m of road. After a lap, the factor falls by 0.8 to 7 % where the car ran wide, slid or hit something, from there back to about `20 m + 1.5 s` before it. Elsewhere it rises by 3.5 % at first and less with each lap. It stays between 0.70 and 1.16. The driver uses `ideal speed · factor`. What was learned is kept as plain numbers until the page is reloaded, even from unfinished practice (`LEARNED` in `race.js`).

### Traffic on public roads

Every vehicle follows the *intelligent driver model* (`Traffic.think`):

```
gap  = 2.6 + u · T + u · Δu / (2 · √(a · b))          T = 1.35 s, a: pulling away, b = 2.4
acc  = a · (1 − (u / V)⁴ − (gap / distance)²)          between −7.5 and a
```

`V` is the speed limit times a personal factor (0.86 to 1.16), at most what gives 2.3 m/s² sideways in bends and the top speed of the vehicle. Vehicles exist from 420 m behind the player to 950 m ahead. If hit they slide on their tyres (`glide`): each axle holds 0.8 of its load, braking and sideways together, so a gentle knock straightens out, a hard one at one end spins the vehicle, and a lorry takes long to stop. Rails, bridge railings and walls hold all four corners (`hold`), which keeps long lorries on the road.

A motorcycle that is hit falls and scrapes along at 5.2 m/s². Its rider is thrown a little faster and to the side (`thrown`), slows at 8 m/s² on the ground (`tumble`), and gets up or stays there, as set. The others drive round them, over the other lane or the verge if nobody comes; of two who both wait, the one who came first goes. On these roads the autopilot is a `Chauffeur`: the same rules with shorter distances and up to 6 m/s² sideways in tight bends.

While the autopilot pulls out to pass somebody, it does not brake for them. It only drives no faster than to be past their side when it gets there: `speed of the other + (distance − 1.2) · 1.8 / width still to cross`. For somebody slower far ahead in the left lane of a motorway it brakes half as much again as the distance asks for, `0.25 + 0.75 · Δu² / (distance − 5)`, not harder.

The laps through towns use the same model, outside races. They have no signs in their data, so `townLimit` takes the houses within about 120 m along the road: 50 km/h where they stand, 80 km/h elsewhere. Places are counted on past the line, so the vehicles always lie around the first player, one per 190 m and direction at normal traffic. Lorries become vans, and nobody overtakes a moving vehicle over the other lane.

In a town with nobody about (`traffic: 'none'`) the autopilot depends on where it is told to drive. In the right-hand lane it is the same `Chauffeur`, with the limits as set. Along the ideal line it is the `Driver` of the circuits: a practised racing lap over the whole road, without limits. `Race.minds` says which of the two applies, and it can change while driving. Comparisons in a town are always racing laps (`traffic: 'off'`).

## 15. Outputs

### Time, laps, order

- The clock counts physics steps, so times have steps of 1/240 s (4 ms), shown with three decimals.
- A lap ends when `s` jumps from the end of the lap to its beginning. Sectors end at 1/3 and 2/3 of the samples; stages have splits at 1/4, 1/2 and 3/4.
- A lap does not count if the car was more than its half width + 1.4 m beside the road (circuits only) or if the autopilot had a hand in it.
- Order: by `dist`; whoever has finished, by time; whoever is out, last.
- Gap in seconds = difference in `dist` / max(12 m/s, mean speed of the two).
- Medals: 1.07, 1.13 and 1.22 times the ideal lap of this car on a dry road with grip 1.
- Best times are kept per track, car, weather, handling, physics model, and *equal or real*. Those driven with changed physics (7.11) are kept apart, the last 40 of them.

### Display

| Shown | Calculated |
|---|---|
| Speed | round(\|u\| · 3.6) |
| Gear | `R`, `N` on the grid, `D` with a single gear, else the number |
| Rev lights | round(18 · clamp((rpm / max − 0.3) / 0.68, 0, 1)); shift light above 96.5 % with manual gears |
| Pedals | `throttle` and `brake` after the driving help |
| Speed limit | From the track data; red from 10 km/h above |
| Fuel | Laps left = fill / use of the last lap |
| Pace notes | Grade by the tightest radius: under 17, 26, 42, 68, 115 m for 1 to 5, else 6 |

### Picture

- **Height:** a smooth curve through the heights of the samples + banking + height of the jump.
- **Body:** pitch = clamp(0.0011 · ax, −0.022, 0.016) · h/0.3, roll = clamp(−0.0016 · ay, ±0.045) · h/0.4. These are for the eye only and have no effect on the loads.
- **Camera behind the car:** it follows heading + half the drift angle at 7.5/s. The angle of view grows by `13° · (u / 95)^1.6`, in arcade by 20°.
- **Smoke** from `skid` > 0.35, **tyre marks** from 0.25 (always on loose ground), dust on grass and gravel, spray with `wet`, steam and smoke from damage.

### Sound

The physics hands over `rpm`, throttle, gear change, speed, damage and distance. `engine-worklet.js` turns the crankshaft by `rpm / 120` cycles a second and blends between calculated engine cycles at full and closed throttle. Up to four cars are heard.

| Sound | Volume or pitch |
|---|---|
| Other cars | volume 0.6 / (1 + (distance / 11)^1.5), up to 220 m; pitch 343 / (343 + closing speed) |
| Wind | 0.42 · (u / 90)² |
| Squeal, front and rear apart | grows with `skid` and the slip angle above 0.9 times the peak; softer for racing tyres |
| Ground | kerb, grass, gravel, scraping |
| Limiter | above 98.8 % of the revs: about 20 times a second the ignition gives 12 % less, after a second only 4 % |

### Rumble

Knocks and landings by their strength; continuously 0.22 on kerbs, 0.4 on grass and gravel, else `max(0.3 · skid, 0.4 · scrape)`.

### Replay and ghost

The replay stores 25 smooth and 11 stepped values per car 20 times a second, in full physics also the speed of each wheel, and draws curves between them that match position and speed at both ends. Nothing is simulated again. A ghost is one lap with ten places a second: `x` and `z` in centimetres, heading in thousandths. Its height is not stored: it comes from the road at the sample each place belongs to, found once from the first place to the last (`wayOf`). Nor is the lean of a motorcycle: `leaning` in `race.js` works it out as atan((turning rate · speed − what a banked bend does by itself) / g), the turning rate taken over half a second. It is within about 0.6° of the real lean on average, so ghosts stored earlier lean too.

## 16. Worked example

A GT car (equal cars), simulation, full help, dry and flat, in a steady right-hand bend at 150 km/h: steering 0.6, throttle 0.451.

Figures: m 1330 kg, 400 kW, `mu` 1.58, `clA` 2.2, `cdA` 1.06, a 1.404 m, b 1.103 m, h 0.42 m, so L = 2.507 m and Iz = 2163 kg m². Gears end at 90, 122, 157, 197, 246 and 334 km/h.

| Step | Calculation | Result |
|---|---|---|
| State before | | u 41.6 m/s, r 0.417 rad/s, radius 100 m, 4th gear |
| Steering | 0.6 · `lockAt` 7.12° | 4.27° |
| Engine | f = 0.760, band 0.978, P = 0.93 · 400 kW · 0.978 | 364 kW |
| Drive | 0.451 · 364 kW / 41.6 m/s | 3937 N, all at the rear |
| Weight | 1330 · 9.81 | 13047 N |
| Downforce | 0.6 · 41.6² · 2.2, split 44 : 56 | 1006 N front, 1280 N rear |
| Load shift | m · ax · h / L | 320 N to the rear |
| Loads | | 6427 N front, 8906 N rear |
| Sideways limits | mu · Nx^0.45 · Nx0^0.55 | 10430 N, 13792 N |
| Slip angles | | 8.2° front, 5.4° rear |
| Sideways forces | limit · curve | 10364 N (99 %), 12650 N (92 %) |
| Resistance | drag, rolling | 1101 N, 157 N |
| Lengthways | 3937 − 10364 · sin 4.27° − 1101 − 157 | 1907 N |
| Sideways | 10364 · cos 4.27° + 12650 | 22985 N = 1.76 g |
| Yaw moment | tyres 555 Nm, with stability terms | −1645 Nm |

The front works at its limit, the rear has some in hand: the car pushes slightly wide. The example was calculated separately from the formulas in section 7; the new `u`, `v` and `r` agree with `Car.step` in every digit.

## 17. What is physics and what is tuning

| Close to physics | Shaped for driving |
|---|---|
| Rigid body in the plane, forces and moments of both axles | Yaw moments of section 7.8 |
| Downforce and drag with the square of the speed | Only part of the load transfer counts sideways |
| Load transfer, crests, slopes, banking | One tyre curve for all cars; `peak` is a fixed number |
| Friction circle between cornering and braking | Steering as a share of the useful lock |
| Power divided by speed, revs from gear ratios | Shape of the power curve, the same for all engines |
| Impulses with mass, rotation and friction | At barriers only 70 % of the rotation, gentle verges |
| Lean and curvature of a motorcycle | Rate of leaning, the soft-ground model |

Not modelled: left and right wheels separately (except with [Four wheels](#710-four-wheels)), the rotation of the wheels and movement of the springs (except with [Full physics](#712-full-physics)), tyre temperature, dirty air, batteries of hybrids, wheels with a weight of their own and rolling over (except with [Full physics plus](#713-full-physics-plus)).
