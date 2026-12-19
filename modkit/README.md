# Gore Lab Mod Kit

Make maps, props and music for **Gore Lab VR**. Players get mods from the **MODS** app on their in-game phone, which downloads them from [mod.io/g/gore-lab](https://mod.io/g/gore-lab).

A mod is **one zip file** holding a `mod.json` and the files it lists. Mods are content only: nothing in a mod runs as code. Everything is checked when it's installed, and anything the game can't use is skipped with a note.

What's in this folder:

| | |
|---|---|
| `example-mod.zip` | A complete mod to copy: a night-time yard map, two props, a texture and a song. Unzip it to see how it's made. |
| `check.html` | The mod checker, online at https://rockstarb0i.github.io/GORE-LAB-VR/modkit/check.html : drop a zip on it to see what the game will make of it, with a plan of each map |
| `README.md` | This guide |

---

## 1. Rules

- **No children, and nobody who looks like a child.** Not as characters, models, textures, names or descriptions. Mods that break this are refused by the game and removed from mod.io.
- Only use work you made yourself, or have the rights to share.
- Gore Lab is for adults (17+). Keep mods within mod.io's rules.

## 2. Try a mod on your computer

1. Open Gore Lab in a desktop browser and pick **LOAD IN FLATSCREEN**.
2. Press **Y** for your phone, open **MODS**, then the **Installed** tab.
3. Click **Load a mod zip from this computer** and pick your zip.

It installs just as a download from mod.io would. Load it again after a change and it replaces the old one. If something's wrong, the phone says what.

The [mod checker](https://rockstarb0i.github.io/GORE-LAB-VR/modkit/check.html) gives you the same checks without starting the game. Nothing you drop on it is uploaded.

## 3. The zip

```
my-mod.zip
├── mod.json            what's in the mod (required)
├── logo.png            its picture (optional, 16:9 looks best)
├── maps/
│   └── my-map.json
├── props/
│   └── crate.glb
├── tex/
│   └── tiles.png
└── music/
    └── song.ogg
```

Zip the files themselves, or the folder they're in. Either works. Folder names are up to you, as long as `mod.json` points at the right paths.

## 4. mod.json

```json
{
  "name": "Slaughter Yard",
  "summary": "A walled yard at night with a tiled kill room.",
  "author": "your name",
  "logo": "logo.png",
  "maps": ["maps/slaughter-yard.json"],
  "props": [
    { "name": "Wooden barrel", "model": "props/barrel.glb", "size": 0.9, "mass": 25 }
  ],
  "music": [
    { "name": "Yard drone", "file": "music/drone.ogg", "loop": true, "volume": 0.8 }
  ],
  "textures": {
    "old tiles": { "file": "tex/tiles.png", "metres": 1.2 }
  }
}
```

| Field | What it is |
|---|---|
| `name` | Up to 60 characters. |
| `summary` | Up to 300 characters. |
| `author` | Your name. |
| `logo` | A picture shown on the phone and on the map card. Optional. |
| `maps` | Up to **6** map files. |
| `props` | Up to **40** props. |
| `music` | Up to **6** songs. |
| `textures` | Up to **24** textures, to use on your maps' floors, walls and blocks. |

## 5. Props

A prop is a **.glb** model (binary glTF 2.0). Mod props:

- show up on the spawn gun's **MODS** page and on the phone;
- can be picked up, thrown and swung like the game's own props;
- can be placed in your maps by name.

| Field | Meaning |
|---|---|
| `name` | What it's called in the game. Maps use this name to place it. |
| `model` | The .glb file. |
| `size` | Its longest side in metres. The model is scaled to fit. |
| `scale` | Use instead of `size` to scale the model as it is (1 = as exported). |
| `mass` | Weight in kg, up to 300. Leave it out and the game guesses from its size. |
| `sharp` | `true` if it cuts (a blade) rather than bashes. |
| `turn` | Turns the model round its up axis by this many degrees, if it was exported facing the wrong way. |

Model rules:

- One mesh, or several, from one .glb. They're merged into one.
- Colours come from the material's **base colour** and **base colour texture**, plus vertex colours. Other maps (normal, roughness and so on) are ignored. Lighting is done by the game.
- Use **PNG or JPEG** textures embedded in the .glb. Draco, meshopt and KTX2 compression aren't supported, so export without them.
- Keep props **under 8,000 triangles**. The most allowed is 60,000. Remember it all has to run on a Quest.
- Props come out between 3 cm and 4 m long.
- Up means **+Y**, as glTF expects. The model is centred for you.

## 6. Maps

A map is a JSON file describing the space and the steps that build it.

```json
{
  "name": "Slaughter Yard",
  "short": "Slaughter Yd",
  "blurb": "A walled yard behind an old abattoir, at night.",
  "size": 24,
  "light": "night",
  "ambience": "city",
  "ground": "asphalt",
  "edges": "brick",
  "edgeHeight": 3,
  "start": [0, 8, 0],
  "dummies": [[-2, 2], [0.5, 1], [3, 2.5]],
  "build": [
    ["wall", -10, -3, -2, -3, 3, "brick", { "doors": [{ "at": 4 }] }],
    ["floor", -9.9, -9.9, -2.1, -3.1, "old tiles", { "y": 0.03 }],
    ["bulb", -6, -6.5, { "color": "#ffd090", "power": 2.6 }],
    ["prop", "Wooden barrel", 3, -8.8, 0]
  ]
}
```

### Where things go

- Positions are in **metres**. The middle of the map is `0, 0`.
- **x** runs left to right. **z** runs from the far side (−z, "north") to the near side (+z).
- **y** is height above the ground.
- Angles are in **degrees**. A start angle of `0` faces −z (north).
- The checker draws a plan of your map from above, which is the easiest way to see what you've done.

### Map settings

| Setting | Meaning | Default |
|---|---|---|
| `name`, `short`, `blurb` | Its name, a short name (18 characters), and a line about it. | |
| `size` | The map is a square this many metres across, 8 to 80. | 20 |
| `ceiling` | Room height in metres, for an indoor map. Leave it out for an outdoor map. | outdoors |
| `light` | `day`, `dusk`, `night`, `indoor` or `dark`. | day outside, indoor inside |
| `sky` | Sky colour, like `"#203040"`. | from `light` |
| `fog` | `[colour, near, far]`, or `false` for none. | from `light` |
| `ambience` | Background sound: `wind`, `city`, `birds`, `crickets`, `basement`, `camp`, `club`, `forest`, `lab`, `warehouse`. | wind outside |
| `echo` | Indoor echo in seconds, 0.3 to 4. | 1.3 |
| `ground` | Texture for the ground, or `false` for none. | asphalt outside, concrete inside |
| `roof` | Texture for the ceiling (indoor maps), or `false` for none. | subfloor |
| `edges` | Texture for walls around the edge, or `false` for none. | brick outside, block inside |
| `edgeHeight` | Height of the edge walls outdoors. | 1.1 |
| `start` | Where you start: `[x, z, angle]`. | `[0, size/4, 0]` |
| `dummies` | Where the dummies stand: `[[x, z], ...]`, up to 12. | three near the middle |
| `peaceful` | `true` for a map without fighting. | false |
| `seed` | A number that changes how `scatter` falls. | 4242 |

Indoor maps with no lights of their own get a bulb every 6 metres.

### Build steps

Each step is a list: its name, then its numbers, then (sometimes) a `{ ... }` of extra settings.

| Step | Form | Notes |
|---|---|---|
| `floor` | `["floor", x0, z0, x1, z1, texture, { "y": 0 }]` | A floor over the rectangle. Raise it with `y`. |
| `ceiling` | `["ceiling", x0, z0, x1, z1, texture, { "y": h }]` | |
| `wall` | `["wall", x0, z0, x1, z1, height, texture, { ... }]` | Walls must run straight along x or z. Extras below. |
| `box` | `["box", x0, y0, z0, x1, y1, z1, texture, { "solid": true }]` | A solid block: a slab, a step, a counter. `"solid": false` lets you walk through it. |
| `lamp` | `["lamp", x, y, z, "#ffd8a0", strength, reach]` | Light with no fitting you can see. Strength 0.1 to 30, reach in metres. |
| `bulb` | `["bulb", x, z, { "color": "#ffcf8a", "power": 2.2, "on": true }]` | A hanging bulb under the ceiling. |
| `shoplight` | `["shoplight", x, z, { "along": "x" }]` | A long tube light, along x or z. |
| `prop` | `["prop", "name", x, z, angle, { "y": 1 }]` | A game prop or one of your mod's props, by name. It sits on whatever is under it. |
| `scatter` | `["scatter", x0, z0, x1, z1, ["name", ...], count]` | Drops props about an area, without overlaps, on whatever is under them. |
| `decal` | `["decal", kind, x, y, z, face, width, height, angle]` | A mark on a surface. `face` is `floor`, `ceil`, `+x`, `-x`, `+z` or `-z` (the way it faces). |
| `model` | `["model", "file.glb", x, y, z, angle, scale, { "size": 2, "solid": true }]` | A still model that's part of the map: a statue, a car, a tree. Up to 60 m. Solid unless `"solid": false`. |

Wall extras:

- `"doors": [{ "at": 2, "width": 0.9, "height": 2.05 }]`. `at` is how far along the wall the middle of the door is.
- `"windows": [{ "at": 1.5, "width": 1, "bottom": 0.9, "top": 2 }]`
- `"thick": 0.2` sets the thickness.
- `"inside": "drywall"` uses a different texture on the other face.

Decal kinds: `water`, `rustdrip`, `mould`, `crack`, `oil`, `drain`, `grime`, `salt`, `oldblood`, `mud`, `scorch`, `tally`, `hand`, `paintdrip`, `web`, `damp`.

Built-in textures: `concrete`, `concreteWall`, `block`, `paintedBlock`, `brick`, `drywall`, `wallpaper`, `paneling`, `woodFloor`, `carpet`, `tile`, `linoleum`, `asphalt`, `sidewalk`, `grass`, `dirt`, `gravel`, `metal`, `galv`, `corrugated`, `plywood`, `rust`, `joist`, `subfloor`. Your mod's own textures are used by the name you gave them in `mod.json`.

A map can have up to 6,000 steps. A step with a mistake is skipped, and the rest of the map still builds. The checker and the browser console list what was skipped.

### The game's props

A `*` means it's loose: you can pick it up. The rest are fixed in place.

- **Tools:** hammer\* wrench\* adjwrench\* screwdriver\* phillips\* pliers\* crowbar\* tapemeasure\* handsaw\* mallet\* socketset\* toolbox\* utilityknife\* file\* clamp\* level\* paintbrush\* paintcan\* paintquart\* spraycan\* ducttape\* rope\* bucket\* sledge\*
- **Power tools:** drill\* impact\* grinder\* circsaw\* jigsaw\* recipsaw\* nailgun\* battery\* charger\* shopvac\* benchgrinder\* cordreel\* worklight\*
- **Kitchen:** soup\* beans\* soda\* jar\* bottle\* cereal\* flakes\* pot\* pan\* mug\* plate\* kettle\*
- **House:** bleach\* detergent\* boxS\* boxM\* boxL\* filebox\* bin\* book\* book2\* bible\* magazine\* lamp\* radio\* tv\* fan\* clock\* frame\* extinguisher\* waterheater furnace boiler washer dryer fridge freezer breaker lally stairs
- **Garage:** motoroil\* propane\* gascan\* carbattery\* tyre\* pipe\* bike\* mower
- **Furniture:** sofa armchair mattress chair\* stool\* table cardtable metalshelf woodshelf workbench filecab
- **Camp:** tent firering firewood\* log\* stump lantern\* cooler\* sleepingbag\* campchair\* picnictable canoe paddle\* bunkbed signpost
- **City:** sedan van dumpster trashcan\* trashbag\* hydrant streetlamp trafficlight bench mailbox newsbox cone\* barrier\* scaffold pallet crate\* fence payphone busstop

## 7. Textures

PNG or JPEG, ideally square and a power of two (256, 512 or 1024 pixels). Bigger pictures are shrunk to 1024. `metres` (0.1 to 20, default 2) is how much ground one copy of the picture covers before it repeats.

## 8. Music

OGG, MP3, M4A or WAV. Songs appear at the end of the spawn gun's **MUSIC** page and on the mod's phone page.

| Field | Meaning |
|---|---|
| `loop` | Plays it round and round. On unless you set `false`. |
| `volume` | 0.05 to 2. 1 is normal. |

Keep songs short and compressed (OGG or MP3). A WAV is much bigger.

## 9. Limits

These keep mods running on a Quest:

| | |
|---|---|
| Download | 80 MB |
| Unzipped | 120 MB, 600 files, 40 MB a file |
| A prop's model | 24 MB, 60,000 triangles |
| Pictures | shrunk to 1024 px |

## 10. Put it on mod.io

1. Sign in at [mod.io/g/gore-lab](https://mod.io/g/gore-lab) and choose **Add mod**.
2. Fill in the name, summary and description, and add a logo and screenshots.
3. Upload your zip as the mod's file.
4. Set the **mature content** flags if your mod has gore, which most will.
5. Publish.

Players see it in the phone's MODS app straight away. To update the mod, upload a new file. Players who have it see **UPDATE** on its page.
