# Generic Browser Racing Game

[![Tests](https://github.com/level46/generic-browser-racing-game/actions/workflows/tests.yml/badge.svg)](https://github.com/level46/generic-browser-racing-game/actions/workflows/tests.yml)

<img src="logo.svg" width="260" alt="Generic Browser Racing Game">

![Green and white formula car ahead of the field, grandstands behind](docs/marketing/img/hero.webp)

A racing game for the browser: cars and motorcycles, circuits, rally stages, a hill climb, old towns and country roads, drawn as in real life or like a comic.
Plain JavaScript modules and three.js. No build step, no account, no server: records and settings stay in the browser.

**All cars, drivers, sponsors and tracks are invented.** Any likeness to real ones is unintended. The tracks come from a generator (`tools/invent.py`), the sound of every engine is computed. If you want to drive on real roads, a tool makes tracks from OpenStreetMap: see [A track from the map](#a-track-from-the-map).

| | | |
|---|---|---|
| ![GT cars in a harbour street in the evening](docs/marketing/img/harbour.webp) | ![Rally car throwing up snow](docs/marketing/img/snow.webp) | ![Split screen with two touring cars](docs/marketing/img/duo.webp) |

**[About the game](https://level46.github.io/generic-browser-racing-game/)** · **[Play](https://level46.github.io/generic-browser-racing-game/play.html)**

## Start

```bash
npm start
```

Then open http://localhost:8010/play.html for the game, or http://localhost:8010 for the page about it. This needs Python 3; `npm` only calls `python3 serve.py`. Any other web server will do as well, for example GitHub Pages.

For a phone in the same Wi-Fi: `npm run phone` prints the address to open. While it runs, everyone in that Wi-Fi can open the game; stop it with Ctrl+C.

## What there is

- **Tracks**: 22 in nine groups, one of them drivable in both directions.

| Group | Tracks |
|---|---|
| Grand Prix | Track 01 (streets, at night), Track 02, Track 03 |
| Endurance | Track 04, Track 05, Track 06 (banked oval) |
| Sprint | Track 07, Track 08, Track 09 |
| Club | Track 10, Track 11 |
| Motorcycles | Track 12, Track 13 |
| Rally | Track 14 (gravel), Track 15 (snow), Track 16 (asphalt) |
| Hill climb | Track 17, Track 18 |
| Towns | Track 19, Track 20 |
| Special | Track 21 (a country road with traffic, both ways), Track 22 |

- **Cars**: 47 in 19 classes, from a moped to a formula car, among them prewar racers, saloons, rally cars and motorcycles. Inside a class they are about equally fast; *Real performance* gives each its own figures. They are called after their class: *GT-01*, *GT-02*. Tracks, turns, teams, drivers and sponsors only have numbers.
- **Modes**: race, time trial with ghost (the ghost of a motorcycle leans into the bends), rally stage with a co-driver, free drive in traffic, drifting, race weekend, championship, daily challenge, lessons, medals.
- **Traffic** on the country road and, if wanted, in the towns: cars, vans, lorries, buses, motorcycles and mopeds that keep their distance and brake for bends; how busy it is can be set.
- **Autopilot** at any moment, up to 50 times as fast. On a circuit it practises first. On the country road it keeps to the speed limits or, with *No speed limits*, overtakes whoever is slower when the other lane is free for long enough. *Autopilot and line* says whether it stays in the right-hand lane or takes the ideal line; the line drawn on the road is the same one, and the driving help steers along it too.
- **Comparison** of two setups or two cars: the autopilot drives the track with both, then one is watched with the other as its ghost, with lap, sectors and top speed side by side.
- **Drawing styles**: like in real life, which is what the game starts with, or drawn as manga or drift comic. It can be changed in the middle of a race; whoever has played before keeps the style they had.
- **Two players** on one screen, on computers.
- **Weather**: dry, light or heavy rain, changeable; day, evening, night. Tyres, fuel, pit stops, damage and car setup if wanted.
- **Handling**: arcade or simulation, with full or some driving help, only ABS and traction control (nothing touches the steering), or none. Damage and driving help follow arcade and simulation until you set them yourself; what you set stays, also after a reload.
- **Physics model**, chosen apart from the handling: *Two axles*, *Four wheels* that grip one by one, *Full physics* with wheels, engine, clutch and springs that move by themselves, or *Full physics plus* with tyres and brakes that get warm, air and road temperature, less downforce behind other cars, a battery with a *Boost* button for hybrids, bumps that shake the wheels, and cars that can roll over. The last two are for the simulation; arcade then drives on four wheels. Motorcycles have a choice of their own: *Simple*, *Full physics* (wheels lift, slide and lock, and without driving help too much throttle or brake throws you off) or *plus*.
- **Picture**: it can adapt to the device: with fewer points when it gets slow, and without shadows at once where fewer points do not help. On computers *Sharpness* says how many points there are at most, from balanced to every pixel of the screen. *Plants beside the road* can be switched off; trees always stay.
- **Physics sliders** for grip, tyres, load shift, hidden help, downforce and more, 10 on two axles and 16 on four wheels. Each combination of handling and model keeps its own. They hold for all cars but motorcycles; times driven with them are kept apart, without medals.
- Replay with several cameras, screenshots, and video: the best moments, or the whole drive from changing cameras.
- German or English, as the browser is set.

The co-driver speaks with the voice of the browser; where it has none, the notes are only shown.

## Controls

| | Keyboard | Controller |
|---|---|---|
| Steer | arrows, or . and - | right stick or pad |
| Throttle, brake | arrows, or A and Y (Z on an English keyboard) | left stick up, left trigger |
| Handbrake | Space | B |
| Gears up / down (manual) | E / Q | right / left shoulder |
| Camera | C | Y (Xbox) |
| Look back, while held | V | right trigger |
| Racing line | L | pad down |
| Back onto the road | R | View |
| Pause, sound | P or Esc, M | Menu, pad up |
| Screenshot | G | Share |

*Controls* in the menu assigns others. On a phone: brake and throttle under the left thumb, steering under the right one, or by tilting the phone.

## Files

| | |
|---|---|
| `index.html` | the page about the game, which opens first; its pictures are in `docs/marketing/img/` |
| `play.html`, `style.css`, `sw.js` | the game's page, and the service worker that keeps the game for playing without a connection |
| `src/main.js` | menu, loop, everything on the page |
| `src/cars.js`, `src/real.js`, `src/bikes.js` | the cars: classes, figures, engines, liveries |
| `src/tracks.js`, `data/` | the groups of the tracks; for each track its road, land and buildings (`.json`) and the ground seen from above (`.png`) |
| `src/physics.js`, `src/wheels.js`, `src/rig.js`, `src/heat.js`, `src/air.js`, `src/cell.js`, `src/tip.js`, `src/moto.js`, `src/laws.js`, `src/track.js` | the car on the road, 240 steps a second; the four wheels one by one; wheels, clutch, engine and springs of *Full physics*; warmth of tyres and brakes; temperature and dirty air; batteries of hybrids; rolling over; motorcycles in *Full physics*; the sliders of the physics |
| `src/race.js`, `src/driver.js`, `src/traffic.js` | races, computer drivers, traffic |
| `src/world.js`, `src/models.js` and others | the picture |
| `src/film.js`, `src/sky.js`, `src/matter.js`, `src/ground.js`, `src/flora.js`, `src/dust.js` | the realistic look: light, shadows, glow and haze; sky and times of day; materials such as gravel, grass and rock; land and roads made of them; trees and undergrowth; dust, smoke, spray and the beams of headlamps. All of it is made in code at the start, nothing is loaded |
| `src/manga.js` | the two drawn looks |
| `src/sound.js`, `src/engine-road.js` | the sound |
| `src/i18n.js` | the German texts, with the English one as the key |
| `tools/` | Python tools: `invent.py` makes the tracks, `osm.py` makes others from OpenStreetMap, `raceline.py` the racing lines, `make_font.py` the typeface, `make_logo.py` the logo and the icons |
| `docs/` | `physics.md`: how everything is calculated; `marketing/`: the pictures of the page about the game |
| `test/` | the tests |

[docs/physics.md](docs/physics.md) explains every formula from the key press to the new position of the car.

A change to a file only reaches players who have the game installed when the number in `CACHE` in `sw.js` changes (and with it `VERSION` in `src/main.js`, `--v` in `style.css` and in `play.html` both `data-v` and the address of `src/update.js`); a new file in `src/` belongs into the list there.

The `id` in `manifest.webmanifest` tells browsers which app this is, counted from the root of the address and not from this folder: if you host a copy under another name, put that name there, or two apps on one address count as the same.

### A new track

Add an entry to `TRACKS` in `tools/invent.py` (kind, seed, length, width, hills, woods, number of turns), then:

```bash
python3 tools/invent.py <id>
```

```bash
python3 tools/invent.py index
```

This needs `numpy`, `scipy` and `pillow`. Then put the id into a group in `src/tracks.js`. The same seed always gives the same track; another seed another one.

### A track from the map

`tools/osm.py` makes a track out of real roads, with the hills, houses, woods and water around them. It needs `numpy`, `scipy` and `pillow` as well, and a connection. For a first try:

```bash
cp tools/osm.example.json tools/osm.json
```

```bash
python3 tools/osm.py
```

After reloading the page the track is in the menu under *Real layouts*; that group only shows when there are such tracks. The example is a road round a large park.

`tools/osm.json` is your own list, git ignores it. Each entry has an id of small letters and digits, and:

| | |
|---|---|
| `name`, `place` | what the menu calls it, and one line about it |
| `kind` | `loop`: a lap on public roads. `stage`: from one place to another. `circuit`: a race track that is on the map |
| `via` | loop and stage: points the road goes through, `[latitude, longitude]`, in driving order. A right click on openstreetmap.org, *Show address*, gives them |
| `box`, `length` | circuit: the area as south, west, north, east, and the length of the lap in metres; of all possible laps the one closest to it is taken. For the other kinds `box` is only needed if the road leaves the area round the points |
| `start`, `dir` | circuit: where the line is, and `cw` or `ccw` |
| `width`, `run` | metres: the road, and the room beside it |
| `surface`, `wall` | stage: `asphalt`, `gravel` or `snow`; and `bank`, `rock`, `stone` or `snow` beside the road |
| `jumps`, `waves` | stage: `[latitude, longitude, metres high]` for each jump; small crests everywhere, 0 to 1 |
| `avoid` | loop and stage: kinds of road to keep off, as the map calls them. Usually `track`, `path`, `service` and `pedestrian`; a forest stage needs a list without `track` |
| `bridge` | circuit: `true` if the lap crosses over itself |
| `sea` | a point in the sea near a coast, for the water |
| `least`, `hairpins`, `smooth`, `steepest` | tightest bend in metres; radius for hairpins of a stage; how much the line is smoothed; steepest slope of a lap, .16 is 16 % |
| `turns`, `trees`, `verge`, `buildings`, `margin`, `treeline`, `skip`, `street`, `rural`, `dry` | the fine points, see `make` in `tools/osm.py` |

The tool takes no names from the map. The download stays in `tools/osm-raw/`; `--again` fetches it anew. To remove a track, delete its two files in `data/` and run `python3 tools/osm.py index`.

Before you publish a game with such tracks:

- Keep `data/OSM-LICENSE.txt` and the line with OpenStreetMap in the menu; the game adds both by itself.
- Names of circuits and events can be trademarks. Better think of your own.
- A track round your home shows where you live.

### A new car

One line in `src/cars.js`: class, id, year and engine, size, sound and the livery of the works team. For *Real performance* one more in `src/real.js`.

## Tests

```bash
npm test
```

runs all of them, several at a time, with Node 22 or newer; it takes a few minutes. `node test/all.mjs pits traffic` runs only those. Nothing has to be installed. On GitHub, every upload runs all of them, shared out over four machines (`.github/workflows/tests.yml`); the result is under *Actions*.

## Licences

- Generic Browser Racing Game: MIT, see [LICENSE](LICENSE).
- Tracks you make with `tools/osm.py` contain map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) and are under the [ODbL](https://opendatacommons.org/licenses/odbl/1-0/), not under MIT. The tool writes all credits into `data/OSM-LICENSE.txt`; keep that file with the tracks. None are included here.
- `vendor/three.*.js` is [three.js](https://threejs.org), MIT licence, © three.js authors; the text is in `vendor/LICENSE`.
