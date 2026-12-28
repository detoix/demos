import { floorGrid } from '../GroundLayout.js';

// Pair the visibility trace with litter and melt at the same ground point.
// Both the bounce bake and the live material see the breaks in the crust.
export function winterFloor( contacts, stand, boxes, rand ) {

	const { origin, originZ, res: size, texel } = floorGrid;
	if ( contacts.length !== size * size ) throw Error( 'Incomplete terrace contact map' );
	const field = new Uint8Array( 2 * contacts.length );
	for ( let i = 0; i < contacts.length; ++ i ) field[ 2 * i ] = contacts[ i ];

	function wear( x, z, width, length, angle, strength, press = 0 ) {

		const cx = ( x - origin ) / texel, cz = ( z - originZ ) / texel;
		const extent = Math.max( width, length ) * 1.25 / texel;
		const left = Math.max( 0, Math.floor( cx - extent ) ), right = Math.min( size, Math.ceil( cx + extent ) );
		const top = Math.max( 0, Math.floor( cz - extent ) ), bottom = Math.min( size, Math.ceil( cz + extent ) );
		const c = Math.cos( angle ), s = Math.sin( angle );
		for ( let j = top; j < bottom; ++ j ) for ( let i = left; i < right; ++ i ) {

			const dx = ( i + .5 - cx ) * texel, dz = ( j + .5 - cz ) * texel;
			const u = ( c * dx - s * dz ) / width, v = ( s * dx + c * dz ) / length;
			const edge = press ? 1 : 1 + .14 * Math.sin( dx * 2.4 + dz + angle ) + .09 * Math.cos( dz * 3.2 - dx );
			const r = Math.min( 1, Math.hypot( u, v ) / edge );
			const amount = press ? 1 - r ** 4 : 1 - r * r * ( 3 - 2 * r );
			const k = 2 * ( j * size + i );
			if ( press ) field[ k ] = Math.round( field[ k ] * ( 1 - press * amount ) );
			field[ k + 1 ] = Math.max( field[ k + 1 ], Math.round( 255 * strength * amount ) );

		}

	}

	for ( const { tile, x, z, w, yaw } of stand ) {

		const spruce = tile >= 8 && tile < 12;
		const radius = spruce ? .63 * w : Math.max( .41, .32 * w );
		wear( x, z, radius, radius, yaw, spruce ? 1 : tile >= 12 ? .34 : .54 );
		if ( ! spruce && tile < 12 ) wear( x, z, .23 * w, .19 * w, yaw, .94 );

	}

	// Follow the exported fence feet, sill and woodpile if moved in Blender.
	const random = rand( 74891 );
	for ( const { center: [ x, , z ], half: [ w, , d ], yaw, tag } of boxes ) {

		const c = Math.cos( yaw ), s = Math.sin( yaw );
		if ( tag === 'rail' ) {

			for ( const sign of [ -1, 1 ] ) {

				const t = sign * ( w - .08 );
				wear( x + c * t, z - s * t, .54, .39 + .25 * random(), yaw, .81 );

			}

		} else if ( tag !== 'door' ) {

			for ( const side of [ -1, 1 ] ) {

				for ( let t = -w; t <= w; t += .29 )
					wear( x + c * t + side * s * d, z - s * t + side * c * d, .66, .35 + .52 * random(), yaw, .69 );
				for ( let t = -d; t <= d; t += .29 )
					wear( x + side * c * w + s * t, z - side * s * w + c * t, .39 + .51 * random(), .69, yaw, .67 );

			}

		}

	}

	// Partly thawed boot prints on the snowy shoulder, then a short
	// return from the stack. Carry the alternating stride around bends.
	function tracks( points ) {

		let step = .27, foot = 1;
		for ( let i = 1; i < points.length; ++ i ) {

			const [ x, z ] = points[ i - 1 ], [ tx, tz ] = points[ i ];
			const length = Math.hypot( tx - x, tz - z ), heading = Math.atan2( tx - x, tz - z );
			for ( ; step < length; step += .52 + .19 * random() ) {

				const shift = foot * ( .075 + .089 * random() );
				const a = heading + foot * ( .06 + .15 * random() );
				const px = x + step * Math.sin( heading ) + shift * Math.cos( heading );
				const pz = z + step * Math.cos( heading ) - shift * Math.sin( heading );
				const depth = .51 + .49 * random();
				wear( px, pz, .091, .128, a, .55 * depth, .26 * depth );
				wear( px - .155 * Math.sin( a ), pz - .155 * Math.cos( a ), .073, .082, a, .61 * depth, .29 * depth );
				foot *= -1;

			}
			step -= length;

		}

	}
	tracks( [ [ .14, .3 ], [ -.18, 3.3 ], [ -.32, 5.2 ], [ -1.05, 7.6 ], [ -2.56, 9.5 ],
		[ -4.69, 10.7 ], [ -6.55, 13.26 ], [ -7.81, 17.12 ] ] );
	tracks( [ [ -3.2, 20.92 ], [ -2.29, 19.52 ], [ -3.17, 16.23 ], [ -5.5, 15.58 ], [ -7.56, 16.78 ] ] );
	return field;

}
