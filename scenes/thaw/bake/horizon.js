import { savePNG } from './png.js';

// Bearings and apparent heights in degrees. The gap around north is the
// survey camera. A pair of broken arêtes frame the view upriver at 122°.
const crest = [ [ 40, 0 ], [ 57, 4 ], [ 73, 7 ], [ 84, 6 ], [ 94, 10 ], [ 99, 8 ],
	[ 109, 13 ], [ 114, 11 ], [ 117, 12.5 ], [ 120, 12 ], [ 123, 14.8 ], [ 126, 14 ],
	[ 128, 13 ], [ 135, 9 ], [ 143, 12 ], [ 146, 10 ], [ 154, 11 ], [ 166, 7 ],
	[ 190, 9 ], [ 215, 5 ], [ 232, 8 ], [ 256, 6 ], [ 271, 9 ], [ 286, 6 ],
	[ 297, 7 ], [ 306, 5 ], [ 320, 0 ] ];
const width = 4096, height = 288, scale = width / 280, horizon = 263;
const mix = ( a, b, t ) => a + ( b - a ) * t;
const clamp = x => Math.max( 0, Math.min( 1, x ) );

function noise( x, z ) {

	const i = Math.floor( x ), j = Math.floor( z );
	const a = x - i, b = z - j;
	const hash = ( u, v ) => {

		let n = Math.imul( u, 19785319 ) ^ Math.imul( v, 131474099 );
		n = Math.imul( n ^ n >>> 13, 1140671485 );
		return ( n ^ n >>> 16 ) / 2147483648;

	};
	return mix( mix( hash( i, j ), hash( i + 1, j ), a ), mix( hash( i, j + 1 ), hash( i + 1, j + 1 ), a ), b );

}

function summit( a ) {

	let i = 1;
	while ( a > crest[ i ][ 0 ] ) ++ i;
	const [ x, y ] = crest[ i - 1 ], [ u, v ] = crest[ i ];
	return mix( y, v, ( a - x ) / ( u - x ) );

}

// A stack of folds with narrower flutes leading down into the snowfields.
// Scan from the near side up to the watershed, keeping visible slopes only.
function highRange( column, a ) {

	const top = .69 * summit( a ), rock = clamp( ( top - 4.2 ) / 6 );
	const step = .052;
	function relief( x, z ) {

		const warp = noise( .39 * x, .24 * z );
		const p = x + .66 * warp + z * ( .11 + .85 * noise( x * .19, z * .08 ) );
		let ribs = 0;
		for ( let f = .42; f < 19; f *= 2.13 ) {

			const n = noise( p * f, z * f * .61 );
			ribs += ( Math.abs( n ) - .29 ) / f;

		}
		return top - Math.abs( z ) * .88 + ( warp * .64 + ribs * .54 ) * ( .36 + rock );

	}
	let prev = -10, filled = 0;
	for ( let z = -top - 4; z < 3; z += step ) {

		const h = relief( a, z ), edge = Math.floor( h * scale );
		if ( edge > filled ) {

			const dx = ( relief( a + step, z ) - h ) / step, dz = ( h - prev ) / step;
			const aspect = ( relief( a + .48, z ) - relief( a - .48, z ) );
			const inv = 1 / Math.hypot( dx, dz, 1 );
			const diffuse = clamp( .29 + ( .66 - dx * .32 ) * inv - .22 * aspect );
			const snow = clamp( ( inv - .24 ) * 3.4 + .26 * noise( a * 16, z * 15 ) ) * clamp( ( h - 3.6 ) / 3.8 );
			const albedo = mix( .095, .74, snow ) * ( .31 + .69 * diffuse );
			const haze = .38 + .29 * clamp( ( 9 - h ) / 5 );
			const colour = mix( albedo, .54, haze );
			while ( filled < edge ) column[ filled ++ ] = colour;

		}
		prev = h;

	}
	return filled;

}

const srgb = x => Math.round( 255 * clamp( x <= .0031308 ? 12.92 * x : 1.055 * x ** ( 1 / 2.4 ) - .055 ) );

function panorama() {

	const pixels = Buffer.alloc( ( width * 2 + 1 ) * height );
	const column = new Float32Array( horizon );
	for ( let i = 0; i < width; ++ i ) {

		const a = 40 + ( i + .5 ) / scale;
		const fade = clamp( Math.min( a - 40, 320 - a ) / 9 );
		const top = highRange( column, a );
		// Lower wooded spurs overlap towards the head of the valley.
		const gap = Math.min( Math.abs( a - 122 ), Math.abs( a - 302 ) );
		const lift = 1.4 + 3.3 * clamp( gap / 14 );
		const forest = lift + noise( a * .13, 12 ) + .42 * noise( a * .42, 18 ) + .12 * noise( a * 12, 0 );
		const spur = 1.6 + lift + 1.1 * noise( a * .18, 19 ) + .34 * noise( a * .6, 3 ) + .22 * noise( a * 3, 5 );
		for ( let y = 0; y < height; ++ y ) {

			const h = ( horizon - y ) / scale + 6 * ( 1 - fade );
			const mist = noise( a * .17, h * 1.1 ) + .6 * noise( a * .6, h * 2.5 ) + .33 * noise( a, h * 5 );
			let v;
			if ( h <= Math.max( forest, spur ) ) {

				const near = h <= forest;
				const trees = noise( a * 12, h * 6 ) + .6 * noise( a * 3, h * 2 );
				const clearing = clamp( ( noise( a * .96 + h * .7, h * 3 ) + .23 * trees - .3 ) * 3 );
				v = ( near ? .096 : .18 ) + .022 * trees + .052 * clearing + .035 * mist + .019 * ( ( near ? forest : spur ) - h );

			} else if ( h * scale < top ) {

				v = column[ Math.max( 0, Math.floor( h * scale ) ) ];

			} else continue;
			const fog = clamp( .57 * mist - .1 ) * clamp( h / 5 );
			const p = ( y * width + i ) * 2 + y + 1;
			pixels[ p ] = srgb( v );
			pixels[ p + 1 ] = Math.round( 255 * fade * ( 1 - fog ) );

		}

	}
	return pixels;

}

export function bakeHorizon( { check = false } = {} ) {

	const path = new URL( '../public/ridges.png', import.meta.url );
	const data = panorama();
	savePNG( path, width, height, data, 4, check );

}
