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
| Made on | 2026-12-23, and the weather, the views and the small prints on 2026-12-24 |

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

## The view at the foot

### r-low

Seed 602, 2048 by 896. Sky taken out. My script gave its gray forest the greens.

> A very wide valley in the Cascade mountains: five ridges of Douglas fir forest one behind the other with pale mist lying between them, each nearer ridge darker, a small still lake far below in the middle, and in front a subalpine meadow slope with purple lupine and red paintbrush, a group of tall narrow subalpine firs at the far right and two at the far left. The top third of the picture is plain flat empty pale mist. Flat printed shapes with no black outlines, seen from far away, quiet and spacious.

### o-low

Seed 611, 2048 by 896. Its open water fades out at the top.

> Under water off the San Juan Islands, very wide: tall golden ochre bull kelp stems and ribbons rising from dark boulders at the far left and the far right, wide open deep teal water in the middle, purple and orange sea stars and white anemones on the low rocks along the bottom, a loose school of small silver herring far off, soft slanting shafts of pale light. The top third of the picture is plain flat empty teal water. Flat printed shapes with no black outlines, seen from far away, quiet and spacious.

### b-low

Seed 624, 2048 by 896. Everything over the far edge of the water taken out, but the trees.

> A quiet cove on Puget Sound at evening, very wide: calm deep teal water with long thin horizontal strokes of peach light, a wooden dock on weathered pilings coming in from the left with one rowing boat tied to it, two small sailboats at anchor far off, a low dark forested point at the right with one small cabin, and a pebble beach with silver driftwood logs along the bottom. The top third of the picture is plain flat empty teal water with a few strokes of light. Flat printed shapes with no black outlines, seen from far away, quiet and spacious.

### r-ridge

Seed 432, 1792 by 512. Sky taken out, and the mist fades at the bottom.

> One long distant ridge crowded with small pointed fir trees, uneven tops, sage grey green, its lower half dissolving into pale mist. Everything above and below is plain flat empty pale tan paper.

## The small prints

All 768 by 640, *alone*, with the ground taken out. I painted two of each. Their files start with
`rp-`, `op-` and `bp-`.

| Print | Prompt |
|---|---|
| `rp-trillium` | One white trillium flower with three broad green leaves. |
| `rp-chickadee` | One small chestnut-backed chickadee sitting on a short fir twig, side view. |
| `rp-cone` | One Douglas fir cone on a short twig with needles. |
| `rp-lantern` | One old brass camping lantern, lit. |
| `rp-boots` | One pair of worn leather hiking boots with red laces. |
| `rp-goat` | One mountain goat with a shaggy cream coat standing on a grey rock, side view. |
| `rp-lupine` | Three stems of purple blue lupine with leaves. |
| `rp-cabin` | One small log cabin with a stone chimney and a lit window, three firs beside it. |
| `rp-cup` | One enamel camp mug with steam rising, dark green with a cream rim. |
| `rp-sign` | One wooden trail signpost with two blank arrow boards, moss at its foot. |
| `op-star` | One purple ochre sea star, seen from above. |
| `op-heron` | One great blue heron standing on one leg, side view, long neck folded. |
| `op-seal` | One harbor seal resting on a rock, side view, spotted grey. |
| `op-crab` | One red rock crab, seen from above. |
| `op-shell` | One moon snail shell, cream and grey. |
| `op-kayak` | One narrow wooden kayak with a paddle laid across it, seen from the side. |
| `op-light` | One small white lighthouse with a black lantern room and a red roofed keeper's house. |
| `op-jelly` | One lion's mane jellyfish with a rust bell and long trailing threads. |
| `op-puffin` | One tufted puffin standing, side view, orange bill. |
| `bp-buoy` | One red harbor buoy with a small light on top, leaning a little. |
| `bp-rope` | One neat coil of thick old rope. |
| `bp-gull` | One gull standing on the top of a wooden piling, side view. |
| `bp-bell` | One brass ship's bell with a short rope. |
| `bp-oyster` | Two open oyster shells with pearly insides. |
| `bp-crab` | One Dungeness crab, seen from above, orange brown. |
| `bp-boat` | One small wooden rowing boat with two oars, seen from the side. |
| `bp-thermos` | One green steel thermos and its cup with steam. |
| `bp-bike` | One old bicycle with a wicker basket, side view. |
| `bp-berry` | One madrona twig with red berries and glossy leaves. |

