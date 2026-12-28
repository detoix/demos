import { standTypes } from './WinterStand.js';
import { brushTypes } from './WithyLayout.js';
import { decodeCompiledVertexMesh, takePackEntries } from 'aezakmi/geometry';
import { decodeVegetationPlacements } from '@aezakmi/library/runtime';

const k = Math.hypot( 1, .62 );
export const toWorld = ( s, d ) => [ ( s + .62 * d ) / k, ( .62 * s - d ) / k ];
export const toRiver = ( x, z ) => [ ( x + .62 * z ) / k, ( .62 * x - z ) / k ];
export const rand = seed => () => ( seed = Math.imul( seed, 1664525 ) + 1013904223 >>> 0 ) / 4294967296;

function cell( axis, value ) {

	let lo = 0, hi = axis.length - 1;
	while ( hi - lo > 1 ) {

		const i = ( lo + hi ) >> 1;
		if ( axis[ i ] > value ) hi = i;
		else lo = i;

	}
	return lo;

}

export function readSurvey( { along, across, elevations, cover } ) {

	const cols = along.length;
	function sampler( field, divisor ) {

		return ( x, z ) => {

			const [ s, d ] = toRiver( x, z );
			const i = cell( along, s ), j = cell( across, d ), n = j * cols + i;
			const a = ( s - along[ i ] ) / ( along[ i + 1 ] - along[ i ] );
			const b = ( d - across[ j ] ) / ( across[ j + 1 ] - across[ j ] );
			// Share the actual triangle diagonal with the walk and the scatter.
			return ( a + b < 1 ? field[ n ] * ( 1 - a - b ) + field[ n + 1 ] * a + field[ n + cols ] * b
				: field[ n + 1 + cols ] * ( a + b - 1 ) + field[ n + 1 ] * ( 1 - b ) + field[ n + cols ] * ( 1 - a ) ) / divisor;

		};

	}

	return { toWorld, toRiver, rand, height: sampler( elevations, 1000 ), snow: sampler( cover, 255 ) };

}

export function readPack( pack ) {

	const [ mesh, winter, withies ] = takePackEntries( pack, 'terrain/terrace', 'trees/winter', 'plants/withies' );
	const grid = decodeCompiledVertexMesh( mesh ).attributes;
	const values = grid.position.array;
	let cols = 1;
	while ( cols < grid.position.count && values[ cols * 3 + 2 ] === values[ 2 ] ) ++ cols;
	const cover = grid.melt.array, rows = cover.length / cols;
	if ( ! Number.isInteger( rows ) || rows < 2 || cols < 2 ) throw Error( 'Incomplete terrace survey' );
	const along = Float32Array.from( { length: cols }, ( _, i ) => values[ i * 3 ] );
	const across = Float32Array.from( { length: rows }, ( _, i ) => values[ i * cols * 3 + 2 ] );
	const elevations = Int16Array.from( cover, ( _, i ) => Math.round( 1000 * values[ i * 3 + 1 ] ) );

	const { placements: stand } = decodeVegetationPlacements( winter, standTypes );
	const { placements } = decodeVegetationPlacements( withies, brushTypes );
	const brush = placements.map( ( { position: [ x, y, z ], height: h, type, tint: [ light ], yaw } ) =>
		( { x, y, z, h, type, light, yaw, form: type.slice( 0, -1 ) } ) );
	return { along, across, elevations, cover, stand, brush };

}
