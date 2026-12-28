import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { defineConfig, normalizePath } from 'vite';
import { resolveSceneAssets } from '@aezakmi/baker';
import { sharedAssetRoot } from '@aezakmi/library/authoring';

const root = join( import.meta.dirname, 'scenes' );
const sharedDir = resolve( fileURLToPath( sharedAssetRoot ) );
const packages = resolve( sharedDir, '../..' );

export default defineConfig( async ( { command, isPreview } ) => {

	const entries = [ join( root, 'index.html' ) ];
	const assets = new Map( [
		[ 'ProcThreeTree-LICENSE.txt', join( import.meta.dirname, 'ProcThreeTree-LICENSE.txt' ) ],
		[ 'LICENSE', join( packages, 'LICENSE' ) ],
		[ 'THIRD_PARTY_NOTICES.md', join( packages, 'THIRD_PARTY_NOTICES.md' ) ],
		[ 'library/public/texture-license.txt', join( sharedDir, 'texture-license.txt' ) ],
		[ 'baker/vendor/meshoptimizer/LICENSE.md', join( packages, 'baker/vendor/meshoptimizer/LICENSE.md' ) ],
	] );

	// Expose each demo's declared packs under its route and shared textures once.
	for ( const name of readdirSync( root ) ) {

		const directory = join( root, name );
		const entry = join( directory, 'index.html' );
		if ( ! existsSync( entry ) ) continue;
		entries.push( entry );
		const recipe = join( directory, 'bake/assets.js' );
		if ( ! existsSync( recipe ) ) continue;
		const { sceneAssets } = await import( pathToFileURL( recipe ).href );
		const { local, shared } = resolveSceneAssets( join( directory, 'public' ), sharedDir, await sceneAssets() );
		for ( const [ file, path ] of local ) assets.set( name + '/' + file, path );
		for ( const [ file, path ] of shared ) assets.set( file, path );

	}

	return {
		root,
		appType: 'mpa',
		base: './',
		publicDir: false,
		define: { __AEZAKMI_GPU_PROFILING__: command === 'serve' && ! isPreview },
		optimizeDeps: { exclude: [ 'jolt-physics', 'aezakmi', '@aezakmi/library' ] },
		server: { fs: { allow: [
			import.meta.dirname, sharedDir,
			...[ 'engine/src', 'library/runtime', 'library/shared', 'library/materials', 'node_modules/jolt-physics' ]
				.map( name => join( packages, name ) ),
		] } },
		worker: { format: 'es' },
		build: {
			outDir: join( import.meta.dirname, 'dist' ),
			emptyOutDir: true,
			rolldownOptions: { input: entries },
		},
		plugins: [ {
			name: 'demo-assets',
			configureServer( server ) {

				server.middlewares.use( ( req, res, next ) => {

					const path = assets.get( req.url.slice( 1 ).split( '?' )[ 0 ] );
					if ( path ) {

						const target = normalizePath( relative( root, path ) );
						req.url = target.startsWith( '../' ) ? '/@fs/' + normalizePath( path ) : '/' + target;

					}
					next();

				} );

			},
			generateBundle() {

				for ( const [ fileName, path ] of assets ) {

					this.addWatchFile( path );
					this.emitFile( { type: 'asset', fileName, source: readFileSync( path ) } );

				}

			},
		} ],
	};

} );
