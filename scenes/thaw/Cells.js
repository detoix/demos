import { decodeCompiledVertexMesh } from 'aezakmi/geometry';
import { Sphere, Vector3 } from 'aezakmi/math';
import { PIXEL_LEVEL_BAND } from 'aezakmi/runtime';

export const detailLimits = { maxPixels: 1080, maxAspect: 16 / 9 };

// The packed spans index a single cell-ordered ID list. The Rust selector
// checks that these exact bounds match the packed spatial hierarchy.
export function readCells( pack, name, expectedCount ) {

	const baked = pack.get( name + '/cells' );
	if ( ! baked ) throw Error( 'Missing baked cell hierarchy for ' + name );
	const { position, radius, model, size, members, ...attributes } = decodeCompiledVertexMesh( pack.get( name + '/instances' ) ).attributes;
	const { position: centres, span } = decodeCompiledVertexMesh( pack.get( name + '/spans' ) ).attributes;
	const count = position.count;
	if ( expectedCount !== undefined && count !== expectedCount ) throw Error( 'Placement count mismatch for ' + name );
	const spheres = new Float32Array( count * 4 );
	for ( let id = 0; id < count; ++ id ) {

		spheres[ 4 * id ] = position.getX( id );
		spheres[ 4 * id + 1 ] = position.getY( id );
		spheres[ 4 * id + 2 ] = position.getZ( id );
		spheres[ 4 * id + 3 ] = radius.getX( id );

	}
	const cells = [];
	let start = 0;
	for ( let i = 0; i < centres.count; ++ i ) {

		const end = start + span.getY( i );
		const bounds = new Sphere( new Vector3().fromArray( centres.array, 3 * i ), span.getX( i ) );
		cells.push( { ids: members.array.subarray( start, end ), bounds } );
		start = end;

	}
	if ( start !== count ) throw Error( 'Incomplete cell membership for ' + name );
	// This color-only selection has no proxy shadow slots.
	return { cells, baked, spheres, prototypes: model.array, sizes: size.array, flags: new Uint16Array( count ), attributes };

}

// The same baked bounds and level bands apply to each camera. Rust keeps
// the selections for the walk and the water reflection separate.
export function installCells( { signal }, batch, inventory, range, thresholds ) {

	batch.setInstances( inventory, {
		...detailLimits, metric: 'pixels', range, epsilon: .1, farMultiplier: .87,
		levelMultiplier: PIXEL_LEVEL_BAND.multiplier,
		levels: thresholds.map( pixels => ( { threshold: pixels * PIXEL_LEVEL_BAND.threshold } ) ),
	} );
	signal.addEventListener( 'abort', () => {

		batch.mesh.material.dispose();
		batch.fadeMesh.material.dispose();
		batch.dispose();

	}, { once: true } );

}
