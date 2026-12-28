import { BufferGeometry, Float32BufferAttribute, encodeCompiledVertexMesh } from 'aezakmi/geometry';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { brushForms, shootGroups, shootLevels, shootKey } from '../WithyLayout.js';
import { bakeCells } from './cells.js';

const exportURL = new URL( '../authoring/understory.json.gz', import.meta.url );
const understory = JSON.parse( gunzipSync( readFileSync( exportURL ) ) );

export function shoots( type ) {

	const parts = understory[ type ];
	const guide = { points: [], indices: [] };
	for ( const [ { points, indices } ] of parts ) {

		const start = guide.points.length / 3;
		guide.points.push( ...points );
		guide.indices.push( ...indices.map( i => i + start ) );

	}
	return { parts, guide };

}

export function buildBrush( { rand, height, snow, toWorld, toRiver } ) {

	let random = rand( 3353 );
	const brush = [];
	function clump( form, x, z, h, light, y = height( x, z ) ) {

		const type = form + Math.floor( random() * brushForms[ form ] );
		const plant = { form, type, x, y, z, h, light, yaw: random() * 6.28 };
		brush.push( plant );
		return plant;

	}
	// Photograph landmarks. Keep a gap past the closest bush to reach the shingle.
	for ( const [ px, py, depth ] of [ [ 321, 112, 6.1 ], [ 368, 126, 5.85 ], [ 390, 105, 5.7 ],
		[ 427, 144, 5.9 ], [ 211, 199, 6.1 ], [ 73, 247, 6.85 ], [ 693, 163, 8.2 ], [ 825, 279, 5.7 ],
		[ 942, 360, 4.4 ], [ 1067, 344, 5.4 ], [ 1290, 354, 4.65 ] ] ) {

		const x = ( px - 640 ) * depth / 869;
		clump( 'leader', x, -depth, 2.38 - height( x, -depth ) + ( 289 - py ) * depth / 869, .62 + random() * .32 );

	}

	for ( let i = 0; i < 375; ++ i ) {

		const s = -18 + random() * 36;
		const d = 4.08 + .27 * Math.sin( s * 1.52 ) + ( random() - .5 ) * 1.78;
		const [ x, z ] = toWorld( s, d );
		const px = 640 - x * 869 / z;
		if ( Math.abs( s + 2.45 ) < .69 && d > 3.2 ) continue;
		const low = ( px > 476 && px < 702 ) || s > 1 && s < 3.2;
		const h = ( .77 + .96 * random() ) * ( low ? .43 : px > 700 && px < 1500 ? .66 : 1 );
		clump( 'willow', x, z, h, .55 + .67 * random() );

	}
	for ( let i = 0; i < 1280; ++ i ) {

		const s = -21 + random() * 40, d = -.3 + random() * 10.4;
		const [ x, z ] = toWorld( s, d ), depth = snow( x, z );
		if ( depth > .67 && random() < .8 ) continue;
		const bramble = d > 3 && random() > .63;
		clump( bramble ? 'weed' : 'rush', x, z, bramble ? .31 + .61 * random() : .055 + .19 * random(), .3 + random() * .85 );

	}
	for ( let i = 0; i < 190; ++ i ) {

		const s = -43 + random() * 70;
		// Follow the top of the steepest exposed step in the survey.
		// The slumped sections and the downstream bend move the crest.
		let crest = 0, drop = -Infinity;
		for ( let d = 21; d < 28; d += .08 ) {

			const loss = height( ...toWorld( s, d ) ) - Math.max( 0, height( ...toWorld( s, d - .64 ) ) );
			if ( loss > drop ) { crest = d; drop = loss; }

		}
		if ( i % 2 ) {

			const [ x, z ] = toWorld( s, crest );
			const size = Math.min( .32 + random() ** 2 * .98, .26 + drop );
			const root = clump( 'root', x, z, size, .67 + 1.13 * random(), height( x, z ) - .049 );
			root.yaw = -Math.atan( .62 ) + ( root.yaw - Math.PI ) * .32;

		} else clump( 'willow', ...toWorld( s, crest + .31 ), .3 + .8 * random(), .84 );

	}
	// Keep the photographed foreground independent of the outlying plants.
	random = rand( 1063945424 );
	for ( let i = 0; i < 308; ++ i ) {

		const s = -8.7 + random() * 13.2, d = 3.32 + random() * 3.19;
		const [ x, z ] = toWorld( s, d );
		const opening = Math.abs( s + 2.5 ) < .71;
		clump( 'weed', x, z, ( .32 + random() * 1.06 ) * ( opening ? .4 : 1 ), .23 + random() * .53 );

	}
	// Ochre wisps around hollows and runners coming through the thaw.
	for ( let i = 0; i < 340; ++ i ) {

		const s = -11 + random() * 19;
		const [ x, z ] = toWorld( s, 1.6 + random() * 6.6 );
		clump( 'rush', x, z, .08 + .266 * random(), .51 + .73 * random() );

	}
	for ( let i = 0; i < 78; ++ i ) {

		const s = -8.7 + random() * 13.8;
		const [ x, z ] = toWorld( s, 4.12 + random() * 2.12 );
		clump( 'willow', x, z, .39 + .49 * random(), .55 + .64 * random() );

	}
	// Break the strip at the two ends of the hollow. Move its willow
	// clumps in and out of old channels while preserving the photographed gap.
	for ( const p of brush ) {

		const [ s, d ] = toRiver( p.x, p.z );
		if ( p.form !== 'willow' || d > 8 || s > -9 && s < 3.2 ) continue;
		const drift = Math.min( 1, ( s > 0 ? s - 3.2 : -9 - s ) * .25 );
		const opening = .5 + .5 * Math.cos( .83 * s - 1 );
		p.h *= 1 + drift * ( opening * .94 - .67 );
		[ p.x, p.z ] = toWorld( s, d + drift * ( 1.24 * Math.sin( .65 * s ) + random() * 1.81 - .74 ) );
		p.y = height( p.x, p.z );

	}

	// Shrubs shelter on the raised sides of the trail, with isolated
	// rushes and ochre seed heads showing through the melting crust.
	for ( const [ cx, cz, w, h, count ] of [
		[ -4.1, 5.7, 2.3, 1.4, 17 ], [ -10.8, 1.8, 3.4, 1.87, 30 ], [ -9, 13, 3.2, 1.4, 20 ],
		[ 4.3, 8.7, 2.5, 1.8, 23 ], [ 10.1, 10.4, 3.6, 2.25, 30 ], [ 15.4, 5, 3, 1.37, 24 ],
		[ 18.6, -.4, 3, 1.26, 19 ], [ -14, -4, 2, 1.36, 16 ], [ -8, 8, 1.3, .76, 11 ],
		[ -12.6, -20.5, 2.1, 1.4, 13 ], [ 21.3, -.9, 3.1, 1.98, 18 ],
	] ) {

		// Coppice grows in colonies. Smaller stems and grass break up the
		// bare bases on the snow instead of scattering isolated canes.
		let baseX, baseZ, size;
		for ( let j = 0; j < count; ++ j ) {

			const r = Math.sqrt( random() ), a = random() * 6.28;
			const t = random(), light = .63 + random() * .62, slot = j % 6;
			if ( ! slot ) {

				baseX = cx + Math.cos( a ) * r * w;
				baseZ = cz + Math.sin( a ) * r * w * .67;
				size = h * ( .84 + .66 * t ) * ( 1.16 - .5 * r );
				clump( 'willow', baseX, baseZ, size, light );

			} else {

				const offset = size * ( .08 + .23 * r );
				const x = baseX + Math.cos( a ) * offset, z = baseZ + Math.sin( a ) * offset;
				const form = slot < 4 ? 'willow' : slot === 4 ? 'weed' : 'rush';
				clump( form, x, z, size * ( 1.06 - slot * .16 ) * ( .65 + .58 * t ), light );

			}

		}

	}
	for ( let i = 0; i < 640; ++ i ) {

		const x = -17 + 36 * random(), z = 1 + 16 * random();
		if ( toRiver( x, z )[ 1 ] > -.5 || snow( x, z ) > .73 || snow( x, z ) < .29 ) continue;
		clump( random() < .84 ? 'rush' : 'weed', x, z, .13 + .48 * random(), .55 + .67 * random() );

	}
	// The close banks need fine side shoots, especially against the snow.
	for ( const [ s, d, h, count ] of [
		[ -19, 7.8, 1.35, 14 ], [ -24, 7, 1.5, 12 ], [ -31, 12.7, 1.3, 6 ],
		[ 19, 9.6, 1.3, 10 ], [ 23, 11.4, 1.6, 11 ], [ 28, 8, 1.2, 9 ], [ 26, 12.8, .96, 7 ],
		[ 16, 26.4, 1.6, 12 ], [ 20, 26.7, 2.3, 16 ], [ 26, 25.1, 1.8, 13 ],
	] ) {

		for ( let i = 0; i < count; ++ i ) {

			const [ x, z ] = toWorld( s + 5 * random() - 2.5, d + 2.4 * random() - 1.2 );
			clump( 'willow', x, z, h * ( .41 + .82 * random() ), .52 + .74 * random() );
			clump( 'rush', x + .21, z, .14 + .37 * random(), .4 + .62 * random() );

		}

	}
	// Dry grass survives below the rails, where the path misses it.
	for ( const [ x, z ] of [ [ -13, -.3 ], [ -8, 4 ], [ -4.4, 7 ], [ -2.96, 8.29 ],
		[ 1.52, 8.96 ], [ 3.7, 10.1 ], [ 7.7, 12 ], [ 13.9, 15 ] ] ) {

		for ( let j = 0; j < 17; ++ j ) {

			const t = random() - .5;
			clump( j % 4 ? 'rush' : 'weed', x + t * 1.45, z + t + random() - .65, .12 + .51 * random(), .4 + .7 * random() );

		}

	}
	return brush;

}

