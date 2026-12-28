import { build } from 'vite';
import { files } from './bake/assets.js';
import { readFile, mkdir, writeFile } from 'node:fs/promises';

// A private, self-contained preview. The car stays local even when opened from file://.
const embedded = {};
for ( const [ key, file ] of Object.entries( files ) ) {

	const mime = file.endsWith( '.glb' ) ? 'model/gltf-binary' : 'image/webp';
	embedded[ key ] = 'data:' + mime + ';base64,' + await readFile( 'public/' + file, 'base64' );

}
const { output } = await build( {
	define: { 'import.meta.env.NEON_CITY_ASSETS': JSON.stringify( embedded ) },
	configFile: false, publicDir: false,
	build: {
		target: 'esnext', write: false, minify: false,
		lib: { entry: 'src/main.js', name: 'NeonCity', formats: [ 'es' ] },
		rolldownOptions: { output: { codeSplitting: false } },
	},
} ).then( results => results[ 0 ] );
const template = await readFile( 'index.html', 'utf8' );
const credits = ( await Promise.all( [ 'public/texture-license.txt', 'node_modules/aezakmi/../LICENSE', 'node_modules/aezakmi/../THIRD_PARTY_NOTICES.md' ].map( name => readFile( name, 'utf8' ) ) ) ).join( '\n\n' );
const script = output.find( chunk => chunk.isEntry ).code.replaceAll( '</script', '<\\/script' );
await mkdir( 'dist', { recursive: true } );
await writeFile( 'dist/index.html', template
	.replace( '<!--credits-->', () => credits.replaceAll( '&', '&amp;' ).replaceAll( '<', '&lt;' ) )
	.replace( '<script type="module" src="./src/main.js"></script>', () => '<script type="module">' + script + '</script>' ) );