## The holidays

The same model and the same shared words, with Rainier's paper, *alone*. All three themes use
one set, printed in their own inks. The files start with `h-`.

### Christmas

Made on 2026-12-25.

| File | Seed | Size | Prompt |
|---|---|---|---|
| `h-tree` | 702 | 832 by 1152 | One young Douglas fir decorated for Christmas, full and slightly uneven, dark fir green ragged boughs, small round glass ornaments in brick red, mustard gold and cream, a thin rope of red berries wound around it, one simple mustard gold star at the top, a short trunk at the bottom. Seen straight from the front, the whole tree from star to trunk. |
| `h-wreath` | 701 | 1024 by 1024 | One round Christmas wreath of fir boughs and cedar with small pine cones, red berries and one loose brick red ribbon bow at the bottom. Seen straight from the front. |
| `h-ornament` | 712 | 1024 by 1024 | One round glass Christmas ornament in brick red with a mustard gold band, a small gold cap, hanging from a short sprig of dark green fir. Seen from the side. |

The lights are numbers, not a picture. My script read the outline of each tree in the layers
above. It hung swags from edge to edge, one under the other, and put a bulb every 14 to 34
pixels. The ropes on the ferry, the dock, the boats, the cabin, the lighthouse and the kelp go
between points I chose. `holidays/bulbs.ts` has the result.

### New Year's to St. Patrick's Day

Made on 2026-12-25. The fireworks, the rainbow and the bubbles are numbers, in
`holidays/things.tsx`. The two seals are `op-seal` again, and New Year's bell is `bp-bell`.

| File | Seed | Size | Prompt |
|---|---|---|---|
| `h-sparkler` | 733 | 1024 by 1024 | One burning hand sparkler on a thin wire, held by nobody, a round burst of many fine warm gold sparks at its tip. Seen from the side. |
| `h-partyhat` | 731 | 1024 by 1024 | One paper party hat, a plain cone in midnight blue with small mustard gold stars and a soft gold pompom on top. Seen from the side. |
| `h-candles` | 722 | 1024 by 1024 | Three plain cream beeswax candles of different heights standing close together, each with one small calm flame. Seen from the side. |
| `h-herons` | 722 | 1152 by 1024 | Two great blue herons standing close together, facing each other, their long necks bent toward each other. Slate blue feathers. Seen from the side. |
| `h-hearts` | 723 | 1152 by 896 | A low clump of Pacific bleeding heart wildflowers, many small nodding pink and deep rose flowers on arching stems over soft ferny green leaves. Seen from the front. |
| `h-shamrock` | 734 | 1152 by 896 | A wild shamrock plant growing from the ground: many thin stems, each with one three-part leaf of three rounded heart-shaped leaflets, and three round white clover blossoms standing among them. Seen from the side. |

The model left the shamrock gray, so my script moved its inks to green.

### Easter to Juneteenth

Made on 2026-12-25. The flag, the small flags on strings and the sun are numbers, in
`holidays/Flag.tsx` and `holidays/things.tsx`. The orca and her calf are `o-leap` again, and the
two seals are `op-seal`.

