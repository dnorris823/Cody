# The facility level

The place behind the theme, built from code. Everything here is drawn from
scratch.

| File | What it does |
|---|---|
| `textures.py` | Paints every texture, the rock, the skies, the breaker and the page's grain |
| `kit.py` | Boxes, prisms, pipes, cards and people |
| `level.py` | The rooms, the desert, the tram and the lamps |
| `bake.py` | Works out the light, then writes everything the page needs |

You need Python 3.11, an NVIDIA card with OptiX, and these packages in their own
virtual environment: `bpy==4.5.18`, `shapely`, `pillow`. None of them ship with
Cody.

```sh
python bake.py assets 512
node ../mock/src/build.mjs assets national-park-latin-wght-normal.woff2 ../mock/black-mesa-section.html
```

The font file comes from `@fontsource-variable/national-park` 5.3.1.

To put a new bake into the app:

```sh
node ship.mjs assets
```

Then run `npm run format` in `app/`, which tidies the one text file.

That leaves two files alone, `flat-light.webp` and `flat-dark.webp`. They are
pictures of the whole mountain with every light on, for a phone with no WebGL2.
Take them again if the rooms move. They show 26 metres left of the middle to 54
metres right of it, and 20 metres up to 34 metres down, at 16 pixels to a metre.

For a quick look while you change the level, use 128 samples in place of 512. To
see the textures alone, run
`python textures.py sheet.png pictures.png`.
