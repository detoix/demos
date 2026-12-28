// Offline only. Use the park exporter with the same ProcThreeTree checkout as the understory.
import { winterMaps, winterSpecies } from '../scenes/thaw/WinterStand.js';
import { savePNG } from '../scenes/thaw/bake/png.js';
import { winterShoots } from './thaw-shoots.js';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { readCompiledGeometryPack, writeCompiledGeometryPack } from 'aezakmi/geometry';
import { decodeVegetationPrototypes, encodeVegetationPrototypes, inflateVegetationPack, readVegetationPrototypePack } from 'aezakmi/world/vegetation';
import { treeCatalogURL } from '@aezakmi/library/authoring';

const exporter = new URL( '../../archviz/tools/tree-generator/', import.meta.url );
const source = new URL( '../../ProcThreeTree/', import.meta.url );
const record = 'garden-forest/prototypes';

// Share four tree forms per species and four riparian shrubs. Bare crowns
// spend more triangles on the branch skeleton, including the distant mesh.
const species = [
	{ species: 'Black Alder', template: 'oak', height: 12, crown: 6, clusters: 16, margin: .17, width: .0095, shootLength: .86,
		forms: [
			{ radius: .132, bend: .74, branches: 22, forks: 6, lift: .57, start: .25 },
			{ radius: .112, bend: .45, branches: 31, forks: 4, lift: .93, start: .14 },
			{ radius: .117, bend: .85, branches: 27, forks: 5, lift: .68, start: .23 },
			{ radius: .14, bend: .59, branches: 22, forks: 6, lift: .84, start: .34 },
		],
		woodBudget: 6240, proxyBudget: 720, cards: 96, lowCards: 52, shadowCards: 7,
		bladeWidth: .029, droop: -.99, leafAreaIndex: .31 },
	{ species: 'Silver Birch', template: 'birch', height: 16, crown: 7, clusters: 16, margin: .18, width: .009, shootLength: .92,
		growth: { radius: .104, bend: .51, lift: .64, start: .21, droop: .72 },
		woodBudget: 6240, proxyBudget: 720, cards: 96, lowCards: 52, shadowCards: 7,
		bladeWidth: .022, droop: 1.4, leafAreaIndex: .24 },
	{ species: 'Norway Spruce', template: 'oak', height: 16, crown: 6, clusters: 16, margin: .24, needles: true, width: .187, shootLength: .59,
		// Different crown bases, branch spacing and pendulous growth for exposed and sheltered trees.
		forms: [
			{ radius: .26, branches: 42, start: .18, lift: .14, spread: .32, bend: .34, droop: .41 },
			{ radius: .22, branches: 45, start: .06, lift: .18, spread: .26, bend: .25, droop: .48 },
			{ radius: .216, branches: 57, start: .08, lift: .06, spread: .235, bend: .29, droop: .64 },
			{ radius: .254, branches: 49, start: .13, lift: .11, spread: .303, bend: .35, droop: .55 },
		],
		woodBudget: 6640, proxyBudget: 480, cards: 448, lowCards: 128, shadowCards: 14,
		bladeWidth: .172, droop: 1.57, leafAreaIndex: 3.2 },
	{ species: 'Red Osier Dogwood', forms: [
		{ bark: '#664638' }, { bark: '#664638', bend: .64, spread: .68 },
		{ species: 'Purple Willow', bark: '#68473e', lift: .82, spread: .42, start: .045 },
		{ species: 'Common Hazel', bark: '#63554a', branches: 15, spread: .69 },
	], template: 'bush', height: 1.8, crown: 1.6, clusters: 4, margin: .06, width: .014, shootLength: .32,
		woodBudget: 464, proxyBudget: 104, cards: 28, lowCards: 12, shadowCards: 3,
		bladeWidth: .047, droop: -.72, leafAreaIndex: .13 },
];

