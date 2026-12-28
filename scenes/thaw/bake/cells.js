import { BufferGeometry, Float32BufferAttribute, encodeCompiledVertexMesh } from 'aezakmi/geometry';
import { Sphere, Vector3 } from 'aezakmi/math';
import { encodeCellLayout } from '@aezakmi/baker';

// Preserve placement IDs. A second, cell-ordered list references them so a
// prototype, its two fading levels and the reflection share one transform.
export function bakeCells( name, { spheres, prototypes, sizes, attributes = {} }, spacing, { vertexMeshes, cellLayouts } ) {

	const count = prototypes.length;
	if ( ! count || spheres.length !== 4 * count || sizes.length !== count || count > 2 ** 24 )
		throw Error( 'Invalid instance inventory for ' + name );
	const bins = new Map(), positions = new Float32Array( 3 * count ), radii = new Float32Array( count );
	const point = new Vector3();
	for ( let id = 0; id < count; ++ id ) {

		point.fromArray( spheres, 4 * id ).toArray( positions, 3 * id );
		radii[ id ] = spheres[ 4 * id + 3 ];
		const key = Math.floor( point.x / spacing ) + ',' + Math.floor( point.z / spacing );
		if ( ! bins.has( key ) ) bins.set( key, [] );
		bins.get( key ).push( id );

	}

	const cells = [], members = new Float32Array( count ), centres = [], spans = [];
	let start = 0;
	for ( const ids of bins.values() ) {

		// Rust validates the decoded bounds against the baked hierarchy. Use
		// the same f32 centres for both, then round the radius outwards.
		const centre = new Vector3();
		for ( const id of ids ) centre.add( point.fromArray( positions, 3 * id ) );
		centre.multiplyScalar( 1 / ids.length );
		centre.set( Math.fround( centre.x ), Math.fround( centre.y ), Math.fround( centre.z ) );
		let radius = 0;
		for ( const id of ids ) radius = Math.max( radius, centre.distanceTo( point.fromArray( positions, 3 * id ) ) + radii[ id ] );
		radius = Math.fround( radius * 1.000001 );
		cells.push( { bounds: new Sphere( centre, radius ) } );
		centres.push( centre.x, centre.y, centre.z );
		spans.push( radius, ids.length );
		members.set( ids, start );
		start += ids.length;

	}
	const instances = new BufferGeometry()
		.setAttribute( 'position', new Float32BufferAttribute( positions, 3 ) )
		.setAttribute( 'radius', new Float32BufferAttribute( radii, 1 ) )
		.setAttribute( 'model', new Float32BufferAttribute( prototypes, 1 ) )
		.setAttribute( 'size', new Float32BufferAttribute( sizes, 1 ) )
		.setAttribute( 'members', new Float32BufferAttribute( members, 1 ) );
	for ( const [ key, attribute ] of Object.entries( attributes ) ) instances.setAttribute( key, attribute );
	const layout = new BufferGeometry()
		.setAttribute( 'position', new Float32BufferAttribute( centres, 3 ) )
		.setAttribute( 'span', new Float32BufferAttribute( spans, 2 ) );
	vertexMeshes.set( name + '/instances', encodeCompiledVertexMesh( instances ) );
	vertexMeshes.set( name + '/spans', encodeCompiledVertexMesh( layout ) );
	cellLayouts.set( name + '/cells', encodeCellLayout( cells ) );

}
