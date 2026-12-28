import { fileURLToPath } from 'node:url';
import { bakeGIBlock, bakeGroundVisibility, buildCellIndex, extractHeightfieldTriangles, extractStaticTriangles, mergeTriangles, publishPackedGIScene } from '@aezakmi/baker';
import { daylight, daylightTimes } from '../Daylight.js';
import { floorGrid } from '../GroundLayout.js';
import { winterFloor } from './winterFloor.js';
import { winterPlants } from './winterLight.js';

const outDir = fileURLToPath( new URL( '../public/gi/', import.meta.url ) );
const originXZ = [ -72, -96 ], sizeXZ = [ 144, 144 ];

// Light tracing uses the linear reflectance of each deposit before shade,
// grain or the cold tint from the winter sky.
function reflectance( height, snow, contacts, x, z ) {

	// Litter and wear reduce snow cover and expose darker soil.
	// Visibility is already traced by the bounce rays.
	const { origin, originZ, texel, res } = floorGrid;
	const u = Math.floor( ( x - origin ) / texel ), v = Math.floor( ( z - originZ ) / texel );
	const melt = u >= 0 && u < res && v >= 0 && v < res ? contacts[ 2 * ( v * res + u ) + 1 ] / 255 : 0;
	const d = ( .62 * x - z ) / Math.hypot( 1, .62 );
	const ice = Math.max( 0, Math.min( 1, ( snow( x, z ) - .78 * melt - .24 ) / .54 ) );
	const stone = d > 9 && d < 21 ? [ .19, .17, .15 ] : [ .113, .081, .06 ];
	const dry = Math.max( 0, Math.min( 1, height( x, z ) / .16 ) );
	const duff = Math.min( 1, melt / .69 ) * dry;
	return stone.map( ( c, i ) => {

		const albedo = c * ( .5 + .5 * dry ) * ( 1 - duff ) + [ .11, .069, .03 ][ i ] * duff;
		return albedo * ( 1 - ice ) + [ .72, .79, .84 ][ i ] * ice;

	} );

}

// Trace short-range visibility on the same receivers sampled by the snow
// shader. Ground and GI use the same frozen objects and the same cutouts.
export function prepareLight( { height, snow, stand, brush, timber, boxes, models, shootsByType, rand } ) {

	const objects = mergeTriangles( [ winterPlants( stand, brush, models, shootsByType ), extractStaticTriangles( timber ) ] );
	const { origin, originZ, texel, res } = floorGrid;
	const heights = new Float32Array( res * res );
	for ( let j = 0; j < res; ++ j ) for ( let i = 0; i < res; ++ i )
		heights[ j * res + i ] = height( origin + ( i + .5 ) * texel, originZ + ( j + .5 ) * texel );
	const contacts = bakeGroundVisibility( { ...floorGrid, heights }, objects, 3.2 );
	return { height, snow, objects, contacts: winterFloor( contacts, stand, boxes, rand ) };

}

export function bakeLight( { height, snow, objects, contacts }, { check = false } = {} ) {

	const times = daylightTimes(), sunDirs = times.map( t => daylight( t ) );
	const terrain = extractHeightfieldTriangles( {
		originXZ, sizeXZ, step: .5, heightAt: height,
		albedoAt: ( x, z ) => reflectance( height, snow, contacts, x, z ),
	} );
	// Sample the same metre grid during baking and shading, particularly
	// where the shelf drops abruptly at the lip of the opposite bank.
	const heightAt = ( x, z ) => Math.round( Math.max( 0, height( x, z ) ) * 1000 ) / 1000;
	const cols = sizeXZ[ 0 ] + 1, rows = sizeXZ[ 1 ] + 1;
	const heights = Array.from( { length: cols * rows }, ( _, i ) =>
		heightAt( originXZ[ 0 ] + i % cols, originXZ[ 1 ] + Math.floor( i / cols ) ) );
	const heightGrid = { originXZ, sizeXZ, cols, rows, heights };
	const light = {
		triangles: mergeTriangles( [ terrain, objects ] ),
		times, sunDirs, bounces: 3, overcast: true, indirectGain: 1.24, waterY: 0, heightFollow: true, heightAt,
	};
	const blocks = [
		bakeGIBlock( {
			...light, id: 'thaw-base', key: 'base', level: 0, samples: 80, seed: 12311,
			origin: [ originXZ[ 0 ], -.5, originXZ[ 1 ] ], step: [ 4, 4, 4 ], dims: [ 37, 6, 37 ], fade: [ 4, .55, 4 ],
		} ),
		bakeGIBlock( {
			...light, id: 'thaw-bar', key: 'bar', level: 1, samples: 144, seed: 12312,
			origin: [ -16, -.5, -32 ], step: [ 1, .75, 1 ], dims: [ 41, 7, 49 ], fade: [ 3, .45, 3 ],
		} ),
		// The river grid ends at z=16. Continue at the same spacing around
		// the shelter, with enough vertical samples to clear the roof ridge.
		bakeGIBlock( {
			...light, id: 'thaw-hut', key: 'hut', level: 1, samples: 160, seed: 12313,
			origin: [ -16, -.5, 16 ], step: [ 1, .75, 1 ], dims: [ 21, 12, 17 ], fade: [ 3, .45, 1 ],
		} ),
	];
	const cellIndex = buildCellIndex( blocks, { originXZ, sizeXZ, cellSize: 4 } );
	return publishPackedGIScene( {
		worldStates: [ 'default' ], times, sunDirs, normalBias: .2,
		blocks, cellIndex, heightGrid, outDir, check,
	} );

}
