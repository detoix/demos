import { BufferGeometry, Float32BufferAttribute } from 'aezakmi/geometry';
import { Color, Matrix4, Vector3 } from 'aezakmi/math';
import { encodeVisibilityPage } from '@aezakmi/baker';
import { river } from '../River.js';

// Solina's ford palette with darker shale, reddish sandstone and cool quartz.
const minerals = [
	0xb7ac94, 0x91857a, 0x706c64, 0xcfbfa5, 0x837f78, 0xada699,
	0x695e53, 0x817268, 0x6a6b69, 0x635c55, 0x9b806d, 0xb9b8b2, 0x939599,
].map( hex => new Color( hex ) );

// From rounded quartz to shale plates and broken sandstone. Every detail
// level follows the same eroded outline, chipped edge and bedding plane.
const profiles = [
	{ power: 1.04, chip: .07, tilt: .15, rise: .84, crown: .48 },
	{ power: .63, chip: .23, tilt: .31, rise: .63, crown: .73 },
	{ power: .74, chip: .33, tilt: -.25, rise: .41, crown: .81 },
	{ power: 1.25, chip: .25, tilt: .36, rise: .76, crown: .62 },
	{ power: .51, chip: .18, tilt: -.12, rise: .52, crown: .78 },
];

function cobble( variant, sides, rings ) {

	const points = [], indices = [];
	const { power, chip, tilt } = profiles[ variant ];
	const phase = variant * 2.21;
	const edge = value => Math.sign( value ) * Math.abs( value ) ** power;
	for ( const [ row, [ width, y ] ] of rings.entries() ) {

		for ( let i = 0; i < sides; ++ i ) {

			const a = i * Math.PI * 2 / sides;
			const cut = Math.max( 0, Math.cos( a - phase ) ) ** 6;
			const r = width * ( 1 + .11 * Math.sin( a * 3 + phase ) + .062 * Math.cos( a * 5 + y + phase ) - chip * cut );
			const x = r * edge( Math.cos( a ) ), z = r * edge( Math.sin( a ) );
			points.push( x + .16 * y * Math.cos( phase ), y + x * tilt - z * .091 + .095 * width * Math.cos( 4 * a + phase ),
				z + .18 * y * Math.sin( phase ) );
			if ( row === 0 ) continue;
			const q = row * sides + i, next = row * sides + ( i + 1 ) % sides;
			indices.push( q - sides, q, next - sides, q, next, next - sides );

		}

	}
	const peak = points.length / 3;
	points.push( .16 * Math.cos( phase ), 1, .18 * Math.sin( phase ) );
	for ( let i = 0; i < sides; ++ i ) indices.push( peak - sides + i, peak, peak - sides + ( i + 1 ) % sides );
	const geometry = new BufferGeometry().setAttribute( 'position', new Float32BufferAttribute( points, 3 ) ).setIndex( indices );
	geometry.computeVertexNormals();
	return geometry;

}

// Intersect the actual stone with still water using the instance transform
// from the placement bake. Each shared edge is visited once in the ascending direction.
function waterlinePoints( geometry, x, y, z, radius, rise, depth, c, s, toRiver, points ) {

	const level = ( river.surfaceY - y ) / rise;
	const { position } = geometry.attributes, indices = geometry.index.array;
	for ( let i = 0; i < indices.length; ++ i ) {

		const a = indices[ i ], b = indices[ i % 3 === 2 ? i - 2 : i + 1 ];
		const bottom = position.getY( a ), top = position.getY( b );
		if ( bottom > level || top <= level ) continue;
		const t = ( level - bottom ) / ( top - bottom );
		const u = radius * ( position.getX( a ) * ( 1 - t ) + position.getX( b ) * t );
		const v = depth * ( position.getZ( a ) * ( 1 - t ) + position.getZ( b ) * t );
		const [ along, across ] = toRiver( x + c * u - s * v, z + s * u + c * v );
		points.push( { along, across, radius, exposed: y + rise - river.surfaceY } );

	}

}

