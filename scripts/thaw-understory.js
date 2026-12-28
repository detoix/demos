// Offline conversion of ProcThreeTree's model export into fixed, lit 3D cuts.
// TreeGen Studio 2.26.0, Three.js r187. See ProcThreeTree-LICENSE.txt.
import { readFileSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { gzipSync } from 'node:zlib';
import { brushTypes, shootFields, shootLevels } from '../scenes/thaw/WithyLayout.js';

const source = new URL( '../../ProcThreeTree/', import.meta.url );
const three = new URL( '../../archviz/tools/tree-generator/node_modules/three/', import.meta.url );
function requireVersion( root, expected ) {

	const pkg = JSON.parse( readFileSync( new URL( 'package.json', root ) ) );
	if ( pkg.version !== expected ) throw Error( 'Expected ' + pkg.name + ' ' + expected );

}
requireVersion( source, '2.26.0' );
requireVersion( three, '0.187.0' );
const hooks = registerHooks( { resolve( id, context, next ) {

	if ( id === 'three' ) id = new URL( 'build/three.module.js', three ).href;
	else if ( id.startsWith( 'three/addons/' ) ) id = new URL( 'examples/jsm/' + id.slice( 13 ), three ).href;
	return next( id, context );

} } );
const { Color, Vector3 } = await import( 'three' );
const { grow } = await import( new URL( 'src/grow.js', source ) );
const { rules } = await import( new URL( 'src/rules.js', source ) );
const { visibleGeometry } = await import( new URL( 'editor/model-export.js', source ) );
hooks.deregister();

const sapling = { height: 2, density: 0, branches: 6, forks: 3, spread: .37, lift: .85, radius: .018, bend: .45 };
const winter = { height: 1, detail: 'closeup', variant: 'dry', leaf: '#917242', tips: '#c5a479' };
const recipes = {
	willow: { ...sapling, species: 'Grey Willow' },
	leader: { ...sapling, species: 'Silver Birch', branches: 9, start: .33, lift: .83, spread: .22 },
	root: { ...sapling, species: 'Black Alder', surfaceRoots: .82, radius: .12 },
	rush: { ...winter, species: 'Tufted Hairgrass', density: .048 },
	weed: { ...winter, species: 'Common Reed', density: .115, spread: .42, leaf: '#73522d' },
};
// Alternate young upright stools, older open clumps, and wind-bent regrowth.
// Change growth parameters before exporting, so the forks follow each cane.
const willows = [
	{ branches: 6, forks: 3, spread: .37, lean: .13, lift: .85, height: 2 },
	{ branches: 4, forks: 4, spread: .21, lean: -.05, lift: .94, height: 2.26 },
	{ branches: 7, forks: 3, spread: .58, lean: .23, lift: .67, height: 1.65 },
	{ branches: 5, forks: 4, spread: .48, lean: -.24, lift: .78, height: 1.81 },
	{ branches: 7, forks: 2, spread: .32, lean: .18, lift: .89, height: 2.08 },
];

// Follow the original ring layout of woody stems and the folded surfaces of
// each grass blade. Subsample rows and columns, never face them at the eye.
function surface( target, source, rows, columns, closed, scale, transform, colour ) {

	const { points, colors, indices } = target;
	const offset = points.length / 3;
	const width = columns.length;
	for ( const [ row, stations ] of rows.entries() ) {

		const ring = columns.map( i => new Vector3().fromBufferAttribute( source.position, stations + i ) );
		const centre = new Vector3();
		for ( const v of ring ) centre.add( v );
		centre.divideScalar( width );
		for ( const [ j, v ] of ring.entries() ) {

			const edge = v.sub( centre ).multiplyScalar( scale );
			// A terminal shoot can taper below a micron. Give the scaled
			// wood a small fixed radius before rounding the exported mesh.
			if ( closed ) edge.clampLength( .00154 - .00094 * row / ( rows.length - 1 ), Infinity );
			points.push( ...transform( edge.add( centre ) ).toArray() );
			colors.push( ...( colour ?? new Vector3().fromBufferAttribute( source.color, stations + columns[ j ] ) ).toArray() );
			if ( row && ( closed || j < width - 1 ) ) {

				const a = offset + ( row - 1 ) * width, b = a + j, c = a + ( j + 1 ) % width;
				indices.push( b, c, c + width, b, c + width, b + width );

			}

		}

	}

}

function branches( { wood }, form, variant, levels ) {

	const { lodGrids, rigLinks } = wood;
	const source = visibleGeometry( wood ).attributes;
	const roots = form === 'root', leader = form === 'leader';
	const tone = new Color( roots ? 0x4f3d2c : leader ? 0x614f46 : [ 0x6d493e, 0x54352e, 0x68473e, 0x57493c, 0x6a3e34 ][ variant ] );
	const parts = new Map( [ [ 0, 0 ] ] );
	const width = leader ? .13 : .52, girth = leader ? .92 : .57;
	const fit = p => p.set( p.x * width, p.y * ( leader ? .52 : .625 ) - .045, p.z * width );
	// Fold the exposed root plate down the cut, retaining the actual
	// alder root taper, bends and lateral branching.
	const root = v => {

		const drop = Math.hypot( v.x, v.z ) * 1.64 - v.y;
		// Local +Z points into the channel. The shoulder comes out of
		// the bluff first, then the finer tips trail down its face.
		const bend = Math.sin( 17 * v.z + 8 * drop + variant ) * .043;
		return v.set( v.x * .9 + bend, .045 - drop, v.z * .51 + .36 * drop + .13 * Math.sin( drop * 4.5 ) );

	};
	const segments = [ [ 7, 4, 2, 1 ], [ 5, 3, 1 ], [ 3, 2 ] ];
	let start = 0, count = 0;
	for ( let i = 0; i < lodGrids.length; i += 3 ) {

		const [ rows, sides, level ] = lodGrids.subarray( i, i + 3 );
		const p = start;
		start += ( sides + 1 ) * ( rows + 1 );
		const parent = rigLinks[ i ];
		if ( roots !== ( parent < 0 ) || level > 3 ) continue;
		let part = parts.get( parent );
		if ( roots ) {

			if ( level === 1 ) ++ count;
			part = ( count - 1 ) % levels.length;

		} else if ( parent === 0 && level > 0 ) part = count ++ % levels.length;
		parts.set( i / 3, part );
		const rgb = tone.clone().multiplyScalar( .67 + .17 * level + .14 * Math.sin( i ) );
		for ( const [ lod, target ] of levels[ part ].entries() ) {

			if ( level === 3 && ( lod || i % 9 ) ) continue;
			if ( level === 2 && ( lod === 2 || ( lod === 1 && i % 6 ) ) ) continue;
			const steps = Math.min( rows, segments[ lod ][ level ] );
			const rings = Array.from( { length: steps + 1 }, ( _, k ) => p + Math.round( k * rows / steps ) * ( sides + 1 ) );
			const taper = roots ? .29 : level > 1 ? ( leader ? 2.7 : 2 ) : girth;
			const scale = taper * [ 1, 1.19, 1.48 ][ lod ];
			surface( target, source, rings, [ 0, Math.round( sides / 3 ), Math.round( sides * 2 / 3 ) ],
				true, scale, roots ? root : fit, rgb );

		}

	}

}

function grasses( { foliage }, form, levels ) {

	const src = visibleGeometry( foliage ).attributes;
	const rush = form === 'rush';
	const fit = rush ? p => p.set( p.x * 1.52, p.y * 1.84 - .047, p.z * 1.52 ) : p => p.set( p.x, p.y * .83 - .047, p.z );
	for ( const [ lod, target ] of levels[ 0 ].entries() ) {

		const scale = [ 1, 1.35, 1.58 ][ lod ];
		if ( rush ) {

			// Tufted hairgrass has eight transverse strips per folded blade.
			// Blades run centre to rim. Retain the outer drooping blades
			// in every cut to keep the silhouette of the dried basal tuft.
			const blades = [ 0, 3, 5, 6, 9, 10, 13, 16, 1, 4, 8, 14, 2, 7, 11, 12, 15 ];
			for ( const i of blades.slice( 0, [ 17, 12, 8 ][ lod ] ) ) {

				const rows = [ [ 0, 2, 5, 8 ], [ 0, 4, 8 ], [ 0, 4, 8 ] ][ lod ];
				surface( target, src, rows.map( r => 27 * i + r * 3 ), lod ? [ 0, 2 ] : [ 0, 1, 2 ], false, scale * 1.68, fit );

			}

		} else {

			// Two dried reed culms. Each has four five-sided segments and
			// nine folded leaves. A few old blades persist through the thaw.
			for ( const start of [ 0, 264 ] ) {

				const rows = [ [ 0, 12, 24, 36, 42 ], [ 0, 24, 42 ], [ 0, 42 ] ][ lod ];
				surface( target, src, rows.map( i => i + start ), [ 0, 2, 3 ], true, scale * 1.12, fit );
				for ( const j of [ [ 1, 3, 4, 7, 8 ], [ 1, 4, 7 ], [ 4 ] ][ lod ] ) {

					const stations = [ 0, 9, 21 ].map( i => i + start + 48 + j * 24 );
					surface( target, src, stations, lod ? [ 0, 2 ] : [ 0, 1, 2 ], false, scale * 1.16, fit );

				}

			}

		}
		// Darken wet reed blades. Pale dry tufts show above the thaw line.
		const tint = rush ? [ .78, .81, 1.12 ] : [ .37, .39, .62 ];
		for ( let j = 0; j < target.colors.length; ++ j ) target.colors[ j ] *= tint[ j % 3 ];

	}

}

const output = {};
for ( const [ id, type ] of brushTypes.treeTypes.entries() ) {

	const form = type.slice( 0, -1 ), variant = Number( type.at( -1 ) );
	const spec = recipes[ form ];
	const recipe = rules( { ...spec, ...( form === 'willow' ? willows[ variant ] : {} ), seed: 6421 + 937 * id } );
	if ( recipe.species !== spec.species ) throw Error( 'Unknown species ' + spec.species );
	const { parts } = shootFields.find( field => field.forms.includes( form ) );
	const levels = Array.from( { length: parts }, () => shootLevels.map( () => ( { points: [], colors: [], indices: [] } ) ) );
	const model = grow( recipe );
	if ( parts === 3 ) branches( model, form, variant, levels );
	else grasses( model, form, levels );
	for ( const { points, colors, indices } of levels.flat() ) {

		if ( ! indices.length || points.length !== colors.length || ! points.every( Number.isFinite ) ||
			! colors.every( Number.isFinite ) ) throw Error( 'Invalid export ' + type );
		for ( const arr of [ points, colors ] ) for ( let j = 0; j < arr.length; ++ j ) arr[ j ] = Math.round( arr[ j ] * 1e6 ) / 1e6;

	}
	output[ type ] = levels;
	console.log( type, recipe.species, recipe.seed, ...shootLevels.map( ( _, i ) =>
		levels.reduce( ( n, cuts ) => n + cuts[ i ].indices.length / 3, 0 ) ) );

}
writeFileSync( new URL( '../scenes/thaw/authoring/understory.json.gz', import.meta.url ),
	gzipSync( JSON.stringify( output ), { level: 9 } ) );
