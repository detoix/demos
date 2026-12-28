import { BufferGeometry, Float32BufferAttribute } from 'aezakmi/geometry';
import { Mesh } from 'aezakmi/scene';
import { toWorld } from './Survey.js';

// One indexed surface shares vertices across the entire bank. Rust partitions
// its draw range spatially, including for the reflected camera and cascades.
export function bankMesh( { along, across, elevations, cover }, material = null ) {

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
	return mesh;

}
