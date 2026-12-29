# Thaw

A walk based on a single winter river photograph. The opening camera uses a 45° vertical field of view and a 16∶9 frame. The channel depth, distances and terrain outside that frame are estimates. The photograph is only a composition reference. The scene uses no pixels from it.

Turn around at the start and follow the tracks through the gate to the shelter. Walk up to the closed door or around the outside. From the shingle, the bare alder marks the upstream bend and the fallen tree marks the downstream bar. These surroundings are imagined beyond the photograph. The mountains are distant scenery. The walk stays on the near bank.

Run `npm run dev` from the demos root and open `/thaw/` in a WebGPU browser.

- **P** starts the 13-second walk. Press it again or move to take control.
- **R** restores the original position, view and daylight.
- Click the scene once to look around with the mouse. **Esc** releases the cursor. If pointer lock is unavailable, drag to look.
- Use **WASD** to walk, **Shift** to run and **Space** to jump. On a touchscreen, drag the stick to walk and swipe the scene to look around.
- Hold **[** or **]** to change the hour. Under full cloud cover the sky and its reflected light brighten or dim together.

## Authoring

Edit `authoring/River.blend` for the terrain, snow and linked vegetation placements. Keep the terrace grid aligned, sculpt vertically and paint the point attribute `snow` in the range 0–1. Move plant objects in world space, turn them around Z or scale their height. Linked plant meshes show the branch structure and ground cover. The two flood-damaged alders, driftwood, shelter and pasture rails are editable in `authoring/wood.blend`. Keep the collision markers aligned with the walls, door, step, woodpile and fence. The walk reads these boxes and the exported trunk radii.

Run these from the project root with the sibling Aezakmi checkout, its pinned BlenderCLI v0.4.0, installed dependencies and a working Rust toolchain.

```sh
node scenes/thaw/bake/index.js
node scenes/thaw/bake/index.js --check
node scripts/thaw-budget.js
```

The first command reads the saved Blender files and builds the terrain, linked placements, gravel, water geometry, distant relief and three-bounce probe grids. The second verifies the outputs. The last uses the project's offline WebGPU runner to check every frame of the guided camera path at 30 fps plus 816 surrounding views in four viewport sizes. It walks the gate and hut circuit and checks that the door, logs, wall and fence block movement. The one-million triangle warning covers the main view including depth and coverage. The report lists the peak across all passes separately. The test inspects indexed instance counts in the main and reflected draws. It checks that the two cameras use separate command buffers, that both draw fitted trees and shrubs, and that live geometry and its impostor both enter a fade during the continuous walk. A low-resolution reflection can select impostors for the entire stand.

The optional `--author` switch **replaces both Blender files** from the original generation scripts. Save manual edits separately before using it.

## Indirect lighting

Aezakmi’s Rust baker traces the Blender terrain, shelter, deadwood and placed winter vegetation at twelve sun positions and under a diffuse overcast sky. The bake uses the exported shadow meshes, per-plant colours and the measured colour and coverage of each spruce spray. Probe grids use 4 m spacing over the valley and 1 m horizontal spacing around the river and hut. The default weather disables direct sunlight and shadow maps. The renderer reads one sky sample per grid and scales it with live sky irradiance. Clear weather uses the twelve sun positions.

The ground atlas pairs traced visibility with litter and melt at 6.25 cm spacing. The bake places worn snow around trunks, the fence feet and the shelter using the exported positions and collision boxes. Boot prints follow two paths in `bake/winterFloor.js`. A separate atlas records contacts on the shelter, rails and driftwood. Six finishes distinguish timber, wet wood, stone, iron, snow and glass. Spruce crowns attenuate sky light. Automatic quality adjusts rendering and water during play. The capture camera keeps a fixed resolution.

The offline horizon bake projects layered ridges into `ridges.png`. The sky shader samples the panorama by direction and scales it with daylight. The nearer slopes, river bends and trees use scene geometry.

## Białka river