// Aezakmi stores linear AO in bark alpha and tangent XY and half roughness
// in the second map. Keep coverage in the alpha of the masked sprays.
function exportSurface( maps, size, albedo, orm, normal, mask = false ) {

	const colour = Buffer.alloc( size * ( 4 * size + 1 ) );
	const relief = Buffer.alloc( colour.length );
	for ( let j = 0; j < size; ++ j ) for ( let i = 0; i < size; ++ i ) {

		const k = 4 * ( j * size + i ), t = k + j + 1;
		// Keep the bleed colour through premultiplied canvas decoding, below the cutout threshold.
		colour.set( [ albedo[ k ], albedo[ k + 1 ], albedo[ k + 2 ], mask ? Math.max( 10, albedo[ k + 3 ] ) : orm[ k ] ], t );
		relief.set( [ normal[ k ], normal[ k + 1 ], Math.round( orm[ k + 1 ] * .5 ), 255 ], t );

	}
	const output = new URL( '../scenes/thaw/public/', import.meta.url );
	savePNG( new URL( mask ? maps.leavesAlbedo : maps.barkAlbedo, output ), size, size, colour, 6 );
	savePNG( new URL( mask ? maps.leavesNormal : maps.barkNormal, output ), size, size, relief, 6 );

}

async function exportSurfaces( recipe, maps ) {

	const { rules } = await import( new URL( 'src/rules.js', source ) );
	const { generateMaps } = await import( new URL( 'src/maps.js', source ) );
	const p = rules( { ...recipe.growth, species: recipe.species, seed: recipe.seed, height: recipe.height,
		barkResolution: recipe.height < 2 ? 256 : 512 } );
	if ( p.species !== recipe.species ) throw Error( 'Missing winter species ' + recipe.species );
	const bark = generateMaps( p, 'bark' );
	// Wet river birch bark loses its dry white sheen.
	if ( recipe.species === 'Silver Birch' ) {

		const pixels = bark.albedo.image.data;
		for ( let i = 0; i < pixels.length; i += 4 )
			for ( let c = 0; c < 3; ++ c ) pixels[ i + c ] *= .77;

	}
	exportSurface( maps, bark.albedo.image.width, bark.albedo.image.data, bark.orm.image.data, bark.normal.image.data );
	if ( ! recipe.needles ) return;

	const { foliageProfile } = await import( new URL( 'src/foliage.js', source ) );
	const { paintConifer } = await import( new URL( 'src/conifer.js', source ) );
	const n = 512, size = n * n;
	const albedo = new Uint8ClampedArray( 4 * size ), orm = new Uint8ClampedArray( 4 * size );
	const height = new Float32Array( size ), normal = new Uint8ClampedArray( 4 * size );
	paintConifer( p, foliageProfile( p ), [ .46, .56, .39 ], [ .65, .76, .52 ], { n, albedo, orm, height }, 4 );
	// The exporter orders the four spray UVs by the parent bud's
	// exposure. Keep shaded inner growth cool and older tips more olive.
	// Grade the RGB bleed too, so both mip levels and the relit views agree.
	const grades = [ [ .69, .74, .83 ], [ .84, .86, .92 ], [ 1.06, 1.01, .98 ], [ 1.22, 1.18, 1.10 ] ];
	// Take the slope from the same painted needle heights as the silhouette.
	for ( let i = 0; i < size; ++ i ) {

		const x = i % n, y = Math.floor( i / n );
		const grade = grades[ ( y >= n / 2 ? 2 : 0 ) + ( x >= n / 2 ? 1 : 0 ) ];
		for ( let c = 0; c < 3; ++ c ) albedo[ 4 * i + c ] *= grade[ c ];
		const dx = x && x < n - 1 ? ( height[ i - 1 ] - height[ i + 1 ] ) * 1.4 : 0;
		const dy = y && y < n - 1 ? ( height[ i - n ] - height[ i + n ] ) * 1.4 : 0;
		const scale = 127 / Math.hypot( dx, dy, 1 );
		normal[ 4 * i ] = 128 + scale * dx;
		normal[ 4 * i + 1 ] = 128 + scale * dy;

	}
	exportSurface( maps, n, albedo, orm, normal, true );

}

