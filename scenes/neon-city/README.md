# Neon City

Open `/neon-city/` on the demos site. From the demos root, run `npm run dev` or `npm run build`. The commands below run from `scenes/neon-city/`.

[Open the standalone preview](dist/index.html) in a WebGPU browser or run `npm run dev` for the local Vite project at [127.0.0.1:5176](http://127.0.0.1:5176/). Run only one instance on that port. The packages in this private study link to the installed Aezakmi workspace under ~/Work. The preview needs no external requests. See [credits and the source model caveat](CREDITS.md) before publishing.

Click to look around and press Escape to release the mouse. Walk with WASD, hold Shift to run and press Space to jump. P starts a guided walk past the car. Move or press P again to take over. R or Home returns to the start. J and L move the left and right doors independently. K folds the windstopper. On a touchscreen, drag the stick to walk and swipe the scene to look around.

The [final film](exports/Neon-City-MX5-Orbit-1080.mp4) uses 540 frames at 30 fps. Both passes render at 1080 × 1080. The orbit holds a 6.72 m radius, 1.63 m camera height and 43° vertical field of view. The camera targets a point 0.888 m above the road. Both original one-second door clips play forward at 0.6 seconds and backward at 16.4 seconds. The film is silent. The first take is retained separately.

## Implementation

- `src/roadster.js` loads the roadster from its compiled asset page, illuminates the lamp parts, and batches solid geometry by hinge. Original animation targets and transparent objects remain separate. The road's reflection draws its own coarser car.
- `bake/roadster.py` exports the GLB from the Blender file in the separate `MX5-NB` authoring directory, including a 31,768-triangle reflection mesh for the 180,674-triangle opaque body. Set `MX5_BLEND` to the path of `MX5-Roadster.blend` before running the command at the top of the script.
- `src/viaduct.js` builds a fictional street in metres. The surrounding architecture is composed into static groups. Fixed local lights are packed once. The scene skips shadow cascades because the sun is below the horizon and uses the engine’s default selective depth prepass to reduce overdraw.
- `src/aggregate.js` packs normal components and grain from the library's asphalt textures into RGB. Alpha holds a tileable height field for the puddles.
- `src/main.js` captures the street from the parked car once for the paint and mirrors. The wet road shares a filtered planar capture that refreshes as the camera or doors move. Its opaque pass excludes glass. The cubemap approximates reflections from a single location. The live mirror is 46% of the internal scene dimensions. The film raises this to 100%.

## Reproduction

After exporting the GLB run `node bake/index.js` here to update the roadster catalog. Use `node bake/index.js --check` to verify its contents. Use `npm run build` for the private HTML file and `npm test` for the isolated WebGPU smoke check. For offline film frames run `node orbit.js` and pass the printed temporary directory to `bash encode.sh`. Set a new output name in the script before recording another take. The recorder verifies camera and render dimensions. Chromium with hardware WebGPU and FFmpeg with libx264 are required.

## POCO X7 Pro at 60%

The finished interactive scene ran on the phone's ARM GPU in Chrome through USB ADB. `node poco.js 1280x720 720x1280` opens a temporary tab and feeds the local HTML through Chrome's request interception. The test removes the forwarding port and closes only its own tab. Fixed canvas dimensions measure both orientations without changing display settings.

After 30 warmup frames, the benchmark times 120 submissions and GPU completions using hardware timestamps. A separate 120-interval playback measures frame pacing at a 30 fps target. Both move the camera through a short arc with the doors closed. The full film uses a separate offline trajectory. Totals include the road capture. The main view includes about 257,000 triangles, of which the Mazda contributes 199,978.

| Output | Internal | CPU median / p95 (ms) | GPU median / p95 (ms) | FPS | Missed slots | Mean / peak triangles |
| --- | --- | --- | --- | --- | --- | --- |
| [1280 × 720](checks/final/poco-1280x720-60.json) | 768 × 432 | 13.2 / 14.8 | 21.89 / 24.31 | 30.02 | 0 | 481,013 / 490,574 |
| [720 × 1280](checks/final/poco-720x1280-60.json) | 432 × 768 | 12.7 / 14.4 | 21.95 / 24.77 | 29.95 | 0 | 492,537 / 494,672 |
| [750 × 1382](checks/final/poco-750x1382-60.json) | 450 × 829 | 13.8 / 15.2 | 23.07 / 26.28 | 30.02 | 0 | 492,537 / 494,672 |
| [2712 × 1220](checks/final/poco-2712x1220-60.json) | 1627 × 732 | 14.0 / 14.9 | 45.02 / 52.30 | 21.31 | 49 | 481,073 / 491,054 |

The table predates the coarser car in the reflection. The 750 × 1382 view now draws about 346,000 triangles per frame.

The actual Chrome viewport was 375 × 691 CSS pixels. The phone preset uses Aezakmi's capped 2× output density, giving the third row. The last row is a stress test at the panel's full landscape output. These are short runs. They do not measure sustained thermal performance.
