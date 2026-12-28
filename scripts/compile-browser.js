import { join } from 'node:path';
import { build } from 'vite';

// Bundle an offline browser entry without loading the site's routes or public files.
export function compileBrowserModule( entry, outDir, entryFileNames, { alias, define, plugins = [], profile } = {} ) {

	const root = join( import.meta.dirname, '..' );
	const createPlugins = () => plugins.map( create => create() );
	return build( {
		root, configFile: false, publicDir: false, logLevel: 'error', base: './',
		resolve: { alias }, define,
		plugins: [ profile?.(), ...createPlugins() ], worker: { format: 'es', plugins: createPlugins },
		build: {
			outDir, target: 'esnext', minify: false,
			rolldownOptions: {
				input: join( root, entry ), preserveEntrySignatures: 'strict',
				output: { entryFileNames },
			},
		},
	} );

}
