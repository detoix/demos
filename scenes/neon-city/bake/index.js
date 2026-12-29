import { readFileSync } from 'node:fs';
import { compileAssetCatalog, publishAssetCatalog, summarizeAssetTransfer } from '@aezakmi/baker';
import { readGLBChunks } from 'aezakmi/loaders/gltf';
import { recipe, root, settings, source } from './assets.js';

const bytes = Uint8Array.from( readFileSync( new URL( source, root ) ) );
const { json } = readGLBChunks( bytes.buffer );
const keys = {};
for ( const name of [ 'Door.L', 'Door.R', 'Windstopper' ] ) {

	const index = json.nodes.findIndex( node => node.name === name );
	if ( index < 0 ) throw Error( 'Missing roadster pivot ' + name );
	keys[ 'node/' + index ] = name;

}
json.animations.forEach( ( clip, i ) => { keys[ 'clip/' + i ] = clip.name; } );
const catalog = await compileAssetCatalog( [
	{ id: 'mx5', group: 'roadster', model: { keys }, bytes },
], { quantize: settings, optimizeImages: true } );
catalog.manifest.recipe = recipe( catalog.manifest, catalog.files.get( catalog.manifest.assets.mx5.page ) );
publishAssetCatalog( new URL( 'delivery/', root ), catalog, { check: process.argv.includes( '--check' ) } );
console.table( summarizeAssetTransfer( catalog, { roadster: [ 'mx5' ] } ) );
