import { decodeCompiledVertexMesh } from 'aezakmi/geometry';

// Keep the baked cell order within each source. PlacementSet can reject
// contiguous blocks before dispatching individual roots to the GPU.
export function shootRows( pack, { name, models, plants, parts } ) {

	const count = plants.length * parts;
	const records = decodeCompiledVertexMesh( pack.get( name + '/instances' ) );
	try {

		const { model, size, members } = records.attributes;
		if ( members.count !== count || size.count !== count || model.count !== count )
			throw Error( 'Placement count mismatch for ' + name );
		const groups = Array.from( { length: models.length * parts }, () => [] );
		const seen = new Uint8Array( count );
		for ( const id of members.array ) {

			const index = Math.floor( id / parts ), plant = plants[ index ];
			const kind = model.getX( id );
			if ( ! Number.isInteger( id ) || ! plant || seen[ id ] || Math.fround( plant.h ) !== size.getX( id ) ||
				kind !== models.indexOf( plant.type ) * parts + id % parts ) throw Error( 'Invalid shoot in ' + name );
			seen[ id ] = 1;
			groups[ kind ].push( index );

		}
		return groups;

	} finally { records.dispose(); }

}