export function bakeStones( { height, toWorld, toRiver, rand, snow } ) {

	const tables = [];
	const bounds = [], fine = [], waterline = [], point = new Vector3();

	for ( const [ variant, { crown } ] of profiles.entries() ) {

		const levels = [
			cobble( variant, 12, [ [ .92, -.85 ], [ 1, .15 ], [ .9, .63 ], [ crown, .89 ] ] ),
			cobble( variant, 7, [ [ .98, -.8 ], [ .91, .54 ], [ crown, .89 ] ] ),
			cobble( variant, 5, [ [ 1, -.74 ], [ .84, .59 ] ] ),
			cobble( variant, 5, [ [ 1.21, -.25 ] ] ),
		];
		let radius = 0;
		for ( const geometry of levels ) {

			// The same sphere must cover both draws during a detail transition.
			const positions = geometry.attributes.position;
			for ( let i = 0; i < positions.count; ++ i )
				radius = Math.max( radius, point.fromArray( positions.array, 3 * i ).length() );

		}
		const errors = [ 0, 2 / 42, 2 / 19, 2 / 9.5 ];
		tables.push( {
			material: 'mineral', levels: levels.map( ( geometry, i ) => ( { geometry, error: errors[ i ] } ) ),
			ids: [], matrices: [], mineral: [],
		} );
		bounds.push( radius );
		fine.push( levels[ 0 ] );

	}

	const random = rand( 1965 );
	const size = 2048, mask = new Uint8Array( size * size ).fill( 255 );
	function stamp( x, z, rx, rz, strength ) {

		const u = ( x + 24 ) * 32, v = ( z + 44 ) * 32;
		const a = rx * 64, b = rz * 64;
		for ( let j = Math.max( 0, Math.floor( v - b ) ); j < Math.min( size, v + b ); ++ j ) {

			const dy = ( j + .5 - v ) / b;
			for ( let i = Math.max( 0, Math.floor( u - a ) ); i < Math.min( size, u + a ); ++ i ) {

				const dx = ( i + .5 - u ) / a, f = Math.max( 0, 1 - dx * dx - dy * dy );
				const p = j * size + i;
				mask[ p ] = Math.min( mask[ p ], 255 * ( 1 - strength * f * f ) );

			}

		}

	}

	const matrix = new Matrix4();
	let identity = 0;
	function drop( x, z, radius, cover, tint, shade = 1 ) {

		const floor = height( x, z );
		if ( floor < -.045 ) return;
		const yaw = random() * Math.PI * 2, variant = Math.floor( random() * profiles.length );
		const depth = radius * ( .46 + .5 * random() );
		const rise = radius * profiles[ variant ].rise * ( .6 + .6 * random() );
		const light = shade * ( .69 + random() * .52 );
		const buried = Math.min( .83, .035 + random() ** 2 * .51 + .49 * cover );
		const y = floor - buried * rise, c = Math.cos( yaw ), s = Math.sin( yaw );
		// Match the original f32 survey and use the exact same footprint for the contact mask.
		const [ px, py, pz, w, h, d, co, si, shadeAt ] = [ x, y, z, radius, rise, depth, c, s, .69 - cover * .3 ].map( Math.fround );
		const table = tables[ variant ];
		table.ids.push( 'stone-' + identity ++ );
		matrix.set( co * w, 0, -si * d, px, 0, h, 0, py, si * w, 0, co * d, pz, 0, 0, 0, 1 );
		matrix.toArray( table.matrices, table.matrices.length );
		table.mineral.push( tint.r * light, tint.g * light, tint.b * light, buried );
		stamp( px, pz, Math.hypot( co * w, si * d ), Math.hypot( si * w, co * d ), shadeAt );
		if ( y + rise > river.surfaceY && y - bounds[ variant ] * rise < river.surfaceY )
			waterlinePoints( fine[ variant ], x, y, z, radius, rise, depth, c, s, toRiver, waterline );

	}

	// A pale larger cobble protrudes from the snow on the left of the opening view.
	drop( -1.54, -3.49, .151, .2, minerals[ 11 ] );
	// Two scales of deposited material. Leave the snowfield intact between
	// patches and taper the coverage along the bar beyond the walkable strip.
	for ( const step of [ .194, .093 ] ) {

		const coarse = step > .1;
		for ( let j = -5; j < 19; j += step ) for ( let i = -41; i < 26; i += step ) {

			const d = j + ( random() - .5 ) * step, s = i + ( random() - .5 ) * step;
			const bar = d > 10;
			if ( random() * 13 > Math.min( s + ( bar ? 41 : 26 ), 26 - s ) ) continue;
			if ( ! coarse && ( s < -20 || s > 17 ) ) continue;
			const [ x, z ] = toWorld( s, d );
			const cover = snow( x, z );
			const veins = .16 * Math.sin( s * 1.7 + 4.4 * d ) + .14 * Math.cos( d * 1.86 - s * .69 );
			const density = ( coarse ? .77 : .405 ) + veins;
			if ( random() > density * ( 1 - .99 * cover ) * ( bar ? 1.19 : .82 ) ) continue;
			const radius = step * ( .197 + .443 * random() ** 1.48 );
			drop( x, z, radius, cover, minerals[ Math.floor( random() * minerals.length ) ] );

		}

	}
	// Floods have exposed bands of darker aggregate in the foot of the cut.
	// Follow the local waterline instead of repeating a straight row of stones.
	for ( let s = -37; s < 27; s += .13 ) {

		const density = .53 + .22 * Math.sin( s * 1.24 ) + .21 * Math.sin( s * 3.8 );
		for ( let d = 21; d < 25; d += .13 ) {

			if ( random() > density ) continue;
			const [ x, z ] = toWorld( s + random() * .13, d + random() * .13 );
			const y = height( x, z );
			if ( y < -.03 || y > .48 || y > .16 + .32 * random() ) continue;
			const radius = .045 + .114 * random() ** 1.8;
			drop( x, z, radius, .12, minerals[ Math.floor( random() * minerals.length ) ], .53 );

		}

	}

	// Larger flood deposits sit at the head of each gravel bar and at
	// the toe of the eroded upstream bank. Use the same five rock models.
	for ( const [ s, d, length, radius, count ] of [
		[ -18.4, 14.8, 3.2, .51, 41 ], [ -27.1, 18.2, 4.7, .71, 68 ],
		[ 15.7, 14.2, 3.1, .49, 48 ], [ 26.7, 17.1, 4.6, .76, 75 ],
		[ 12.6, 22.8, 4.7, .59, 49 ], [ -31.4, 21.7, 2.1, .39, 23 ],
	] ) {

		for ( let i = 0; i < count; ++ i ) {

			const t = random() * 2 - 1;
			const [ x, z ] = toWorld( s + t * length, d + .62 * t + random() * 2.4 - 1.2 );
			if ( d > 21 && height( x, z ) > .26 ) continue;
			const r = radius * ( .14 + .79 * random() ** 3 ) * ( 1 - .41 * Math.abs( t ) );
			drop( x, z, r, .11, minerals[ Math.floor( random() * minerals.length ) ], .8 );

		}

	}

	// Broken lobes at the feet of the slumps. Walk in from the far bank so
	// every group follows the edited shoreline, including bends in the cut.
	for ( const [ along, count, span ] of [ [ -21, 8, 1.8 ], [ -9, 5, 1.1 ], [ 4, 9, 2.2 ], [ 12, 4, 1.3 ], [ 22, 7, 1.6 ] ] ) {

		for ( let i = 0; i < count; ++ i ) {

			const s = along + span * ( ( i + random() ) / count - .5 );
			let d = 26;
			while ( d > 18 && height( ...toWorld( s, d ) ) > river.surfaceY ) d -= .04;
			if ( d <= 18 || d === 26 ) continue;
			const [ x, z ] = toWorld( s, d + .17 * random() ** 2 );
			drop( x, z, .093 + .18 * random() ** 1.6, .05, minerals[ Math.floor( random() * minerals.length ) ], .79 );

		}

	}

	// Where the stream has sliced through gravel seams, a few larger
	// stones still jut out above the fresh scree. Bury them in the face.
	for ( const [ along, span, seam ] of [ [ -18, 2.8, .49 ], [ -8, 2.4, .49 ], [ -3.2, 1.7, 1.12 ],
		[ 1.8, 3.8, .49 ], [ 7.9, 2.2, 1.12 ], [ 12, 4.1, .49 ], [ 16.4, 1.4, 1.12 ] ] ) {

		for ( let s = along; s < along + span; s += .13 + .19 * random() ) {

			const target = seam + .012 * s + .25 * ( random() - .5 );
			let d = 21;
			while ( d < 26 && height( ...toWorld( s, d ) ) < target ) d += .03;
			if ( d >= 26 || height( ...toWorld( s, d + .18 ) ) < target + .07 ) continue;
			drop( ...toWorld( s, d ), .047 + .133 * random() ** 2, .68, minerals[ Math.floor( random() * minerals.length ) ], .98 );

		}

	}

	const prototypes = tables.map( ( { ids, material, levels, matrices, mineral } ) => ( {
		ids, material, levels, matrices: new Float32Array( matrices ), attributes: { mineral: new Float32Array( mineral ) },
	} ) );
	return {
		waterline, contact: encodeVisibilityPage( mask, size, size ),
		placementCollection: { prototypes, cellSize: 4, maxDistance: 43, maxDetailHeight: 1080 },
	};

}
