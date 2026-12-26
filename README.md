# Sneaky Sneaky

**[sneakysneaky.win](https://sneakysneaky.win/)**

<p align="center">
  <img src="docs/gameplay.gif" width="100%" alt="Sneaky Sneaky gameplay: an all-black pacifist agent sneaking through comic-book HD-2D superyachts, midnight museums, and secret science labs with Ben-Day halftone lighting, crouching behind cover, knocking to distract guards, and completing procedurally generated spy missions.">
</p>

A weaponless, pacifist HD-2D comic-book stealth puzzle game for the browser, with proper
desktop controls and portrait + landscape phone controls.

No weapons, ever. You are a pacifist spy on a string of very silly
assignments: photograph it, decrypt it, rescue it, swap it, verify it. Sneak
past guards, crouch behind cover, crawl the ductwork, knock to distract and
put the occasional guard to sleep. If a guard gets a good enough look at you, the `!` pops and the mission is
over — one tap (or `R` / `Space`) and you're back at the start of the room.

Everything is procedural: rooms, guards, textures, characters, loot props and
sound. There are no downloaded assets.

## Infinite missions and venues

Every room rolls its own mission, target and address from the seed.

- **Missions** pair a verb with the target, in three pacifist categories:
  **Intel / Recon** (`PHOTOGRAPH`, `COPY`, `DECRYPT`, `SCAN`), **Recovery /
  Rescue** (`RETRIEVE`, `RESCUE`, `RECOVER`, `RETURN`) and **Tinker / Swap**
  (`SWAP`, `RECALIBRATE`, `VERIFY`, `INSPECT`). Objects lean towards jobs that
  suit them (you decrypt a floppy disk, you rescue a porcelain frog). The verb
  shows in the objective, on the action button and prompt, and in your case
  files. Recoveries leave with the object; intel and tinker jobs leave it on
  its pedestal. Mechanically it is always: sneak to the target, interact,
  reach the extraction pad.

- **Targets** are assembled from word banks as
  `[Owner] [Adjective] [Material] [Object] [(Tag)]`, for example *The
  Trustees' Overdue Toaster (Missing One Screw)* or *An Unclaimed Classified
  Carbon-Fibre Fire Hydrant (Slightly Haunted)*. Owners are theme-specific
  plus a universal pool. That is roughly 39 million names per theme.
- About 15% of rooms drop one of the 28 handcrafted **SIGNATURE** classics.
- Each target has a tagline, a serial (`FILE #492-K`) and a rarity
  (`CONTRABAND`, `RARE`, `ABSURD`, `SIGNATURE`).
- Each also has a `propSpec`, which `src/render/lootProps.js` turns into a
  smooth, cel-shaded, ink-outlined 3D prop: one of 34 base silhouettes, coloured by
  the material word (a *Brass* anything is brass), with optional glow
  (*Haunted*, *Mildly Radioactive*, *Neon*…), tilt, scale and a topper
  (ribbon, price tag, bow, evidence marker, or a halo on ABSURD drops).
- **Venues** are generated the same way: *M/Y Quiet Money VII · Tender
  Garage*, *Ledger Tower · Floor 97 (Executive Wing)*, *Sub-Level 22 ·
  Condemned Containment D*, *VR Simulation 0x9F · Ghost Protocol 07*.
- **Case Files** records every unique mission target with what you did to
  it, its venue, sector, rarity, serial and best rank. It filters by rarity, pages 48 at a time, and
  keeps the newest 500 unique items (signature pieces are never evicted).
- **Playable Case Files**: the Case Files grid opens with a catalog of 48
  fixed cases, 12 for each rarity (`SIGNATURE`, `ABSURD`, `RARE`,
  `CONTRABAND`), spread over all ten settings, all four layout styles and
  tiers 1 to 10. Every card shows the target, the assignment, the setting,
  layout and tier, an `OPEN` or `CLOSED · BEST S` stamp, and a **PLAY CASE**
  (or **REPLAY**) button that drops you straight into that exact room. Cases
  are filed under the difficulty chosen in Mission Setup. Each case is the
  natural loot roll of a stable seed (`src/core/caseCatalog.js`); cases you
  close out in the field are listed after the catalog.
- **Case Dossiers** sit at the top of Case Files: one dossier folder per
  game type (Tourist, Operative, Shadow, Ghost Master, Endless Run) with its
  rooms cleared, best-rank stamp, best streak, ghost runs and settings cleared
  out of 10. Click a folder to filter the list to the cases closed in that
  game type (`ALL MODES` brings back the full catalog); it combines with the rarity chips. The same summary
  (`3 cleared · Best S`) appears on the Endless Run button and on each
  difficulty chip in Mission Setup.

Difficulty never changes the prize: target and venue depend only on the seed
and theme.

## The cast

**The thief** is one fixed figure: an anonymous burglar in matte black from
mask to boots, with slate-blue comic rim light. No name, no face, no
customisation; pressing **START MISSION** goes straight in.

**Guards** are procedurally generated per room from five comic archetypes,
weighted by setting, each with randomised build, skin tone, hair, headwear,
eyewear, facial hair, scarf, badge, uniform colours and hand prop:

| Archetype | Look | Mostly found |
| --- | --- | --- |
| Heavy Enforcer | broad bruiser in an open coat with sharp lapels, shades, flashlight | yacht, bunker |
| Night Watchman | rumpled uniform, tilted peaked cap, steaming mug or keys, weary eyes | office, museum |
| Tech Specialist | visor helmet or headset, collar tubing, shoulder beacon, glowing scanner | lab, VR |
| Gala Security | tailored blazer, shirt and tie, coiled earpiece, slick hair or fedora | yacht, museum |
| Tactical Officer | long greatcoat with a popped collar, beret, epaulettes, stern brow | bunker |

The definitions live in `src/core/cast.js` and are unit tested.

## Art direction

A hyper-modern graphic novel in HD-2D: hand-inked 2D comic characters standing
in a smooth, lit 3D diorama.

- **Lettering** is real comic type, self-hosted and bundled by Vite with no
  external requests: Bangers for titles, buttons, bursts and the in-world
  onomatopoeia, Comic Neue for captions and small labels (both SIL OFL, via
  `@fontsource`).
- **Characters are 2D illustrations**, not 3D models. `src/render/sprites.js`
  poses a small skeleton (six-frame walk cycle, prowling crouch, sleeper hold,
  startled recoil, look-around, asleep on the floor), projects it from one of
  five view angles (front, 3/4, profile, 3/4 back, back; mirrored for the other
  side) and draws over it in Canvas2D: variable-weight ink, flat colour, a cel
  fold, creases at bent joints, shadow hatching, a bright rim-light stroke
  along the lit silhouette edge and Ben-Day dots. Nobody stands like a
  mannequin: idle poses carry weight on one leg with soft elbows and knees,
  and the thief stays coiled. Frames are drawn on demand at 512 px (thief) or
  384 px (guards) and cached.
- **Standees in 3D** (`src/render/character.js`): each character is a
  camera-facing plane that picks its view from the angle between its heading
  and the camera, leans back as the camera climbs, casts a real alpha-tested
  shadow and sits on a soft contact shadow. Behind scenery it shows as a flat
  silhouette.
- **Illustrated surroundings**: a moonlit sea with inked wave crests, a moon
  path and a harbour town with lighthouses (yacht); the city on every side and
  lit streets far below (office); a sub-level hall of glowing conduits,
  catwalks, stencilled sectors and floor mist (lab); twilight sand, dunes and
  canyon mesas (bunker); a colonnaded hall with moonlit windows, plus
  tapestries, rope stanchions round the prize and window-pane moonlight across
  the marble (museum); a glowing horizon and drifting holo-markers (VR).
- **The diorama** is smooth and modern: bevelled furniture, round rails and
  pods, arched doorways, cel-shaded materials, high-resolution painted
  textures with linear and anisotropic filtering. Nothing is pixelated.
- **Print finish** (`src/render/comicPass.js`), at native resolution: thin ink
  accents on strong edges, a rich colour grade, a rotated Ben-Day halftone
  screen in the shadow midtones, soft bloom and a gentle vignette.
  **Visual Style** in the pause menu: `Comic Print` (default) or `Clean Ink`.
- **Ten colour stories**: indigo sea and golden deck lamps on mahogany
  (yacht), twilight cobalt with cyan monitors and amber pools (office),
  slate-teal with mint pods and warm-white spots (lab), indigo dusk over
  sienna stone (bunker), plum and emerald marble under gold spots with crimson
  velvet (museum), navy void with electric cyan and magenta (VR), emerald
  baize and burgundy deco wainscot under amber chandeliers (casino), terracotta
  pavers and misty iron-framed glass in the rain (greenhouse), honey
  herringbone and cedar under icy moonlight and falling snow (alpine), glazed
  subway tile and a yellow platform stripe under sodium lamps (subway).
- **Torchlight and lettering**: each guard throws a soft pool of light whose
  halftone dots shrink away with distance, with no outline; `TAP! TAP!`, `SHHH...`, `ZZZ...`, `YOINK!` and the
  `?!` / `!!` bursts are drawn as hand-lettered stamps in the world.
- **Interface**: cream comic panels with ink borders and hard offset shadows,
  yellow caption boxes, a cover-style title ("ISSUE #1"), `BUSTED!!` and
  `CLEAN GETAWAY!` bursts. In play the HUD stays in the corners and the issue
  banner is a lower-third box that clears in about 1.8 s.

## Play

```bash
npm install
npm run dev        # http://localhost:5173
```

| Action | Desktop | Mobile | Gamepad |
| --- | --- | --- | --- |
| Move (camera-relative) | `WASD` / arrows | Left-half floating thumbstick (soft tilt = tiptoe, full = jog) | Left Stick (smooth analog) / D-Pad |
| Crouch | `C` toggle, `Shift` hold | **CROUCH** | `B` / `LB` toggle |
| Context action (choke / vent / grab / switch) | `E` / `Space` | **ACTION** (label changes to `CHOKE`, `VENT`, `GRAB`, `SWITCH`) | `A` |
| Knock distraction | `Q` / `F` | **KNOCK** | `X` |
| Orbit camera | Mouse drag, `J` / `L` | Drag the right side, pinch to zoom | Right Stick |
| Zoom | Scroll wheel | Pinch | — |
| Chase / Overhead Tactical camera | `V` | **CAM** | `Y` / `RB` |
| Retry room | `R` | Tap **RETRY** | `A` on Busted screen |
| Mute | `M` | Pause menu | Pause menu |
| Pause / Resume | `Esc` / `P` | Pause button | `Start` (`B` also resumes / backs out) |
| Menus & overlays | Mouse / `Tab` + `Enter` | Tap | D-Pad / Left Stick Up & Down + `A` |

### How it works

- **Guards see the room, not a cone.** Their torchlight shows where they are
  looking, but there is no safe line to stand just outside of: a standing
  thief is noticed right across a room (about 18 m, walls permitting), a
  crouching one from about 11 m. Walking guards sweep their gaze from side
  to side.
- **Cover is what hides you.** The light is raycast against the room every
  frame. Wherever cover throws a shadow, you are invisible while crouched.
- **Detection is a meter, not a tripwire.** In the focused gaze it fills in under
  two seconds, and almost at once up close; a distant glimpse takes over three, and
  running speeds it up. Crouch and freeze and a distant glimpse slides right off.
  Attention lingers before it fades, so weaving in and out adds up.
- **You can feel it coming.** An arrow round the thief points at each guard
  who is noticing you and fills cream → amber → red.
- **Guards come and look.** One who half-sees something turns, stares, walks
  over and follows you if you keep moving. A clear sighting gets a shout that
  brings nearby colleagues too.
- **Jogging is loud.** Running next to a guard makes them turn round.
  Crouching and tiptoeing are silent.
- **Sleeper hold.** Get close, directly behind a guard, and take the prompt.
  A guard who spots a sleeping colleague walks over and wakes them up.
- **Ghostable or hands-on.** The room briefing says which. Ghostable rooms can
  be cleared untouched; hands-on rooms are too well watched for that and come
  with free takedowns that do not dent your rank.
- **Knock** sends guards in earshot to investigate where you were standing.
- **Vents and ductwork.** Every vent pair is joined by a visible steel duct
  running overhead, colour-striped to match its grates, so you can read where
  a vent comes out before you use it. Crawling follows the real duct: a
  glowing pulse (and the camera) travels along it and you drop out crouched
  at the far grate. Ducts fade whenever they would cover the agent, and every
  room, including the first, has at least one. **Lasers** need their wall
  switch, or a vent around them.
- **Rank** (S / A / B) comes from time against the ghost par, knockouts and
  close calls. Zero knockouts earns the Ghost Bonus. Cleared missions go in Case Files.

### Difficulty and the endless ramp

**Mission Setup** (title screen and pause menu) lets you pick your own curve.
It is saved in `localStorage` and mirrored into the address bar, so a link
reproduces the exact setup.

| Difficulty | Detection | Sight range | Also |
| --- | --- | --- | --- |
| Tourist (Relaxed) | 0.65× | 0.88× | calmer patrols, fewer guards, puzzles arrive later |
| Operative (Classic) | 1× | 1× | the default |
| Shadow (Hard) | 1.35× | 1.12× | brisker patrols, more guards, lasers and extra vents from room 1 |
| Ghost Master (Extreme) | 1.7× | 1.22× | dense guards, lasers and vents, compounds two size tiers bigger |

| Ramp pace | Size tier gained per room |
| --- | --- |
| Steady | 0 — stays at your starting size forever |
| Gradual | ½ |
| Classic | 1 |
| Turbo | 2 |

| Starting size | Tier | Roughly |
| --- | --- | --- |
| Compact | 1 | 3 chambers, 1 guard, always ghostable |
| Standard | 4 | 4–5 chambers, 4 guards, first lasers |
| Large Compound | 8 | ~7 chambers, 7 guards, 3 vents |
| Mega-Facility | 14 | 48 × 30 m, 10–15 chambers, 11–16 guards, ~5 vents, 2–3 laser doors |

Rooms stop growing at tier 20 but the run never ends. **Fine tuning** adds
Guard Alertness (50–200 %) and Vision Range (80–130 %) sliders on top of the
preset, and Setting can be Endless Shuffle or locked to one theme. The HUD,
room briefing and clear screen show the current state, e.g.
`SECTOR 07 · LARGE COMPOUND · OPERATIVE · CLASSIC RAMP` (a `+` after the
difficulty means the sliders are off default).

Vision range, patrol speed and guard count feed the generator, so the
route is re-proved for whatever you pick. Detection speed only changes how
quickly a guard who *can* see you reacts, so it never affects solvability.

### Endless Run

**ENDLESS RUN ∞** on the title screen (subtitle `RANDOM PROCEDURAL LEVELS ·
NEVER RUNS OUT`; internally the `infinite` mode) is a second game type next to the
mission ladder. It is an endless run of random-seeded rooms in which nothing
is held constant: every room rolls a fresh setting (all ten come up before any
repeats, never the same one twice in a row), a fresh architectural layout
style, a fresh size and a fresh assignment. Guards are always the fair
Operative preset, whatever Mission Setup says. The HUD, room briefing and
clear screen show `ENDLESS RUN · SEED velvet-otter-123 · ROOM 07 · STREAK 6`,
and there is no cap on the room number or the endless streak.

**NEW SEED** on the title rolls the seed for the next run. During an endless
run, **NEW SEED / REROLL** on the pause and clear screens jumps straight into
room 1 of a fresh seed (from the clear screen the streak carries over; from
pause it resets, since the room was abandoned). The address bar always holds a
shareable `?mode=infinite&seed=...` link that replays the same run room for
room (`src/core/infinite.js`).

### URL parameters

| Parameter | Effect |
| --- | --- |
| `?seed=anything` | Reproducible run. Room *n* uses seed `anything#n`. |
| `?mode=infinite` | Endless Run. Combine with `seed` to share a run. |
| `?theme=yacht\|office\|lab\|bunker\|museum\|vr\|casino\|greenhouse\|alpine\|subway` | Lock the setting (mission runs). |
| `?diff=tourist\|operative\|shadow\|master` | Difficulty preset. |
| `?ramp=steady\|gradual\|classic\|turbo` | Ramp pace. |
| `?start=compact\|standard\|large\|mega` | Starting size. |
| `?alert=1.25` `?vision=1.1` | Fine-tuning sliders. |
| `?level=5` | Debug: add 4 extra size tiers to every room. |
| `?lowpower` | Force the mobile quality tier (no bloom, smaller shadow map). |
| `?nobloom` | Disable post-processing only. |

## Guaranteed-solvable rooms

`src/core/generator.js` builds each room from a seed: chambers joined by
doorways, waist-high cover, crawl vents, laser doors with switches, a loot
pedestal, an extraction pad and guards on loop / ping-pong / lookout patrols.

The chambers are carved in one of four architectural layout styles, rolled
from the seed and recorded on `room.layoutStyle`:

| Style | Floor plan |
| --- | --- |
| `classic` | A BSP split of the whole footprint. |
| `atrium` | A generous central grand hall, always the largest chamber, with chambers either side and, on big footprints, all the way round. |
| `wing` | An L-shaped or stepped outline: one or two outer corners are solid mass (`room.voids`), so the plan is not a plain rectangle. |
| `corridor` | A central spine corridor with flanking chambers, each opening onto it, and HVAC ducts crossing over it. |

A style that cannot fit its footprint falls back to `classic`.

Every room is then checked by two verifiers in `src/core/solver.js` before it
is ever returned:

1. **Topology** — BFS over (cell × carrying-loot × lasers-off) proves the loot
   and exit are physically reachable using doors, vents and switches.
2. **Ghost route** — BFS over a time-expanded graph. Guard patrols are pure
   functions of time (`src/core/patrol.js`), so the solver knows exactly where
   every guard will be looking. It searches for a crouch-walk route that is
   never inside any guard's padded sight, glimpses included, with no knockouts
   and no distractions.

That gives two levels of beatable, recorded as `room.takedowns`:

- **Ghostable** (`0`): the route exists with every guard on duty.
- **Hands-on** (`1+`): it does not, but it opens up once the guards marked
  `takedown` (at most a third of them) are asleep or lured away. The solver
  proves the route without them; getting to them is the puzzle. They cost
  nothing in the ranking, and par allows time for each.

A squad that fits neither is re-rolled, and as a last resort thinned out.

## Project layout

```
index.html            HUD, menus and touch controls markup
src/main.js           entry point
src/style.css         all UI styling (100dvh, safe-area insets, portrait/landscape)
src/core/             pure logic, no three.js, unit tested
  rng.js              seeded PRNG
  cast.js             the thief and the five guard archetypes
  grid.js             cells, DDA raycast, line of sight, pathfinding
  patrol.js           patrol timelines (pose as a function of time)
  stealth.js          vision, detection rate, choke-out arc, ranking
  solver.js           topology + time-expanded ghost-route verifiers
  generator.js        room generator
  difficulty.js       presets, ramp maths, shareable setup params
  infinite.js         Endless Run: the room plan for any (seed, room number)
  caseCatalog.js      the 48 playable Case Files (12 per rarity)
  themes.js           the ten settings and the venue-name generator
  loot.js             mission targets, mission verbs, signature items
  ducts.js            duct routing and the crawl path
src/render/           three.js: 2D comic sprite illustrator, standee rigs, painted
                      textures, world, torchlight, comic stamps, print finishing pass
src/game/             game loop, camera, input, audio, save data
src/ui/               HUD/menus, radar, mission setup panel
tests/                node:test suites
public/               _headers, favicon.svg, site.webmanifest
```

## Scripts

```bash
npm test         # unit tests: 250+ seeded rooms, presets, size tiers, 3000 loot drops
npm run lint     # ESLint 9 flat config, zero warnings allowed
npm run build    # static site in dist/, ready for Cloudflare Pages
npm run preview  # serve dist/ locally
```

The tests cover solvability (both verifiers, plus a continuous replay of each
route against the real vision code), vent placement and connectivity,
laser/switch pairing, patrol validity, line-of-sight and cover occlusion, the
choke-out angle maths, every difficulty preset, the ramp-pace calculations, and
Large Compound / Mega-Facility generation speed and solvability.

## Deploying

Cloudflare Pages: build command `npm run build`, output directory `dist`.
`public/_headers` sets the security headers and cache rules (hashed bundles
under `/assets/` are immutable; `index.html` always revalidates).

## License

MIT — see `LICENSE`.
