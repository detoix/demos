import { BufferGeometry, Float32BufferAttribute } from 'aezakmi/geometry';
import { Mesh } from 'aezakmi/scene';
import { toWorld } from './Survey.js';

// One indexed surface shares vertices across the entire bank. Rust partitions
// its draw range spatially, including for the reflected camera and cascades.
export function bankMeshes( { along, across, elevations, cover }, material = null ) {

	const cols = along.length, rows = across.length;
	const points = new Float32Array( cols * rows * 3 ), uv = new Float32Array( cols * rows * 2 );
	const indices = [];
	for ( let j = 0; j < rows; ++ j ) for ( let i = 0; i < cols; ++ i ) {

		const n = j * cols + i, [ x, z ] = toWorld( along[ i ], across[ j ] );
		points[ 3 * n ] = x;
		points[ 3 * n + 1 ] = elevations[ n ] / 1000;
		points[ 3 * n + 2 ] = z;
		uv[ 2 * n ] = cover[ n ] / 255;
		uv[ 2 * n + 1 ] = across[ j ];
		if ( i && j ) indices.push( n - cols - 1, n - cols, n - 1, n - cols, n, n - 1 );

	}
	const geometry = new BufferGeometry().setIndex( indices )
		.setAttribute( 'position', new Float32BufferAttribute( points, 3 ) ).setAttribute( 'uv', new Float32BufferAttribute( uv, 2 ) );
	geometry.computeVertexNormals();
	const mesh = new Mesh( geometry, material );
	mesh.name = 'terrace';
	mesh.castShadow = true;
	const reduced = new BufferGeometry().setIndex( captureIndex( cols, rows, elevations ) );
	for ( const [ name, attribute ] of Object.entries( geometry.attributes ) ) reduced.setAttribute( name, attribute );
	const capture = new Mesh( reduced, material );
	capture.name = 'terrace-water';
	return [ mesh, capture ];

}

// The reduced index uses the very same vertices, normals and snow map.
// Keep the survey triangles at the waterline and on steep ground. The
// height range of each remaining block bounds its interpolation error.
export const bankError = .1;

function captureIndex( cols, rows, heights ) {

	const coarse = new Uint8Array( heights.length ), indices = [];
	for ( let j = 0; j + 2 < rows; j += 2 ) for ( let i = 0; i + 2 < cols; i += 2 ) {

		const n = j * cols + i;
		let lo = Infinity, hi = - Infinity;
		for ( let y = 0; y <= 2; ++ y ) for ( let x = 0; x <= 2; ++ x ) {

			const h = heights[ n + y * cols + x ];
			lo = Math.min( lo, h );
			hi = Math.max( hi, h );

		}
		if ( ( lo > 0 || hi < 0 ) && hi - lo <= bankError * 1000 ) coarse[ n ] = 1;

	}
	for ( let j = 0; j < rows - 1; ++ j ) for ( let i = 0; i < cols - 1; ++ i ) {

		const a = j * cols + i;
		if ( ! coarse[ a - ( j % 2 ) * cols - i % 2 ] ) {

			indices.push( a, a + 1, a + cols, a + 1, a + cols + 1, a + cols );
			continue;

		}
		if ( ! coarse[ a ] ) continue;
		const b = a + cols * 2, c = b + 2, d = a + 2;
		// Split only edges adjacent to a full-resolution neighbour.
		const ring = [ a ];
		if ( i && ! coarse[ a - 2 ] ) ring.push( a + cols );
		ring.push( b );
		if ( j + 2 < rows - 1 && ! coarse[ b ] ) ring.push( b + 1 );
		ring.push( c );
		if ( i + 2 < cols - 1 && ! coarse[ d ] ) ring.push( d + cols );
		ring.push( d );
		if ( j && ! coarse[ a - cols * 2 ] ) ring.push( a + 1 );
		if ( ring.length === 4 ) indices.push( a, d, b, d, c, b );
		else for ( let k = 0; k < ring.length; ++ k ) indices.push( a + cols + 1, ring[ ( k + 1 ) % ring.length ], ring[ k ] );

	}
	return indices;

}
