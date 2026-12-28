import { decodeCompiledVertexMesh } from 'aezakmi/geometry';
import { InstanceBatch } from 'aezakmi/scene';
import { lodFadeModule, standard } from 'aezakmi/rendering';
import { readCells, installCells } from './Cells.js';
import { shootGroups, shootLevels, shootKey } from './WithyLayout.js';

function understoryMaterial( batch, fade, clustersPerPlant ) {

	const [ origin, pose ] = batch.record( 'plant' );
	return standard( {
		gpu: batch.gpu, name: 'Winter understory', side: 'double', roughness: .93, vertexColors: true,
		deform: 'none',
		modules: [ batch.module, ...( fade ? [ lodFadeModule ] : [] ) ],
		attributes: { aKind: 'f32' }, varyings: fade ? { thinning: 'vec2f' } : {},
		vertex: /* wgsl */`
	${ fade ? `let fe = ${ batch.fadeEntry() }; let id = fe.index; o.thinning = vec2f( fe.fade, fe.outgoing );` : `let id = ${ batch.recordIndex() };` }
	// Both sides of a fade share the one transform and tint of the plant.
	let plant = id / ${ clustersPerPlant }u;
	let base = ${ origin }; let pose = ${ pose };
	let rot = mat2x2f( pose.xy, vec2f( -pose.y, pose.x ) );
	let point = rot * v.position.xz;
	let branch = rot * v.normal.xz;
	v.color = vec4f( v.color.rgb * pose.z, 1. );
	v.useWorld = true;
	v.worldPos = base.xyz + vec3f( point.x, v.position.y, point.y ) * base.w;
	v.prevWorldPos = v.worldPos;
	v.worldNormal = vec3f( branch.x, v.normal.y, branch.y );
	`,
		surface: /* wgsl */`
	s.specularIntensity = .14;
	${ fade ? 'if ( ! lodFadeVisible( in.pixel, in.vs.thinning.x, in.vs.thinning.y > .5 ) ) { discard; }' : '' }`,
	} );

}

export function addWithies( ctx ) {

	for ( const group of shootGroups( ctx.brush ) ) addField( ctx, group );

}

function addField( ctx, { name, models, parts: clustersPerPlant, plants: brush } ) {

	const { gpu, scene, pack } = ctx;
	const inventory = readCells( pack, name, brush.length * clustersPerPlant );
	const kinds = [];
	for ( const type of models ) for ( let part = 0; part < clustersPerPlant; ++ part ) {

		for ( let level = 0; level < shootLevels.length; ++ level )
			kinds.push( { geometry: decodeCompiledVertexMesh( pack.get( shootKey( type, part, level ) ) ) } );

	}
	const batch = new InstanceBatch( 'Thaw.' + name, kinds, {
		maxInstances: brush.length, selectionCapacity: inventory.prototypes.length * 2, fade: true, gpu, attributes: { color: 3 },
	} );
	for ( const [ id, { x, y, z, h, light, yaw } ] of brush.entries() ) {

		batch.data.set( [ x, y, z, h, Math.cos( yaw ), -Math.sin( yaw ), light ], id * 16 );

	}
	batch.upload();
	const main = batch.createMesh( understoryMaterial( batch, false, clustersPerPlant ) );
	const transition = batch.createFadeMesh( understoryMaterial( batch, true, clustersPerPlant ) );
	scene.add( main, transition );
	installCells( ctx, batch, inventory, 75, shootLevels );

}
