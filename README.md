# Aezakmi demos

[Thaw](scenes/thaw/README.md) is a winter river walk reconstructed from a photograph. Open `/thaw/` and press **P** for a guided walk, or click to look around and use **WASD**. The site root opens Thaw.

[Neon City](scenes/neon-city/README.md) is a rainy street scene with an interactive roadster. Open `/neon-city/`, drag to orbit and scroll to zoom. **L** and **R** open the doors. **W** folds the windstopper. See the [model credits](scenes/neon-city/CREDITS.md) before publishing.

## Run locally

Use Node.js 22.15 or later and a WebGPU browser. Keep the Aezakmi checkout at `../aezakmi`. For a fresh checkout, install the engine workspace and then the demo dependencies.

```sh
(cd ../aezakmi && npm ci)
npm ci
npm run dev
```

The repository includes the baked scene. Blender and Rust are only needed for rebaking. Run `npm run bake:thaw -- --check` to verify the saved packs and lighting, and `npm run test:thaw-gpu` to check the camera path and surrounding views.

## Build and serve

Run `npm run build` and `npm run preview` to test the static site. Serve the contents of `dist/` over HTTPS or localhost. The built site includes the engine, WebAssembly, textures and scene packs. Recordings in `target/thaw/`, Blender source files and build caches stay out of the site.

Each demo has an entry at `scenes/<name>/index.html`. Vite discovers these entries at startup. Declare local packs and shared textures in the demo's `bake/assets.js` so development and production use the same URLs.
