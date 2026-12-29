import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { Color } from 'aezakmi/math';
import { mergeGeometries } from 'aezakmi/geometry';
import { readVegetationPrototypePack } from 'aezakmi/world/vegetation';
import { encodeVegetationPlacements, gardenTreeCellFields, impostorBounds, readGardenPrototypes, webPTextureMaps } from '@aezakmi/library/authoring';
import { buildVegetationPacks, encodeCellLayout } from '@aezakmi/baker';
import { standCellSize, standTypes, treeAsset, winterMaps, winterSpecies, spruceType, impostorCutoff, needleCutoff, needleAO } from '../WinterStand.js';

const catalog = new URL( './trees.aezp', import.meta.url );
const output = fileURLToPath( new URL( '../public/' + treeAsset, import.meta.url ) );

// The full-detail views share the coarse crown's placement bounds.
export function readPrototypes() {

	const bytes = gunzipSync( readFileSync( catalog ) );
	const { prototypes, meshes, impostorShapes } = readVegetationPrototypePack( bytes, {
		names: standTypes.treeTypes, materializeLeaves: false, requireImpostors: true,
	} );
	const models = [];
	for ( const model of prototypes ) {

		const species = winterSpecies[ standTypes.treeTypes.indexOf( model.name ) ];
		const maps = winterMaps( species );
		const cutout = model.foliageCutout;
		if ( spruceType( model.name ) ? cutout?.alphaTest !== needleCutoff || cutout.ao !== needleAO : cutout )
			throw Error( 'Stale foliage cutout for ' + model.name );
		if ( Object.entries( maps ).some( ( [ key, file ] ) => model.maps[ key ] !== file ) ||
			model.behavior.transmittance.some( value => ( value > 0 ) !== spruceType( model.name ) ) )
			throw Error( 'Stale winter material for ' + model.name );
		const bark = meshes.get( model.meshes.shadowSolid );
		const cards = mergeGeometries( model.clusters.map( cluster => meshes.get( cluster.low ) ) );
		const { center, radius, rh, hv } = impostorBounds( { bark, cards } );
		const bounds = [ ...center.toArray(), radius, rh, hv ];
		const fit = impostorShapes?.[ model.name ];
		if ( fit?.cutoff !== impostorCutoff( model.name ) ||
			bounds.some( ( v, i ) => Math.abs( v - fit.bounds[ i ] ) > 1e-5 ) ) throw Error( 'Stale tree views for ' + model.name );
		cards.dispose();
		models.push( { model, trunk: bark, wood: meshes.get( model.meshes.wood ), crown: meshes.get( model.meshes.shadowMasked ) } );

	}
	return models;

}

// Use the actual linked trunk and branch meshes as the Blender editing guides.
// Blender placement scales are in metres, so normalize the prototypes once.
export function editingMesh( { model, wood, crown } ) {

	const points = [], indices = [];
	for ( const mesh of [ wood, crown ] ) {

		const offset = points.length / 3, p = mesh.attributes.position;
		for ( let j = 0; j < p.count; ++ j )
			points.push( p.getX( j ) / model.crown, p.getY( j ) / model.height, p.getZ( j ) / model.crown );
		for ( const index of mesh.index.array ) indices.push( index + offset );

	}
	return { points, indices };

}

// The same RGB multiplier colours each terminal shoot in meshes, the
// relit atlas and the bounce bake. Keep the trunk's own bark reflectance.
export function shootTint( { tile, tone, tint } ) {

	const colour = new Color( tone ).multiplyScalar( tint ).toArray();
	if ( tile >= 8 && tile < 12 ) return colour;
	const shoot = tile < 4 ? [ 1.18, .83, .67 ] : tile < 8 ? [ .32, .213, .19 ] : [ .86, .73, .62 ];
	return shoot.map( ( value, i ) => value * tint + colour[ i ] );

}

function placement( tree, seed ) {

	const { tile, x, y, z, w, h, yaw } = tree;
	return { type: standTypes.treeTypes[ tile ], position: [ x, y, z ], height: h, crown: w, yaw, seed, tint: shootTint( tree ) };

}

export async function bakeWinter( stand, cellLayouts, check ) {

	const placements = stand.map( placement );
	const models = await readGardenPrototypes( catalog, standTypes.treeTypes );
	const fields = gardenTreeCellFields( placements, models, standCellSize );
	for ( const [ type, { cells } ] of fields ) cellLayouts.set( 'default/' + type, encodeCellLayout( cells ) );
	await buildVegetationPacks( [ { catalog, output, names: standTypes.treeTypes, mapTextures: webPTextureMaps } ], { check } );
	return encodeVegetationPlacements( { placements, plants: [] }, standTypes );

}
