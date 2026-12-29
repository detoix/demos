import { decodeCompiledVertexMesh } from 'aezakmi/geometry';
import { Matrix4 } from 'aezakmi/math';
import { PlacementSet, releaseSceneCell } from 'aezakmi/scene';
import { proceduralSurfaceModule, standard } from 'aezakmi/rendering';
import { detailLimits, readCells } from './Cells.js';

function mineralSurface( gpu ) {

	return standard( {
		gpu, name: 'Thaw · stones', roughness: .88, shadowFilter: 'pcf', deform: 'none',
		modules: [ proceduralSurfaceModule ],
		attributes: { mineral: 'vec4f' },
		varyings: { rock: 'vec4f', mineralP: 'vec3f' },
		vertex: /* wgsl */`
	let axis = normalize( v.model[ 0 ].xyz );
	let size = vec3f( length( v.model[ 0 ].xyz ), length( v.model[ 1 ].xyz ), length( v.model[ 2 ].xyz ) );
	o.mineralP = v.position * size + vec3f( axis.z, axis.x, size.y );
	o.rock = vec4f( v.mineral.rgb, v.position.y - v.mineral.a );`,
		surface: /* wgsl */`
	let st = in.vs.mineralP;
	let footprint = length( fwidth( st ) );
	let mottling = rsNoise( st * 29.0 ) - .5;
	let grain = ( rsNoise( st * 194.0 ) - .5 ) * ( 1.0 - smoothstep( .003, .014, footprint ) );
	let seam = rsNoise( st * vec3f( 8., 41., 17. ) + mottling * .36 );
	let vein = smoothstep( .78, .97, seam ) * ( 1.0 - smoothstep( .007, .026, footprint ) );
	let occlusion = .33 + .67 * smoothstep( -.14, .74, in.vs.rock.w + .25 * mottling );
	let sky = .73 + .33 * in.N.y;
	// Match the damp gravel at the waterline. The irregular upper edge dries first.
	let wet = 1.0 - smoothstep( .01, .186 + .105 * mottling, in.P.y );
	let stone = in.vs.rock.rgb * .84 * ( 1. + .49 * mottling + .64 * grain ) + .11 * vein;
	s.specularIntensity = mix( .21, .545, wet );
	s.roughness = mix( .88, .44, wet );
	s.albedo = stone * ( sky * occlusion * ( 1. - .47 * wet ) ) + vec3f( .007, .01, .016 ) * max( in.N.y, 0. );`,
	} );

}

export function addStones( { gpu, scene, pack, stamp, signal } ) {

	const { cells, spheres, prototypes, attributes: { extent, pose, mineral } } = readCells( pack, 'stones' );
	const material = mineralSurface( gpu ), matrix = new Matrix4();
	const variants = new Map(), sets = [];
	// Keep the baked spatial order within each shared prototype.
	for ( const { ids } of cells ) for ( const id of ids ) {

		const variant = prototypes[ id ];
		if ( ! variants.has( variant ) ) variants.set( variant, [] );
		variants.get( variant ).push( id );

	}
	function dispose() {

		for ( const set of sets ) releaseSceneCell( set );
		material.dispose();

	}
	try {

		for ( const [ variant, rows ] of variants ) {

			const matrices = new Float32Array( 16 * rows.length ), colours = new Float32Array( 4 * rows.length );
			const ids = rows.map( ( id, i ) => {

				const x = spheres[ 4 * id ], y = spheres[ 4 * id + 1 ], z = spheres[ 4 * id + 2 ];
				const width = extent.getX( id ), height = extent.getY( id ), depth = extent.getZ( id );
				const c = pose.getX( id ), s = pose.getY( id );
				matrix.set( c * width, 0, -s * depth, x, 0, height, 0, y, s * width, 0, c * depth, z, 0, 0, 0, 1 );
				matrix.toArray( matrices, 16 * i );
				colours.set( mineral.array.subarray( 4 * id, 4 * id + 4 ), 4 * i );
				stamp( x, z, Math.hypot( c * width, s * depth ), Math.hypot( s * width, c * depth ), pose.getZ( id ) );
				return 'stone-' + id;

			} );
			// A cobble spans two local radii. Preserve the authored pixel
			// bands as nominal local errors at a one-pixel view tolerance.
			const levels = [ 0, 2 / 42, 2 / 19, 2 / 9.5 ].map( ( error, level ) => ( {
				error, geometry: decodeCompiledVertexMesh( pack.get( 'source/cobble-' + variant + '-' + level ) ),
			} ) );
			const set = PlacementSet.fromLevels( levels, material, { ids, matrices, attributes: { mineral: colours } },
				{ maxDistance: 43, maxDetailHeight: detailLimits.maxPixels } );
			for ( const level of levels ) level.geometry.dispose();
			set.name = 'Thaw · cobbles ' + variant;
			sets.push( set );
			scene.add( set );

		}
		signal.throwIfAborted();
		signal.addEventListener( 'abort', dispose, { once: true } );
		return sets;

	} catch ( error ) {

		dispose();
		throw error;

	}

}
