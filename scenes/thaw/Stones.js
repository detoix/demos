import { releaseSceneCell } from 'aezakmi/scene';
import { proceduralSurfaceModule, standard } from 'aezakmi/rendering';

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

export async function addStones( { gpu, scene, renderer, signal } ) {

	const mineral = mineralSurface( gpu );
	try {

		const bank = await renderer.assets.loadPlacements( './stones.aezp', { materials: { mineral }, signal } );
		bank.name = 'Thaw · cobbles';
		scene.add( bank );
		signal.addEventListener( 'abort', () => {

			releaseSceneCell( bank );
			mineral.dispose();

		}, { once: true } );
		return bank;

	} catch ( error ) {

		mineral.dispose();
		throw error;

	}

}
