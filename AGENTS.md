# Building an Aezakmi demo

Keep each demo in `scenes/<name>/`. Build with Aezakmi and shared utilities, independently of every other scene. Leave the engine and sibling projects unchanged unless asked.

## Compose the walk

Use photos only as references. Match eye height, field of view, horizon, silhouettes and depth. Walk through real geometry early to check parallax. Share baseline and progress renders from identical cameras and daylight.

Give every direction a distinct view while preserving the reference framing.

## Source assets offline

Check `../aezakmi/library/ASSETS.md` before modelling.

- **ProcThreeTree** — Use its models and exporter for vegetation. Use `../archviz/tools/tree-generator` for clustered trees and shrubs. Save species, seed and recipe.
- **animaJS** — wildlife from `../animaJS/assets/`. Check rigs, motion and distant meshes.
- **Ara 3D Gen** — people and garments from `../3d-gen/public/assets/catalog.json`. Save character settings and clips.
- **NVIDIA SimReady** — USD props and equipment. Verify scale and materials.
- **Textures** — Try image generation models such as Codex’s built-in ImageGen before writing custom procedural code for gravel, soil, bark or snow. Request a seamless, straight-on view with even lighting and no cast shadows. Check the tiled result for seams, repetition and real-world scale in the scene. Save the prompt and selected source image.

Match season and setting. Record versions, credits, modifications and licenses. Include baked outputs so site builds need no generators.

## Bake and render

- Keep editable `.blend` files in `authoring/`. Use pinned BlenderCLI and the Rust baker. Declare packs and textures in `bake/assets.js`. Bake indirect colour bounce into probes. Include the sky state for overcast scenes. Keep sunlight and shadows dynamic.
- Choose GI geometry independently of runtime LOD. Preserve light-blocking shapes and gaps. Trace ground and object contacts against placed geometry. Add canopy sky occlusion where foliage blocks light.
- Cover the whole walk with probes. Densify around landmarks and check transitions between grids.
- Separate materials by surface. Use scans, normal maps and variable roughness. Vary ground cover with moisture, wear and nearby plants.
- Match species and season across mesh LODs and impostors. Preserve the exporter’s shade-to-tip colours and vary tint per instance. Check bark, foliage, transmission and cutout coverage in colour and shadow passes.
- Tune haze, light shafts, exposure and colour to the reference. Scale effects and water quality for weak GPUs.
- **Combine instancing, cluster selection and continuous LOD** across repeated scenery. Reuse a few prototypes, vary transforms and batch compatible draws. Bake mesh clusters and spatial hierarchies. Select detail independently per view.
- **Wind moves only trees carrying leaves or needles.** Apply the same rule to every LOD, impostor and shadow.
- Bake relightable multi-angle impostors offline from full-detail geometry with cutout coverage. Reuse one atlas per prototype across scenes, defaulting to 128 px per view. Verify silhouettes, instance counts and fades in main and reflected draws.

## Verify

- Run the bake check and `npm run build`. Test WebGPU mouse look, WASD, touch, guided walk, reset and water flow.
- **Main-view triangle budget after frustum and occlusion culling is 500K on average and 1M maximum.** Report shadows, reflections, refraction and the all-pass peak separately.
- Compare the same walk and a full turn at 5120 × 2880 with 5× CPU throttling. Report CPU and GPU median and p95 frame times plus draw calls.
