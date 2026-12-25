# How the layers were made

An image model painted the land, sky, water, animals and plants in
`app/src/themes/pnw/art/`. It ran on Dominic's own computer, and nothing was sent anywhere.
It never got Dominic's three pictures. The prompts describe their qualities in words. Every
picture is a new one.

| | |
|---|---|
| Model | FLUX.2 [klein] 4B by Black Forest Labs, [black-forest-labs/FLUX.2-klein-4B](https://huggingface.co/black-forest-labs/FLUX.2-klein-4B) |
| Version | Revision `e7b7dc27f91deacad38e78976d1f2b499d76a294` |
| License | Apache 2.0, for the model |
| Run with | diffusers 0.43.0 `Flux2KleinPipeline`, torch 2.11.0, bfloat16, 4 steps, guidance 1.0 |
| Made on | 2026-12-23, and the weather on 2026-12-24 |

The model is not in this repo and the app never needs it. The paper, the uneven ink, the
brush edges, the sun and the row of trees came from numbers instead. `paper.py` makes them.

## The words every prompt shares

Before the subject, with the paper's name for each theme:

> Muted mineral pigment block print on kraft washi paper, *paper*, granular uneven ink that lets the paper show through, soft gradation, dry-brush grain where tones meet, hand-cut ragged shapes, no outlines, vintage national park poster by a master printmaker.

| Theme | *paper* |
|---|---|
| Rainier | fine vertical wood grain |
| Orcas Island | fine linen weave grain |
| Bainbridge | fine horizontal paper fibers |

After the subject:

> The picture fills the whole frame, no border, no margin, no text, no signature, no seal.

Some subjects also end with this sentence, marked *alone* below:

> The subject is alone on plain flat empty pale cream paper, nothing else in the picture.

## Each layer

The seed and the size are the ones that made the picture I kept. I painted two to four of
each and kept the one with nothing wrong in it. Then my own script cut it into a layer.

### r-mountain

Seed 22, 1536 by 640. Border trimmed, sky taken out.

> Mount Rainier in Washington State seen from Tacoma: an enormous wide dome-shaped mountain with a broad rounded lumpy glacier-covered summit, not a cone, no crater, ragged cream snowfields and sage grey-green rock cleavers, a smaller sharp rock peak on its left shoulder, low misty sage foothills in front fading into pale mist at the bottom. Plain flat pale tan empty sky with nothing in it, no sun, no clouds.

### r-firs

Seed 32, 1536 by 512. Ground taken out.

> A dense old Douglas fir forest edge along the bottom, dark fir green silhouettes with drooping ragged boughs, many small trees and two very tall trees at the far right, light mist between the trunks. Everything above the trees is plain flat empty pale tan paper.

### r-cloud1, r-cloud2

Seed 121, 1536 by 448. Green ground taken out, one file each.

> Two long thin flat horizontal clouds drawn out to fine points at both ends, cream with a warm grey underside, one above the other, on a plain flat dark sage green ground. Nothing else.

### r-end

Seed 201, 1536 by 832. Border trimmed, sky taken out, blacks and greys moved to fir green and cream.

> A small still alpine lake at Mount Rainier in the evening. The enormous wide dome-shaped glacier-covered mountain, broad and rounded at the top, not a cone, stands behind the lake and is reflected in it. Dark subalpine firs on both sides, a stack of five flat stones on the near shore, meadow grass and lupine in front. Plain flat pale tan empty sky with nothing in it, no sun, no clouds.

### r-foot

Seed 251, 1792 by 512, *alone*. Ground taken out.

> Sword ferns, huckleberry twigs with small rust red berries and one old mossy log along the bottom edge, low and wide, sage and dark fir green.

### o-clouds

Seed 53, 1792 by 576. Ochre sky taken out.

> Only sky: heaped cumulus clouds in cream, warm dove grey and lavender grey with stippled granular shading, drifting across a faded golden ochre sky with a few thin pale streaks near the top. No land, no water, no sun, no birds.

### o-point

Seed 42, 1536 by 640. Sky taken out, the water fades at the left.

> A low rocky point of land at the right edge reaching into calm water, warm brown and charcoal boulders with moss and cracks, four tall dark Douglas firs, and exactly one small white lighthouse with a black lantern room. Left half is empty. Everything above and behind is plain flat empty pale cream paper. Calm slate blue water with thin horizontal strokes of cream light along the bottom.

### isles (also in Bainbridge)

Seed 61, 1792 by 448. Ground taken out.

> Far away low island hills in three soft layers of blue-grey, with a few distant snowy peaks behind them, along the bottom third. Above them is plain flat empty pale cream paper. No water, no trees in front, no buildings, no clouds.

### o-water, o-glint

Seed 232, 1792 by 448. The lower part, and its strokes of light alone.

> Calm sea seen from low over the surface, slate blue water with many thin broken horizontal dry-brush strokes of golden cream light, strokes long and close together at the top and wider apart at the bottom, water fills the entire picture from top to bottom, no sky, no land, no horizon.

### o-orca

Seed 273, 1024 by 640, *alone*. Ground taken out.

> Exact side view of one killer whale at the surface of the sea: only the top of its glossy black back and one very tall straight triangular black dorsal fin show above the water, everything under the waterline is hidden, one small grey saddle patch just behind the fin. No white belly.

### o-leap

Seed 281, 1024 by 768, *alone*. Ground taken out, turned to face right.

> Exact side view of one whole killer whale leaping, body in an arc, glossy black back, white belly, white oval patch behind the eye, grey saddle patch behind the tall dorsal fin, one paddle-shaped front flipper, horizontal tail flukes.

### o-salmon

Seed 262, 1792 by 512, *alone*. The small fish at the left alone.

> Five silver and rust red salmon swimming to the left in a loose line, seen from the side, with a few ribbon kelp fronds at the right edge.

### o-kelp

Seed 261, 1792 by 512, *alone*. The kelp at the right alone.

> Five silver and rust red salmon swimming to the left in a loose line, seen from the side, with a few ribbon kelp fronds at the right edge.

### o-end, o-endkelp

Seed 212, 1536 by 832. Border trimmed, the kelp on its own file, and water put back behind it.

> Under water off the San Juan Islands: tall golden ochre bull kelp and ribbon kelp fronds rising from the bottom left and streaming to the right, soft pale light from above, dark barnacled boulders with purple sea stars in the lower right corner, wide open deep teal navy water in the middle, no fish.

### b-olympics

Seed 83, 1792 by 576. Sky taken out, each side ends in a ridge.

> The jagged Olympic Mountains across the width, ragged cream snowfields on slate grey-green rock, lower slopes lit rust orange, dark teal forested foothills in front along the bottom. Above the peaks is plain flat empty pale cream paper. No sky, no clouds, no sun, no water.

### b-water, b-glint

Seed 241, 1792 by 448. The lower part, and its strokes of light alone.

> Calm sea seen from low over the surface, deep teal water with many thin broken horizontal dry-brush strokes of peach and cream light, strokes long and close together at the top and wider apart at the bottom, water fills the entire picture from top to bottom, no sky, no land, no horizon.

### b-ferry, b-lit

Seed 93, 1536 by 512, *alone*. Ground taken out, and its windows alone for when the lights are on.

> Side view of one double-ended passenger and car ferry, symmetrical, a dark navy hull along the waterline, one long car deck with a row of small arched openings, one cream passenger deck above it with a single row of windows, a small wheelhouse at each end, and one short rust orange funnel in the middle. Exact profile from the side.

### b-madrona

Seed 111, 1024 by 768, *alone*. Ground taken out.

> One branch of a Pacific madrona tree reaching in from the lower right corner to the upper left, smooth peeling rust orange bark, whorls of broad oval leaves, most of them dark teal green and some turned rust orange, with fine midribs.

### b-streaks, b-clouds

Seed 71, 1792 by 576. Teal sky taken out, streaks and heaped clouds on their own files.

> Only sky at dusk: deep teal sky with long ragged burnt orange streak clouds near the top and big soft round cream and tan cumulus clouds below, stippled granular shading. No land, no water, no sun, no birds.

### b-end

Seed 221, 1536 by 832. Sky taken out.

> Evening at a small ferry landing: a row of weathered wooden pilings in the left foreground with one gull standing on the tallest piling, calm dark teal water with long horizontal strokes of peach light, far off a low dark forested island shore along the horizon. Plain flat pale cream empty sky with nothing in it, no sun, no clouds, no boat.

### gull (in Orcas Island and Bainbridge)

Seed 292, 1024 by 640, *alone*. Ground taken out, turned around.

> One gull gliding, seen from the side and slightly below, two long wings held out in a shallow curve, cream body, grey wings with dark tips. Exactly two wings.

## What I threw away

- A Rainier that was a cone like Fuji, and one with a made-up signature.
- An Orcas Island with two lighthouses, and one with a signature in the water.
- A ferry with letters on its bow, and one with two rows of windows that didn't line up.
- Orcas with no fin, a pale belly above the water, or two dorsal fins.
- A gull whose wings didn't join its body, and salmon that ran into each other.

## The weather

All three themes share these. Each theme's own inks color them. The rain and the snow came from
numbers, with `weather.py`. So did the lightning, in `Weather.tsx`.

### w-low

Bainbridge's paper, seed 351, 1792 by 512. Ground taken out.

> One very long low blanket of overcast cloud reaching from the left edge to the right edge, made of overlapping flat horizontal layers, slate grey undersides and paler grey tops, ends thinning out into dry-brush streaks, on a plain flat mid sage green ground. Nothing else, no rain, no drips.

### w-roll

Bainbridge's paper, seed 363, 1792 by 512. Ground taken out.

> A row of heavy rolling storm clouds side by side across the whole width, flat dark slate bases all at one height, grey and cream billowing tops, on a plain flat mid sage green ground. Nothing else, no rain, no drips.

### w-heap

Bainbridge's paper, seed 312, 1280 by 896. Ground taken out.

> One tall heaped thundercloud with a flat dark slate base and a cream billowing top, seen from the side, on a plain flat mid sage green ground. Nothing else.

### w-mist

Rainier's paper, seed 323, 1792 by 512. Ground taken out, and the lower edges softened.

> Long flat horizontal bands of cream mist with rounded ends and soft lower edges, some overlapping, in the manner of cloud bands in old Japanese prints, on a plain flat dark sage green ground. Nothing else.

### w-leaf

Rainier's paper, seed 341, 768 by 768, *alone*. Ground taken out.

> One bigleaf maple leaf with five deep lobes and a long stem, ochre and rust, tumbling in the wind, seen at a slant.