export function bakeBrush( brush, shootsByType, vertexMeshes, cellLayouts ) {

	for ( const group of shootGroups( brush ) )
		bakeField( group, shootsByType, vertexMeshes, cellLayouts );

}

function bakeField( { name, models, parts: clustersPerPlant, plants: brush }, shootsByType, vertexMeshes, cellLayouts ) {

	const bounds = new Map();
	for ( const type of models ) {

		const { parts } = shootsByType.get( type );
		if ( parts.length !== clustersPerPlant ) throw Error( 'Stale exported sectors for ' + type );
		bounds.set( type, parts.map( ( cuts, part ) => {

			if ( cuts.length !== shootLevels.length ) throw Error( 'Stale exported levels for ' + type );
			let sphere;
			for ( const [ level, { points, colors, indices } ] of cuts.entries() ) {

				const mesh = new BufferGeometry().setIndex( indices )
					.setAttribute( 'position', new Float32BufferAttribute( points, 3 ) )
					.setAttribute( 'color', new Float32BufferAttribute( colors, 3 ) );
				mesh.computeVertexNormals();
				mesh.computeBoundingSphere();
				if ( sphere ) sphere.union( mesh.boundingSphere );
				else sphere = mesh.boundingSphere.clone();
				vertexMeshes.set( shootKey( type, part, level ), encodeCompiledVertexMesh( mesh ) );

			}
			return sphere;

		} ) );

	}
	const count = brush.length * clustersPerPlant;
	const spheres = new Float32Array( 4 * count ), sizes = new Float32Array( count ), prototypes = new Uint16Array( count );
	for ( const [ i, { type, x, y, z, h, yaw } ] of brush.entries() ) {

		const c = Math.cos( yaw ), s = Math.sin( yaw );
		for ( const [ part, { center, radius } ] of bounds.get( type ).entries() ) {

			const id = i * clustersPerPlant + part;
			spheres.set( [ x + h * ( c * center.x + s * center.z ), y + h * center.y,
				z + h * ( c * center.z - s * center.x ), h * radius ], 4 * id );
			sizes[ id ] = h;
			prototypes[ id ] = models.indexOf( type ) * clustersPerPlant + part;

		}

	}
	bakeCells( name, { spheres, prototypes, sizes }, 3, { vertexMeshes, cellLayouts } );

}