The water bake samples the Blender terrain every 6.25 cm across a 128 × 12 m strip. It estimates the share of flow passing each point from the channel depth and marks shallows and constrictions. The intersection of each full-detail cobble with the water surface seeds a short wake along the downstream flow. The two channels guide moving foam toward decreasing river coordinates, left in the opening view. Rebuild after sculpting the riverbed or changing the stone scatter.

`stones.aezp` stores 31,299 placements, five shared cobbles with four detail levels each and one hierarchy of 125 cells. The [scatter recipe](bake/stones.js) converts the former 42, 19 and 9.5 pixel bands to nominal errors using a two-unit diameter. These are tuning values. The contact mask is baked into `terrace.aezp`. [Stones.js](Stones.js) supplies the mineral material and adds the whole bank with `loadPlacements`.

`river.aezp` contains the Rust-compiled water grids, the current map and a 1.76 m gravel tile. RGB stores mineral colour and baked occlusion. Linear alpha stores the same pebbles’ height over an 8 cm range for surface normals. The bank and submerged bed share this material. Instanced stones darken and become glossier in the damp band along the shore. One 128² FFT band supplies ripples. Planar reflections, refraction and sky colour follow the live camera and daylight.

## Vegetation and materials

ProcThreeTree supplies the living vegetation. The two flood-damaged alders and loose deadwood are authored separately in Blender.

- `terrace.aezp` holds the Blender placements, cell hierarchies, timber and ground meshes. The 3,237 trees and shrubs share 16 models in `trees.aezp`. Aezakmi’s `createForestField` selects clustered branches, continuous foliage detail and instanced meshes separately for the main and reflected views. Each view uses its native resolution to evaluate screen error per placement.
- Black Alder, Silver Birch and Norway Spruce use four seeds each. Two Red Osier Dogwood forms, Purple Willow and Common Hazel fill the thickets. The winter pass anchors the exported shoots along branches, then repacks the cluster bounds and shadow geometry. The shared baker renders 16 views per model from full-detail wood and shoots. Each view packs albedo, coverage, normals, ambient occlusion and a foliage mask into `trees.aezp`. The renderer uploads the atlases and lights them as the sky changes. Each species has its own ProcThreeTree bark, normals and roughness. Bare shoots use bark. Only spruce sways and transmits light. Its four cutout sprays come from ProcThreeTree’s `paintConifer`. The exporter ranks buds by exposure. The four sprays range from cool, shaded growth to brighter outer tips, with a separate tint for each tree. The pack stores the needle cutoff and ambient occlusion per spruce prototype. The shared renderer applies both to regular and peripheral branches, including during LOD transitions.
- The 2,735 smaller plants share 17 models. Grey Willow, Silver Birch saplings and Black Alder roots use three cuts per plant. Tufted Hairgrass and Common Reed use one. The cuts share a plant transform with three fading detail levels.

Only Norway spruce retains foliage in winter. Its meshes, shadows and impostors respond to wind. Bare trees, shrubs and ground cover stay still. Each bare shoot attaches directly to exported wood. The offline bake keeps the largest connected silhouette in each bare view to remove detached twig samples. On the far bank, alder roots follow the steepest exposed step in the survey. The shoulder of each root bends out into the channel.

The ordinary bake uses the saved models. To regenerate them, install dependencies in the sibling `archviz/tools/tree-generator` checkout (archviz 9ff67fd4, Three.js r187) and use the sibling ProcThreeTree 2.26.0 checkout (39400a26). The tree exporter uses its WebGPU host to bake the impostor atlases and fit their outlines offline. These commands regenerate model sources and **replace both Blender files**.

```sh
node scripts/thaw-understory.js
node scripts/thaw-prototypes.js
npm run bake:thaw -- --author
```

ProcThreeTree is MIT licensed, copyright 2026 SamG-Coder and contributors. See its [license](../../ProcThreeTree-LICENSE.txt) and the Aezakmi third-party notices for shared assets.
