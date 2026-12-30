import { decodeCompiledVertexMesh } from 'aezakmi/geometry';
import { Matrix4, Vector3 } from 'aezakmi/math';
import { Group, PlacementSet, releaseSceneCell } from 'aezakmi/scene';
import { standard } from 'aezakmi/rendering';
import { shootRows } from './Cells.js';
import { shootGroups, shootLevels, shootKey } from './WithyLayout.js';

export function addWithies( { gpu, scene, pack, brush, signal } ) {

	const material = standard( {
		gpu, name: 'Winter understory', side: 'double', roughness: .93, vertexColors: true,
		deform: 'none', surface: 's.specularIntensity = .14;',
	} );
	const fields = {};
	const matrix = new Matrix4(), scale = new Vector3();
	function dispose() {

		for ( const group of Object.values( fields ) ) releaseSceneCell( group );
		material.dispose();

	}
	try {

		for ( const field of shootGroups( brush ) ) {

			const { name, models, parts, plants } = field;
			const group = fields[ name ] = new Group();
			group.name = 'Thaw.' + name;
			for ( const [ kind, indices ] of shootRows( pack, field ).entries() ) {

				if ( ! indices.length ) continue;
				const type = models[ Math.floor( kind / parts ) ], part = kind % parts;
				const matrices = new Float32Array( 16 * indices.length ), tint = new Float32Array( 3 * indices.length );
				const ids = indices.map( ( id, i ) => {

					const { x, y, z, h, light, yaw } = plants[ id ];
					matrix.makeRotationY( yaw ).scale( scale.setScalar( h ) ).setPosition( x, y, z ).toArray( matrices, 16 * i );
					tint.fill( light, 3 * i, 3 * i + 3 );
					return 'shoot-' + id;

				} );
				const levels = shootLevels.map( ( error, level ) => ( {
					geometry: decodeCompiledVertexMesh( pack.get( shootKey( type, part, level ) ) ), error,
				} ) );
				try {

					const set = PlacementSet.fromLevels( levels, material, { ids, matrices, attributes: { tint } } );
					set.name = type + '/' + part;
					group.add( set );

				} finally { for ( const { geometry } of levels ) geometry.dispose(); }

			}
			scene.add( group );

		}

	} catch ( error ) { dispose(); throw error; }
	signal.addEventListener( 'abort', dispose, { once: true } );
	return fields;

}
