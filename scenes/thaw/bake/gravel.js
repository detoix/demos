import { gravelSize } from '../River.js';

// A 1.76 m patch of riverbed. Rasterise at twice the texture resolution,
// wrapping all stone footprints, mineral noise and occlusion rays at the seam.
const size = 2 * gravelSize;
const at = ( x, y ) => ( x & ( size - 1 ) ) + ( y & ( size - 1 ) ) * size;

export function gravelTexture() {

	let seed = 13482;
	const random = () => ( seed = ( Math.imul( seed, 1664525 ) + 1013904223 ) >>> 0 ) / 4294967296;
	const colour = new Uint32Array( size * size ).fill( 0x746657 );
	const heights = new Float32Array( size * size );
	const grain = Float32Array.from( heights, () => random() - .5 );
	const mottling = new Float32Array( heights.length );
	for ( let y = 0; y < size; y ++ ) for ( let x = 0; x < size; x ++ ) {

		const sample = ( dx, dy ) => grain[ at( ( ( x >> 2 ) + dx ) & ( size / 4 - 1 ), ( ( y >> 2 ) + dy ) & ( size / 4 - 1 ) ) ];
		const u = ( x & 3 ) / 4, v = ( y & 3 ) / 4;
		mottling[ at( x, y ) ] = ( sample( 0, 0 ) * ( 1 - u ) + sample( 1, 0 ) * u ) * ( 1 - v )
			+ ( sample( 0, 1 ) * ( 1 - u ) + sample( 1, 1 ) * u ) * v;

	}
	// Weathered grey flysch dominates, with occasional quartz and rust-stained sandstone.
	const minerals = [
		0xa59b8c, 0x92857a, 0x756f69, 0xb6ab99, 0x898581, 0xa9a398, 0x736557, 0x806f60,
		0x78797b, 0x655f59, 0x937d6e, 0xb2b0a7, 0x848786, 0x6a6b69, 0x66615c, 0x62584f,
	];

	// Large, flat cobbles settle first. Fill the intervening gaps with successively
	// smaller pebbles, testing the occupied surface before placing each centre.
	for ( const radius of [ 68, 50, 35, 25, 16, 11, 8, 5, 3, 1.8 ] ) {

		const count = size * size / ( radius * radius ) * ( radius > 42 ? .045 : radius > 19 ? .118 : radius > 10 ? .26 : .89 );
		for ( let n = 0; n < count; ++ n ) {

			const x = Math.floor( random() * size ), y = Math.floor( random() * size );
			if ( heights[ at( x, y ) ] > .09 * radius ) continue;
			const a = radius * ( .82 + .35 * random() ), b = a * ( .36 + .59 * random() );
			const angle = Math.PI * random(), c = Math.cos( angle ), s = Math.sin( angle );
			const bulge = random() * .72, tilt = random() * .48 - .24;
			const rise = Math.min( 42, b * ( .35 + .47 * random() ) );
			const mineral = minerals[ Math.floor( random() * minerals.length ) ];
			const vein = random() < .08 ? random() - .5 : 3;
			const limit = Math.ceil( a * 1.2 );
			for ( let j = -limit; j <= limit; j ++ ) for ( let i = -limit; i <= limit; i ++ ) {

				const u = ( i * c + j * s ) / a, v = ( j * c - i * s ) / b;
				if ( Math.abs( u ) > 1.14 || Math.abs( v ) > 1.14 ) continue;
				const k = at( x + i, y + j );
				const strata = mottling[ k ];
				const edge = 1 - u * u - v * v + bulge * u * u * v * v + tilt * ( u * u - v * v ) * v + .24 * strata;
				if ( edge <= 0 ) continue;
				const h = rise * ( Math.sqrt( edge ) + .46 * ( 1 - edge ) * edge + tilt * u ) + .32 * strata;
				if ( h <= heights[ k ] ) continue;
				heights[ k ] = h;
				colour[ k ] = Math.abs( v - .5 * u - vein + .12 * strata ) < .049 ? 0xb6aea2 : mineral;

			}

		}

	}

	// Shade against an overcast sky. The highest horizon in each direction
	// cuts the diffuse light reaching the gaps, even across a tile boundary.
	const directions = [ [ 1, 0 ], [ 1, 1 ], [ 0, 1 ], [ -1, 1 ], [ -1, 0 ], [ -1, -1 ], [ 0, -1 ], [ 1, -1 ] ];
	const output = new Uint8Array( gravelSize * gravelSize * 4 );
	for ( let y = 0; y < size; y += 2 ) for ( let x = 0; x < size; x += 2 ) {

		let r = 0, g = 0, b = 0, relief = 0;
		for ( let j = y; j < y + 2; j ++ ) for ( let i = x; i < x + 2; i ++ ) {

			const k = at( i, j ), h = heights[ k ], rgb = colour[ k ];
			let blocked = 0;
			for ( const [ dx, dy ] of directions ) {

				let slope = 0;
				for ( let step = 1; step <= 16; step *= 2 )
					slope = Math.max( slope, ( heights[ at( i + dx * step, j + dy * step ) ] - h ) / step );
				blocked += slope / ( 1 + slope );

			}
			const light = 1.13 - .146 * blocked + .29 * grain[ k ] + .125 * mottling[ k ];
			r += ( rgb >> 16 ) * light;
			g += ( rgb >> 8 & 255 ) * light;
			b += ( rgb & 255 ) * light;
			relief += h;

		}
		const p = y * size + x * 2;
		output[ p ] = Math.min( 255, Math.round( r / 4 ) );
		output[ p + 1 ] = Math.min( 255, Math.round( g / 4 ) );
		output[ p + 2 ] = Math.min( 255, Math.round( b / 4 ) );
		// The height field uses source texels as length units. Store the area
		// average in linear alpha, spanning zero to eight centimetres.
		output[ p + 3 ] = Math.min( 255, Math.round( 255 * ( relief / 4 ) * ( 1.76 / size ) / .08 ) );

	}
	return output;

}
