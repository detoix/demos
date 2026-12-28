import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';
import { readCompiledGeometryPack, writeCompiledGeometryPack } from 'aezakmi/geometry';
import { buildGeometryPacks, compileWaterfront } from '@aezakmi/baker';
import { RIVER_ASSET, channel, river } from '../River.js';
import { gravelTexture } from './gravel.js';

const saturate = x => Math.max( 0, Math.min( 1, x ) );

// Deposit turbulence where exposed cobbles meet the current. Adjacent edge
// samples overlap, so use the strongest source instead of counting triangles.
function rockDisturbance( waterline ) {

	const { width, height, start, near, density } = channel;
	const sources = new Float32Array( width * height );
	for ( const { along, across, radius, exposed } of waterline ) {

		const u = ( along - start ) * density - .5, v = ( across - near ) * density - .5;
		const spread = 1.25 + .42 * radius * density;
		const strength = saturate( exposed / .065 ) * saturate( radius / .11 );
		for ( let y = Math.max( 0, Math.ceil( v - spread ) ); y <= Math.min( height - 1, v + spread ); ++ y ) {

			for ( let x = Math.max( 0, Math.ceil( u - spread ) ); x <= Math.min( width - 1, u + spread ); ++ x ) {

				const falloff = 1 - ( ( x - u ) ** 2 + ( y - v ) ** 2 ) / ( spread * spread );
				const i = x + width * y;
				sources[ i ] = Math.max( sources[ i ], strength * falloff );

			}

		}

	}
	return sources;

}

// The red channel is the fraction of flow between the gravel bar and this
// point. Equal fractions trace the current through changes of width and depth.
// Green marks shallow riffles and short wakes behind stones and abrupt drops.
function bakeCurrent( { height: elevation, toWorld }, waterline ) {

	const { width, height, start, near, density } = channel;
	const rocks = rockDisturbance( waterline );
	const flow = new Uint8Array( width * height * 2 );
	const depth = new Float32Array( height );
	const flux = new Float32Array( height );
	const wakes = new Float32Array( 256 ), next = new Float32Array( wakes.length );
	for ( let x = width - 1; x >= 0; -- x ) {

		const s = start + ( x + .5 ) / density;
		let total = 0;
		for ( let y = 0; y < height; ++ y ) {

			const d = near + ( y + .5 ) / density;
			const h = depth[ y ] = Math.max( 0, river.surfaceY - elevation( ...toWorld( s, d ) ) );
			const slice = h * Math.sqrt( h );
			flux[ y ] = total + .5 * slice;
			total += slice;

		}
		if ( ! total ) {

			wakes.fill( 0 );
			continue;

		}
		const narrow = saturate( 1.55 - total / ( density * .83 ) );
		next.fill( 0 );
		let previous = 0;
		for ( let y = 0; y < height; ++ y ) {

			const h = depth[ y ], u = flux[ y ] / total;
			const i = 2 * ( x + y * width );
			const lane = flow[ i ] = Math.round( 255 * u );
			if ( h <= 0 ) continue;
			const above = river.surfaceY - elevation( ...toWorld( s + .32, near + ( y + .5 ) / density ) );
			const shallow = saturate( ( .44 - h ) / .32 );
			const rise = saturate( ( above - h - .015 ) * 7 );
			const white = ( .12 + .45 * narrow + shallow * .27 + rise * .75 ) * saturate( h * 13 );
			const wake = Math.max( white, rocks[ x + width * y ] * saturate( h * 45 ), wakes[ lane ] * .91 );
			// A deep sample can span several streamlines. Interpolate the wake
			// between samples so a bend cannot leave gaps in its trail.
			for ( let j = previous + 1; j < lane; ++ j )
				next[ j ] = next[ previous ] + ( wake - next[ previous ] ) * ( j - previous ) / ( lane - previous );
			next[ lane ] = Math.max( next[ lane ], wake );
			previous = lane;
			flow[ i + 1 ] = Math.round( 255 * saturate( wake ) );

		}
		wakes.set( next );

	}
	return flow;

}

export async function bakeWater( survey, { check = false, waterline } ) {

	// Compile spatial grid ranges with the Rust baker before packing the two
	// texture records. The scene and its refraction pass share the same bed.
	const grid = fileURLToPath( new URL( '../../../target/thaw/river-grid.aezp', import.meta.url ) );
	await buildGeometryPacks( [ {
		output: grid, readSource: () => compileWaterfront( river, river.compiledProfile.fftSize ),
	} ] );
	const entries = Array.from( readCompiledGeometryPack( readFileSync( grid ) ), ( [ name, bytes ] ) => ( { name, bytes } ) );
	entries.push( { name: 'current', bytes: bakeCurrent( survey, waterline ) }, { name: 'gravel', bytes: gravelTexture() } );
	const output = new URL( '../public/' + RIVER_ASSET, import.meta.url );
	const bytes = writeCompiledGeometryPack( entries );
	if ( check ) {

		if ( ! gunzipSync( readFileSync( output ) ).equals( bytes ) ) throw Error( 'Stale river pack.' );

	} else writeFileSync( output, gzipSync( bytes, { level: 9 } ) );

}
