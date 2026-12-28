import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { readVegetationPrototypePack } from 'aezakmi/world/vegetation';
import { bakeTreeImpostors } from '@aezakmi/library/authoring';
import { spruceType, needleCutoff, needleAO, impostorCutoff } from '../scenes/thaw/WinterStand.js';
import { growTrees } from './thaw-forest.js';

// A subpixel twig can leave a few detached samples that read as leaves
// against the sky. Keep the connected trunk and crown in each bare view.
// Only remove coverage, so the fitted contours still enclose every mip.
function winterSilhouette( { albedo, normal, mask }, { frameSize, cutoff } ) {

	const width = Math.sqrt( mask.length );
	const visited = new Uint8Array( mask.length );
	for ( let y = 0; y < width; y += frameSize ) for ( let x = 0; x < width; x += frameSize ) {

		let crown = [];
		function prune( pixels ) {

			for ( const i of pixels ) {

				albedo.fill( 0, i * 4, i * 4 + 4 );
				normal.fill( 0, i * 4, i * 4 + 4 );
				mask[ i ] = 0;

			}

		}
		for ( let v = y; v < y + frameSize; ++ v ) for ( let u = x; u < x + frameSize; ++ u ) {

			const start = v * width + u;
			if ( visited[ start ] || albedo[ 4 * start + 3 ] < cutoff * 255 ) continue;
			const branch = [ start ];
			visited[ start ] = 1;
			for ( const i of branch ) {

				const row = Math.floor( i / width ), col = i % width;
				for ( let b = Math.max( y, row - 1 ); b <= Math.min( y + frameSize - 1, row + 1 ); ++ b )
					for ( let a = Math.max( x, col - 1 ); a <= Math.min( x + frameSize - 1, col + 1 ); ++ a ) {

						const j = b * width + a;
						if ( visited[ j ] || albedo[ 4 * j + 3 ] < cutoff * 255 ) continue;
						visited[ j ] = 1;
						branch.push( j );

					}

			}
			if ( branch.length > crown.length ) {

				prune( crown );
				crown = branch;

			} else prune( branch );

		}
		if ( ! crown.length ) throw Error( 'Empty winter silhouette' );

	}

}

const source = await growTrees();
await import( new URL( '../../archviz/test/headless.mjs', import.meta.url ) );
const bytes = await bakeTreeImpostors( source, {
	textureRoot: new URL( '../scenes/thaw/public/', import.meta.url ), mapTextures: null,
	foliage: name => spruceType( name ) ? { alphaTest: needleCutoff, ao: needleAO } : null,
	cutoff: impostorCutoff,
} );
const { impostorAtlases, impostorShapes } = readVegetationPrototypePack( bytes, { materializeLeaves: false, requireImpostors: true } );
for ( const [ name, pages ] of impostorAtlases )
	if ( ! spruceType( name ) ) winterSilhouette( pages, impostorShapes[ name ] );
writeFileSync( new URL( '../scenes/thaw/bake/trees.aezp', import.meta.url ), gzipSync( bytes, { level: 9 } ) );
console.log( 'Baked winter prototypes and relightable impostors' );
