import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { BufferGeometry, Float32BufferAttribute, encodeCompiledVertexMesh, readCompiledBatches } from 'aezakmi/geometry';
import { encodeVegetationPlacements } from '@aezakmi/library/authoring';
import { bakeWebPTextures, buildGeometryPacks, compileBlenderBatches, encodeVisibilityPage } from '@aezakmi/baker';
import { readSurvey } from '../Survey.js';
import { brushTypes } from '../WithyLayout.js';
import { floorGrid } from '../GroundLayout.js';
import { bankMeshes } from '../Bank.js';
import { bakeWinter, editingMesh, readPrototypes } from './winter.js';
import { bakeBrush, buildBrush, shoots } from './brush.js';
import { buildGrove } from './grove.js';
import { winterTextures } from './assets.js';
import { bakeHorizon } from './horizon.js';
import { bakeWater } from './water.js';
import { bakeStones } from './stones.js';
import { prepareLight, bakeLight } from './gi.js';

const scene = resolve( import.meta.dirname, '..' );
const scratch = resolve( scene, '../../target/thaw' );
const authoring = join( scene, 'authoring/River.blend' );
const runner = process.env.BLENDERCLI || resolve( scene, '../../../aezakmi/target/blendercli-v0.4.0/blender' );
const check = process.argv.includes( '--check' );
process.env.CARGO_TARGET_DIR = scratch;
mkdirSync( scratch, { recursive: true } );
if ( ! execFileSync( runner, [ '--version' ], { encoding: 'utf8' } ).includes( 'build hash: e42ae2ca134d' ) )
	throw Error( 'Expected the pinned BlenderCLI v0.4.0.' );

function blender( script, input ) {

	execFileSync( runner, [ '-b', '--factory-startup', '--disable-autoexec', '-noaudio', '-t', '4',
		'--python-exit-code', '1', ...( input ? [ input ] : [] ), '-P', join( import.meta.dirname, script ), '--', scratch ],
	{ stdio: 'inherit', env: { ...process.env, XDG_CACHE_HOME: scratch } } );

}

function sample( source ) {

	blender( 'survey.py', source );
	const bytes = readFileSync( join( scratch, 'terrace.bin' ) );
	const data = bytes.buffer.slice( bytes.byteOffset, bytes.byteOffset + bytes.length );
	const [ cols, rows ] = new Uint32Array( data, 0, 2 );
	const base = 8 + ( cols + rows ) * 4;
	return {
		along: new Float32Array( data, 8, cols ), across: new Float32Array( data, 8 + cols * 4, rows ),
		elevations: new Int16Array( data, base, cols * rows ), cover: new Uint8Array( data, base + cols * rows * 2 ),
	};

}

const shootsByType = new Map( brushTypes.treeTypes.map( type => [ type, shoots( type ) ] ) );
const models = readPrototypes();
const plants = join( scratch, 'plants.json' );
if ( process.argv.includes( '--author' ) ) {

	if ( check ) throw Error( 'Choose authoring or verification' );
	blender( 'river.py' );
	const bank = join( scratch, 'bank.blend' ), ctx = readSurvey( sample( bank ) );
	const ground = Object.fromEntries( Array.from( shootsByType, ( [ name, geo ] ) => [ name, geo.guide ] ) );
	writeFileSync( plants, JSON.stringify( {
		stand: buildGrove( ctx ), brush: buildBrush( ctx ), trees: models.map( editingMesh ), ground,
	} ) );
	blender( 'plant.py', bank );
	blender( 'wood.py' );

}

const grid = sample( authoring );
const { stand, brush } = JSON.parse( readFileSync( plants, 'utf8' ) );
const { along, across, elevations, cover } = grid;
const vertices = new Float32Array( elevations.length * 3 );
// Keep the coordinates in the river's frame. Every row has one depth
// and repeats the nonuniform along-axis samples of the row above.
for ( let i = 0; i < elevations.length; ++ i ) {

	vertices[ i * 3 ] = along[ i % along.length ];
	vertices[ i * 3 + 1 ] = elevations[ i ] / 1000;
	vertices[ i * 3 + 2 ] = across[ Math.floor( i / along.length ) ];

}
const terrace = new BufferGeometry().setAttribute( 'position', new Float32BufferAttribute( vertices, 3 ) )
	.setAttribute( 'melt', new Float32BufferAttribute( cover, 1 ) );
const vertexMeshes = new Map( [ [ 'terrain/terrace', encodeCompiledVertexMesh( terrace ) ] ] );
const cellLayouts = new Map(), groups = bankMeshes( grid );
const { waterline, contact, placementCollection } = bakeStones( readSurvey( grid ) );
await buildGeometryPacks( [ {
	output: join( scene, 'public/stones.aezp' ), compression: 'gzip', readSource: () => ( { placementCollection } ),
} ], { check } );
bakeBrush( brush, shootsByType, vertexMeshes, cellLayouts );
const wood = compileBlenderBatches( { wood: join( scene, 'authoring/wood.blend' ) } );
const trees = await bakeWinter( stand, cellLayouts, check );
const placements = brush.map( ( { x, y, z, h, yaw, type, light }, seed ) =>
	( { position: [ x, y, z ], type, height: h, crown: h, yaw, seed, tint: [ light, light, light ] } ) );
const vegetationPlacements = new Map( [ [ 'trees/winter', trees ], [ 'plants/withies', encodeVegetationPlacements( { placements, plants: [] }, brushTypes ) ] ] );
for ( const [ id, mesh ] of wood.vertexMeshes ) vertexMeshes.set( id, mesh );
const { meshes: timber, boxes } = readCompiledBatches( new Map( [ ...wood.sceneData, ...wood.vertexMeshes, ...wood.visibilityPages ] ), 'wood' );
const lightSource = prepareLight( { ...readSurvey( grid ), stand, brush, timber, boxes, models, shootsByType } );
// Store visibility and snow loss together for a single RG8 lookup.
wood.visibilityPages.set( 'pebble-contact', contact );
wood.visibilityPages.set( 'contacts', encodeVisibilityPage( lightSource.contacts, 2 * floorGrid.res, floorGrid.res ) );
await buildGeometryPacks( [ {
	output: join( scene, 'public/terrace.aezp' ), compression: 'gzip', readSource: () => ( { ...wood, groups, vertexMeshes, vegetationPlacements, cellLayouts } ),
} ], { check } );
await bakeWater( readSurvey( grid ), { check, waterline } );
bakeHorizon( { check } );
await bakeWebPTextures( join( scene, 'public' ), winterTextures(), { check } );
const light = bakeLight( lightSource, { check } );
console.log( stand.length, 'trees and bushes,', brush.length, 'understory,', light.totalStored, 'bytes of packed indirect lighting' );
