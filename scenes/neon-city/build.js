import { build } from 'vite';
import { roadsterPage } from './bake/assets.js';
import { files } from './src/files.js';
import { readFile, mkdir, writeFile } from 'node:fs/promises';

// A private, self-contained preview. The car stays local even when opened from file://.
const embedded = {};
for ( const [ key, file ] of Object.entries( { ...files, model: roadsterPage() } ) ) {

	const mime = file.endsWith( '.aezp' ) ? 'application/octet-stream' : 'image/webp';
	embedded[ key ] = 'data:' + mime + ';base64,' + await readFile( 'public/' + file, 'base64' );

}
const { output } = await build( {
	define: { 'import.meta.env.NEON_CITY_ASSETS': JSON.stringify( embedded ) },
	configFile: false, publicDir: false,
	build: {
		target: 'esnext', write: false, minify: false,
		lib: { entry: 'src/main.js', name: 'NeonCity', formats: [ 'es' ] },
		rolldownOptions: { output: { codeSplitting: true } },
	},
} ).then( results => results[ 0 ] );
const template = await readFile( 'index.html', 'utf8' );
const credits = ( await Promise.all( [ 'public/texture-license.txt', 'node_modules/aezakmi/../LICENSE', 'node_modules/aezakmi/../THIRD_PARTY_NOTICES.md' ].map( name => readFile( name, 'utf8' ) ) ) ).join( '\n\n' );
// Keep the lazy profiler as a native module. Flattening it into the entry
// causes an await cycle during WebAssembly initialization. Blob URLs let the
// browser share the same engine module without fetching any external files.
const css = output.filter( item => item.type === 'asset' && item.fileName.endsWith( '.css' ) ).map( item => item.source ).join( '\n' );
const embedPoster = async file => 'data:image/avif;base64,' + await readFile( file, 'base64' );
const poster = await embedPoster( 'postcard.avif' );
const portrait = await embedPoster( 'postcard-portrait.avif' );
const modules = output.filter( chunk => chunk.type === 'chunk' );
function source( chunk ) {

	let code = chunk.code;
	for ( const file of [ ...chunk.imports, ...chunk.dynamicImports ] ) {

		code = code.replaceAll( JSON.stringify( './' + file ), JSON.stringify( file ) );

	}
	return code.replaceAll( '</script', '<\\/script' );

}
const chunks = Object.fromEntries( modules.filter( chunk => ! chunk.isEntry ).map( chunk => [ chunk.fileName, source( chunk ) ] ) );
const script = `<script>
{
	const imports = {};
	for ( const [ name, body ] of Object.entries( ${ JSON.stringify( chunks ) } ) )
		imports[ name ] = URL.createObjectURL( new Blob( [ body ], { type: 'text/javascript' } ) );
	const map = document.createElement( 'script' );
	map.type = 'importmap';
	map.textContent = JSON.stringify( { imports } );
	document.head.append( map );
}
</script>
<script type="module">${ source( modules.find( chunk => chunk.isEntry ) ) }</script>`;
await mkdir( 'dist', { recursive: true } );
await writeFile( 'dist/index.html', template
	.replace( './postcard.avif', () => poster )
	.replace( './postcard-portrait.avif', () => portrait )
	.replace( '</head>', () => '<style>' + css + '</style></head>' )
	.replace( '<!--credits-->', () => credits.replaceAll( '&', '&amp;' ).replaceAll( '<', '&lt;' ) )
	.replace( '<script type="module" src="./src/main.js"></script>', () => script ) );
