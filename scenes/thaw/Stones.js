import { BufferAttribute, decodeCompiledGeometry, decodeCompiledVertexMesh } from 'aezakmi/geometry';
import { InstanceBatch } from 'aezakmi/scene';
import { lodFadeModule, proceduralSurfaceModule, standard } from 'aezakmi/rendering';
import { readCells, installCells } from './Cells.js';

function mineralSurface( batch, fade ) {

	const [ base, dimensions, colour ] = batch.record( 'id' );
	return standard( {
		gpu: batch.gpu, name: fade ? 'Thaw · stone transitions' : 'Thaw · stones', roughness: .88, shadowFilter: 'pcf', deform: 'none',
		modules: [ batch.module, proceduralSurfaceModule, ...( fade ? [ lodFadeModule ] : [] ) ],
		attributes: { aKind: 'f32' },
		varyings: { rock: 'vec4f', mineralP: 'vec3f', ...( fade ? { blendStone: 'vec2f' } : {} ) },
		vertex: /* wgsl */`
	${ fade ? `let fe = ${ batch.fadeEntry() }; let id = fe.index; o.blendStone = vec2f( fe.fade, fe.outgoing );` : `let id = ${ batch.recordIndex() };` }
	let origin = ${ base }; let shape = ${ dimensions };
	let size = vec3f( shape.z, origin.w, shape.w );
	let p = v.position * size;
	let n = normalize( v.normal / size );
	let turn = mat2x2f( shape.xy, vec2f( -shape.y, shape.x ) );
	let offset = turn * p.xz;
	let norm = turn * n.xz;
	v.useWorld = true;
	v.worldPos = origin.xyz + vec3f( offset.x, p.y, offset.y );
	v.prevWorldPos = v.worldPos;
	v.worldNormal = vec3f( norm.x, n.y, norm.y );
	o.mineralP = p + vec3f( shape.y, shape.x, origin.w );
	o.rock = vec4f( ${ colour }.rgb, v.position.y - ${ colour }.a );`,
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
	s.albedo = stone * ( sky * occlusion * ( 1. - .47 * wet ) ) + vec3f( .007, .01, .016 ) * max( in.N.y, 0. );
	${ fade ? 'if ( ! lodFadeVisible( in.pixel, in.vs.blendStone.x, in.vs.blendStone.y > .5 ) ) { discard; }' : '' }`,
	} );

}

// Each 5–84 triangle cobble fits one compiler leaf. Use that leaf's
// index interval once, shared by every occurrence of the same model.
function stoneLeaf( pack, variant, level ) {

	const key = 'cobble-' + variant + '-' + level;
	const geometry = decodeCompiledVertexMesh( pack.get( 'source/' + key ) );
	const { indices, nodes, nodeCount } = decodeCompiledGeometry( pack.get( key ), geometry );
	if ( nodeCount !== 1 ) throw Error( 'Expected a single cluster for ' + key );
	const first = nodes[ 2 ], count = nodes[ 3 ];
	geometry.setIndex( new BufferAttribute( indices.subarray( first, first + count ), 1 ) );
	return { geometry };

}

function installStones( batch, { spheres, attributes }, stamp ) {

	const { extent, pose, mineral } = attributes;
	const { data } = batch;
	for ( let id = 0; id < extent.count; ++ id ) {

		const x = spheres[ 4 * id ], z = spheres[ 4 * id + 2 ];
		const radius = extent.getX( id ), depth = extent.getZ( id );
		const c = pose.getX( id ), s = pose.getY( id );
		const at = 16 * id;
		data[ at ] = x;
		data[ at + 1 ] = spheres[ 4 * id + 1 ];
		data[ at + 2 ] = z;
		data[ at + 3 ] = extent.getY( id );
		data[ at + 4 ] = c;
		data[ at + 5 ] = s;
		data[ at + 6 ] = radius;
		data[ at + 7 ] = depth;
		data.set( mineral.array.subarray( 4 * id, 4 * id + 4 ), at + 8 );
		stamp( x, z, Math.hypot( c * radius, s * depth ), Math.hypot( s * radius, c * depth ), pose.getZ( id ) );

	}

}

export function addStones( ctx ) {

	const { gpu, scene, pack, stamp } = ctx;

	const inventory = readCells( pack, 'stones' );
	const levels = [ 42, 19, 9.5, 0 ];
	const variants = 1 + inventory.prototypes.reduce( ( max, id ) => Math.max( max, id ), 0 );
	const kinds = [];
	for ( let i = 0; i < variants; ++ i ) for ( let level = 0; level < levels.length; ++ level )
		kinds.push( stoneLeaf( pack, i, level ) );
	const batch = new InstanceBatch( 'Thaw.stones', kinds, { maxInstances: inventory.prototypes.length, fade: true, gpu } );
	installStones( batch, inventory, stamp );
	batch.upload();
	const main = batch.createMesh( mineralSurface( batch, false ) );
	const transition = batch.createFadeMesh( mineralSurface( batch, true ) );
	main.staticVelocity = transition.staticVelocity = true;
	scene.add( main, transition );
	installCells( ctx, batch, inventory, 43, levels );

}
