# Aezakmi demos

[Thaw](scenes/thaw/README.md) is a winter river walk reconstructed from a photograph. Open `/thaw/` and press **P** for a guided walk, or click to look around and use **WASD**. The site root opens Thaw.

[Neon City](scenes/neon-city/README.md) is a rainy street scene with an interactive roadster. Open `/neon-city/`, click to look around and use **WASD** to walk. **P** starts a guided walk and **R** returns to the car. **J** and **L** open the doors. **K** folds the windstopper. See the [model credits](scenes/neon-city/CREDITS.md) before publishing.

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

## Cloudflare Pages

Deploy `main` from the repository root with no framework preset. Set the build command to `npm run build:cloudflare` and the output directory to `dist`. Set `NODE_VERSION=24` and `SKIP_DEPENDENCY_INSTALL=1`. Store `AEZAKMI_READ_TOKEN` as an encrypted secret with read-only Contents access to the private engine repository. Only provide it to trusted builds.

[The Pages script](scripts/build-pages.sh) downloads the engine commit in [aezakmi.rev](aezakmi.rev), installs both lockfiles in a temporary workspace and builds the static site. To update the engine, push the tested engine commit first, run `git -C ../aezakmi rev-parse HEAD > aezakmi.rev` here and commit the pin with the matching demo changes.