| File | Seed | Size | Prompt |
|---|---|---|---|
| `h-eggs` | 722 | 1152 by 896 | Five painted eggs lying in a tuft of spring grass, each egg in one soft color with simple bands and dots: rose, sky blue, butter yellow, cream and lilac. Seen from the front at ground level. |
| `h-rabbit` | 723 | 1024 by 1024 | One wild brown cottontail rabbit sitting in profile, upright ears, soft and calm. Seen from the side. |
| `h-blossom` | 722 | 1408 by 768 | One branch of a wild cherry tree in bloom reaching in from the right to the left, dark bark, clusters of pale pink five-petal blossoms. |
| `h-bouquet` | 721 | 1024 by 1152 | A big loose bouquet of garden flowers in a plain glass jar: pink peonies, white daisies, blue cornflowers and yellow ranunculus with green leaves. Seen from the front. |
| `h-fawn` | 742 | 1152 by 1024 | A warm brown deer doe and her small spotted fawn standing side by side in profile, the doe touching the fawn's head with her nose. Light tan and russet coats, cream bellies. |
| `h-poppies` | 721 | 1024 by 1024 | A small group of red field poppies on thin green stems, five open flowers and two buds. Seen from the front. |
| `h-bunting` | 741 | 1152 by 768 | One half-round fan of cloth bunting, pleated, with three broad bands in brick red, cream and deep blue. Seen straight from the front. I turned it over, so the red is at the bottom. |

### Father's Day to Labor Day

Made on 2026-12-25. The flags and the fireworks are numbers, in `holidays/Flag.tsx` and
`holidays/things.tsx`. The two seals are `op-seal` again. The canoe is a plain strip canoe, with
low ends and no decoration, so that it does not copy a Native canoe.

| File | Seed | Size | Prompt |
|---|---|---|---|
| `h-canoe` | 721 | 1408 by 768 | One cedar strip canoe pulled up on a pebble shore with a fishing rod leaning against it and a small wicker creel beside it. Seen from the side. It came out gray, so I moved its inks to brown. |
| `h-trout` | 741 | 1152 by 640 | One rainbow trout seen exactly from the side, silver green back, a rose pink stripe, small dark spots. |
| `h-pie` | 742 | 1024 by 768 | One whole cherry pie with a woven lattice crust in a blue enamel pie dish. Seen from the front and a little above. |
| `h-campfire` | 722 | 1152 by 896 | One small campfire of crossed logs inside a ring of stones, calm orange and gold flames, a blue enamel coffee pot beside it. Seen from the front. |
| `h-picnic` | 722 | 1152 by 896 | One open wicker picnic basket on a folded red and cream checked blanket with a loaf of bread, two pears and a blue thermos. Seen from the front. |

### Halloween to Thanksgiving

Made on 2026-12-25. The crescent moon, the smoke and the flag are code. The fog is `w-mist` again.

| File | Seed | Size | Prompt |
|---|---|---|---|
| `h-lanterns` | 722 | 1280 by 896 | Three friendly jack-o'-lanterns of different sizes side by side, carved with simple happy smiling faces with triangle eyes, warm yellow light inside. Nothing scary. Seen from the front. |
| `h-bat` | 741 | 1152 by 768 | One small round friendly brown bat with wide open wings and big ears, smiling gently, cute and not scary. Seen from the front. |
| `h-laurel` | 723 | 1024 by 1024 | One plain round wreath of green laurel leaves, simple and quiet, no ribbon, no berries. Seen straight from the front. I made its green lighter, so that it shows against the meadow. |
| `h-maple` | 722 | 1408 by 768 | One branch of vine maple in October reaching in from the right to the left, leaves in bright red, orange and gold. |
| `h-pumpkins` | 723 | 1280 by 896 | A pile of autumn pumpkins and squash, orange, cream and slate green, with a few red vine maple leaves around them. Not carved. Seen from the front. |
| `h-turkey` | 721 | 1152 by 1024 | One wild turkey walking in profile with its bronze and rust tail feathers fanned. Seen from the side. |
| `h-acorn` | 741 | 1024 by 1024 | Two acorns with their caps on a short oak twig with two russet leaves. Seen from the side. |