function prototype( template, name ) {

	const plant = structuredClone( template );
	function rename( object, keys ) {

		for ( const key of keys ) if ( object[ key ] )
			object[ key ] = object[ key ].replace( '/' + template.name + '/', '/' + name + '/' );

	}
	plant.name = name;
	rename( plant.meshes, Object.keys( plant.meshes ) );
	for ( const level of [ ...plant.chain, ...plant.shadowChain ] ) rename( level, [ 'wood', 'twigs', 'foliage' ] );
	for ( const cluster of plant.clusters ) rename( cluster, [ 'high', 'low' ] );
	return plant;

}

export async function growTrees() {

	const pkg = JSON.parse( readFileSync( new URL( 'package.json', source ) ) );
	if ( pkg.version !== '2.26.0' ) throw Error( 'Expected ProcThreeTree 2.26.0' );
	const catalogue = readCompiledGeometryPack( await inflateVegetationPack( readFileSync( treeCatalogURL ) ) );
	const { prototypes } = decodeVegetationPrototypes( catalogue.get( record ) );
	const entries = new Map(), views = {}, plants = [];
	// The exporter may have an older installed copy. Bind the generator
	// to the pinned source and the exporter's own Three.js dependency.
	const three = new URL( 'node_modules/three/', exporter );
	const hooks = registerHooks( { resolve( id, context, next ) {

		if ( id === pkg.name ) id = new URL( 'src/index.js', source ).href;
		else if ( id === 'three' ) id = new URL( 'build/three.module.js', three ).href;
		else if ( id.startsWith( 'three/addons/' ) ) id = new URL( 'examples/jsm/' + id.slice( 13 ), three ).href;
		return next( id, context );

	} } );
	try {

		const { bakePlant } = await import( new URL( 'prototype.mjs', exporter ) );
		for ( const base of species ) for ( let i = 0; i < 4; ++ i ) {

			const tile = plants.length;
			const { species = base.species, ...growth } = base.forms?.[ i ] ?? base.growth ?? {};
			const recipe = { ...base, species, growth, source: 'procthreetree', seed: 24613 + tile * 745 };
			const plant = prototype( prototypes.find( p => p.name === recipe.template ), 'winter-' + tile );
			await bakePlant( recipe, plant, entries, views );
			plant.maps = winterMaps( winterSpecies[ tile ] );
			if ( winterSpecies[ tile ] !== winterSpecies[ tile - 1 ] ) await exportSurfaces( recipe, plant.maps );
			plant.barkUvScale = [ 1, recipe.height < 2 ? 1 : .47 ];
			plant.behavior.transmittance = recipe.needles ? [ .34, .44, .25 ] : [ 0, 0, 0 ];
			// Only the spruce retains foliage. An empty response bakes zero
			// displacement for every part of a bare plant, including its impostor.
			if ( ! recipe.needles ) plant.behavior.wind = {};
			plant.behavior.thinSpecular = .035;
			// Detail budgets in projected pixels for the two mesh levels.
			const limit = tile >= 12 ? 131 : tile >= 8 ? 112 : 118;
			plant.chain[ 1 ].budget = limit;
			plant.chain[ 2 ].budget = tile >= 12 ? 59 : tile >= 8 ? 29 : 48;
			plants.push( plant );

		}

	} finally {

		hooks.deregister();

	}
	entries.set( record, encodeVegetationPrototypes( plants ).bytes );
	entries.set( 'garden-forest/mesh-views', new TextEncoder().encode( JSON.stringify( views ) ) );
	const pack = () => writeCompiledGeometryPack( Array.from( entries, ( [ name, bytes ] ) => ( { name, bytes } ) ) );
	const { meshes } = readVegetationPrototypePack( pack(), { materializeLeaves: false } );
	for ( const [ i, plant ] of plants.entries() )
		await winterShoots( exporter, species[ i >> 2 ], plant, entries, meshes.get( plant.meshes.wood ) );
	entries.set( record, encodeVegetationPrototypes( plants ).bytes );
	return pack();

}
