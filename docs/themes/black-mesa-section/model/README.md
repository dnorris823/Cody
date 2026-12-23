# The facility model

The picture behind the theme, built from code. Everything here is drawn from
scratch.

| File | What it does |
|---|---|
| `kit.py` | Shapes and materials |
| `facility.py` | The model, the camera and the lights. Renders one image for each light. |
| `breaker.py` | The done control, as a strip of frames |
| `encode.py` | Turns the renders into small WebP images and one list |
| `mix.py` | Mixes layers into a preview without a browser |

You need Python 3.11, a GPU that Blender supports, and these packages in their own
virtual environment: `bpy==4.5.18`, `shapely`, `pillow`. None of them ship with
Cody.

```sh
python facility.py --out core  --ppu 60 --samples 220 --layers day,am,pm,night --crop=-24,34.5,-33,1
python facility.py --out full  --ppu 26 --samples 256 --layers day,am,pm,night,topside,standby
python facility.py --out light --ppu 56 --samples 256 --layers control,chamber,biodome,machines,coolant,motorpool,bunks,archive,beam,tunnel,silo
python facility.py --out tram  --ppu 60 --samples 256 --layers tram-day,tram-lit,tram-glow
python encode.py full core light tram assets 80
python breaker.py frames 3
```

Then join the breaker frames into `breaker-light.webp` and `breaker-dark.webp`,
nine frames wide, with the plain handle above the orange one. Pack the mock:

```sh
node ../mock/src/build.mjs assets national-park-latin-wght-normal.woff2 ../mock/black-mesa-section.html
```

For a quick look while you change the model, use `--ppu 14 --samples 48` and
`mix.py`. That takes about 10 seconds.
