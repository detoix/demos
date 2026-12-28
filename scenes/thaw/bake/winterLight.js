import { Color } from 'aezakmi/math';
import { shootTint } from './winter.js';
import { needleCutoff } from '../WinterStand.js';
import { readNeedles } from './png.js';

// Integrate the alpha test over the diamond occupied by each spray.
// Each pair of triangles shares a waist. Narrowing that edge keeps the
// root and tip fixed and preserves the projected fraction covered by needles.
function needleCoverage() {

	const rows = readNeedles(), cache = new Map(), sample = new Color();
	return ( uv, i ) => {

		const x = uv.getX( i ), y = uv.getY( i ), tile = x + 2 * y;
		if ( ! cache.has( tile ) ) {

			const edge = uv.getY( i + 1 ), tip = uv.getY( i + 3 );
			const width = Math.abs( uv.getX( i + 1 ) - x );
			let area = 0, covered = 0;
			const rgb = [ 0, 0, 0 ];
			for ( let j = Math.floor( y * 512 ); j < tip * 512; ++ j ) {

				const v = ( j + .5 ) / 512;
				const half = width * Math.min( ( v - y ) / ( edge - y ), ( tip - v ) / ( tip - edge ) );
				for ( let k = Math.round( ( x - half ) * 512 ); k < ( x + half ) * 512 - .5; ++ k ) {

					area ++;
					const at = j * 2049 + 4 * k + 1;
					if ( rows[ at + 3 ] <= needleCutoff * 255 ) continue;
					sample.setHex( rows.readUIntBE( at, 3 ) );
					rgb[ 0 ] += sample.r;
					rgb[ 1 ] += sample.g;
					rgb[ 2 ] += sample.b;
					covered ++;

				}

			}
			if ( !( covered > 0 && covered < area ) ) throw Error( 'Invalid needle mask for tile ' + tile );
			cache.set( tile, { share: covered / area, colour: rgb.map( v => v / covered ) } );

		}
		return cache.get( tile );

	};

}

function shoots( crown, coverage ) {

	const { position, aData } = crown.attributes;
	const points = position.array.slice(), colors = new Float32Array( points.length );
	for ( let i = 0; i < position.count; i += 4 ) {

		const { share, colour } = coverage( aData, i );
		for ( let j = 0; j < 4; ++ j ) colors.set( colour, 3 * ( i + j ) );
		for ( let k = 3 * ( i + 1 ); k < 3 * ( i + 2 ); ++ k ) {

			const gap = ( points[ k + 3 ] - points[ k ] ) * ( 1 - share ) * .5;
			points[ k ] += gap;
			points[ k + 3 ] -= gap;

		}

	}
	return { points, colors };

}

// Freeze the same species-specific wood and shadow shoots that the sun
// sees. Bare tips bounce the colour of the bark. Only spruce retains green.
export function winterPlants( stand, brush, models, shootsByType ) {

	const coverage = needleCoverage();
	const bark = [ [ .08, .069, .054 ], [ .29, .29, .28 ], [ .106, .071, .044 ], [ .167, .063, .042 ] ];
	const trees = models.map( ( { trunk, crown }, tile ) => {

		const species = Math.floor( tile / 4 ), spruce = species === 2;
		return [
			{ points: trunk.attributes.position.array, indices: trunk.index.array, colour: bark[ species ] },
			{ ...( spruce ? shoots( crown, coverage ) : { points: crown.attributes.position.array, colour: bark[ species ] } ),
				indices: crown.index.array, thin: true },
		];

	} );
	// The middle cut retains the branch forks and blade gaps of the ground cover.
	const clumps = new Map();
	for ( const [ type, { parts } ] of shootsByType ) clumps.set( type, parts.map( cuts => ( { ...cuts[ 1 ], thin: true } ) ) );
	const placements = [];
	for ( const tree of stand ) {

		const { model } = models[ tree.tile ];
		placements.push( { ...tree, parts: trees[ tree.tile ], sy: tree.h / model.height, sx: tree.w / model.crown, shoot: shootTint( tree ) } );

	}
	for ( const plant of brush ) placements.push( { ...plant, parts: clumps.get( plant.type ), sx: plant.h, sy: plant.h } );

	let triangleCount = 0;
	for ( const { parts } of placements ) for ( const { indices } of parts ) triangleCount += indices.length / 3;
	const triangles = new Float32Array( 12 * triangleCount ), twoSided = new Uint8Array( triangleCount );
	let at = 0;
	for ( const { x, y, z, yaw, sx, sy, parts, light, shoot } of placements ) {

		const c = Math.cos( yaw ) * sx, s = Math.sin( yaw ) * sx;
		for ( const { points, indices, colour, colors, thin } of parts ) {

			for ( let i = 0; i < indices.length; i += 3 ) {

				twoSided[ at / 12 ] = thin ? 1 : 0;
				for ( let k = 0; k < 3; ++ k ) {

					const p = 3 * indices[ i + k ];
					triangles[ at ++ ] = x + c * points[ p ] + s * points[ p + 2 ];
					triangles[ at ++ ] = y + sy * points[ p + 1 ];
					triangles[ at ++ ] = z + c * points[ p + 2 ] - s * points[ p ];

				}
				for ( let k = 0; k < 3; ++ k ) {

					const reflectance = colour ? colour[ k ] :
						( colors[ 3 * indices[ i ] + k ] + colors[ 3 * indices[ i + 1 ] + k ] + colors[ 3 * indices[ i + 2 ] + k ] ) / 3;
					triangles[ at ++ ] = reflectance * ( shoot ? ( thin ? shoot[ k ] : 1 ) : light );

				}

			}

		}

	}
	return { triangles, triangleCount, twoSided };

}
