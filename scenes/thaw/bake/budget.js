import { sceneTriangleCounts } from 'aezakmi/app';
import { budgetFrames } from '../../shared/SceneBudget.js';
import { spruceType, needleCutoff, impostorCutoff } from '../WinterStand.js';
import { openThaw } from '../Thaw.js';

// A bare branch still uses the shared tree shader. Inspect the displacement
// coefficients on each draw, including both sides of a fade and distant views.
function checkWind( name, material ) {

	if ( ! name.startsWith( 'Field.' ) ) {

		if ( material.deform !== 'none' ) throw Error( 'Expected a static batch for ' + name );
		return;

	}
	const spruce = spruceType( name.split( '.' )[ 1 ] );
	const moves = material.deform === 'wind' && [ 'windLean', 'windSway', 'windRoll', 'windFlutter' ].some( key => {

		const v = material.uniforms[ key ].value;
		return ( v.isVector4 ? v.toArray() : v ).some( value => value !== 0 );

	} );
	if ( moves !== spruce ) throw Error( 'Only spruce should respond to wind in Thaw, check ' + name );

}

// Rust reports instance counts per indexed draw for each camera. The two
// sides of a fade have their own meshes and must both submit geometry.
function checkDraws( { scene, forest, water, renderer } ) {

	const fields = new Map( [ [ 'grove', forest.group.children ] ] );
	for ( const mesh of scene.children ) {

		const batch = mesh.instanceBatch;
		if ( batch?.mesh === mesh ) fields.set( batch.name, [ mesh, batch.fadeMesh ] );

	}
	const results = new Map();
	const fitted = { main: { trees: 0, shrubs: 0, meshBatch: 0 }, reflection: { trees: 0, shrubs: 0, meshBatch: 0 }, walkFadeFrames: 0, walkFadePeak: 0 };
	for ( const [ name, meshes ] of fields ) {

		for ( const { instanceBatch, material } of meshes ) {

			if ( ! instanceBatch ) continue;
			checkWind( instanceBatch.name, material );
			const [ , type, part ] = instanceBatch.name.split( '.' );
			if ( part === 'impostor' && material.alphaTest !== impostorCutoff( type ) )
				throw Error( 'Incorrect impostor coverage threshold for ' + type );
			if ( ! /\.(leaves|bark)$/.test( instanceBatch.name ) ) continue;
			if ( ! material.lit || ! material.receiveShadows || material.transparent )
				throw Error( 'Expected lit 3D vegetation for ' + instanceBatch.name );

		}
		const result = { main: 0, reflection: 0, fade: 0, reflectedFade: 0 };
		results.set( name, result );
		function inspect( camera, reflected, walking = false ) {

			let trees = 0, shrubs = 0, meshBatch = 0, meshFades = 0, atlasFades = 0;
			for ( const mesh of meshes ) {

				const batch = mesh.instanceBatch;
				if ( ! batch ) continue;
				const fade = mesh === batch.fadeMesh;
				if ( reflected ) {

					const main = batch.viewBuffers( renderer.camera, mesh );
					if ( main && batch.viewBuffers( camera, mesh )?.list === main.list ) throw Error( 'Shared draw list for ' + mesh.name );

				}
				const model = name === 'grove' && /^Field\.winter-(\d+)\./.exec( batch.name );
				const atlas = model && batch.name.endsWith( '.impostor' );
				const key = reflected ? fade ? 'reflectedFade' : 'reflection' : fade ? 'fade' : 'main';
				for ( const count of batch.drawCounts( camera, mesh ) ) {

					if ( ! atlas || ! fade ) result[ key ] = Math.max( result[ key ], count );
					if ( ! model || ! count ) continue;
					const tile = Number( model[ 1 ] );
					if ( fade ) {

						if ( atlas ) atlasFades |= 1 << tile;
						else meshFades |= 1 << tile;

					} else if ( atlas && tile < 12 ) trees += count;
					else if ( atlas && tile < 16 ) shrubs += count;
					else if ( ! atlas ) meshBatch = Math.max( meshBatch, count );

				}

			}
			if ( name !== 'grove' ) return;
			// Count steady draws only. A view change can draw one plant twice.
			const peak = reflected ? fitted.reflection : fitted.main;
			peak.trees = Math.max( peak.trees, trees );
			peak.shrubs = Math.max( peak.shrubs, shrubs );
			peak.meshBatch = Math.max( peak.meshBatch, meshBatch );
			// The native main-view counter distinguishes a mesh handoff from
			// a change of atlas angle. Both channels must draw the same model.
			if ( walking && forest.metrics.impostorFades > 0 && ( meshFades & atlasFades ) ) {

				fitted.walkFadeFrames ++;
				fitted.walkFadePeak = Math.max( fitted.walkFadePeak, forest.metrics.impostorFades );

			}

		}
		result.inspect = inspect;

	}
	return {
		fitted,
		sample( camera, walking ) {

			for ( const row of results.values() ) {

				row.inspect( camera, false, walking );
				row.inspect( water.reflection.camera, true );

			}

		},
		verify() {

			let spruce = false;
			for ( const { instanceBatch, material } of forest.group.children ) {

				if ( ! instanceBatch ) continue;
				const [ , type, part ] = instanceBatch.name.split( '.' );
				if ( ! [ 'leaves', 'leavesDepthPrepass' ].includes( part ) ) continue;
				checkWind( instanceBatch.name, material );
				if ( material.alphaTest !== ( spruceType( type ) ? needleCutoff : 0 ) )
					throw Error( 'Incorrect foliage coverage for ' + instanceBatch.name );
				if ( spruceType( type ) && part === 'leaves' ) spruce = true;

			}
			if ( ! spruce ) throw Error( 'No spruce foliage batch tested' );
			for ( const [ name, row ] of results ) {

				if ( row.reflectedFade ) throw Error( 'Unexpected reflection fade for ' + name );
				if ( row.main < 2 || row.reflection < 2 ) throw Error( 'Missing instanced main or water draws for ' + name );

			}
			// The smaller reflection view can select impostors for every
			// tree at once. The walk itself must still instance live geometry.
			if ( fitted.main.meshBatch < 2 ) throw Error( 'No instanced 3D grove in the main view' );
			const grove = results.get( 'grove' );
			if ( ! grove.fade ) throw Error( 'Missing tree cluster transitions' );

		},
	};

}

// Follow the trail with the same capsule and input as the interactive walk.
// The camera sweep below uses the places the walker actually reached.
function checkHut( { nav, input, update, reset } ) {

	const { player } = nav.walker, p = player.position;
	const stops = [];
	function walkTo( x, z, obstacle ) {

		let distance = Infinity;
		for ( let i = 0; i < 240 && distance > .15; ++ i ) {

			player.yaw = Math.atan2( p.x - x, p.z - z );
			update( 1 / 60 );
			distance = Math.hypot( p.x - x, p.z - z );

		}
		if ( obstacle ) {

			if ( !( distance > .32 && distance < .7 ) ) throw Error( 'Expected to stop against ' + obstacle );

		} else if ( !( distance <= .15 ) ) throw Error( 'Hut path blocked before ' + [ x, z ] );

	}
	function follow( points ) {

		for ( const [ x, z ] of points ) walkTo( x, z );

	}
	const stop = name => stops.push( [ name, p.x, p.y, p.z ] );
	reset();
	input.setVirtualMove( 0, 1 );
	const trail = [ [ 1, 3 ], [ .85, 6 ], [ -.65, 8.5 ], [ -1.9, 10 ], [ -3.63, 11.8 ], [ -5.65, 13.3 ], [ -7.55, 15.9 ] ];
	follow( trail );
	walkTo( -7.81, 17.29 );
	walkTo( -7.65, 17.7, 'door' );
	stop( 'door' );
	follow( [ [ -7.7, 16.3 ], [ -4.7, 15.8 ], [ -3.38, 16.25 ], [ -1.68, 19.96 ] ] );
	walkTo( -3.81, 20.96, 'log pile' );
	stop( 'logs' );
	follow( [ [ -1.68, 19.96 ], [ -1, 23.5 ], [ -2.35, 25.9 ], [ -5.84, 25.6 ] ] );
	walkTo( -5.64, 24.22, 'rear wall' );
	stop( 'rear' );
	follow( [ [ -5.84, 25.6 ], [ -9.6, 26.8 ], [ -11.75, 23 ], [ -11, 20 ] ] );
	stop( 'spruce' );
	follow( [ [ -10.9, 17.7 ], [ -10.4, 16.5 ], [ -8, 16.36 ] ] );
	follow( trail.reverse() );
	walkTo( 2.49, 8.52 );
	walkTo( 2.49, 9.52, 'fence' );
	stop( 'fence' );
	walkTo( 0, 0 );
	input.setVirtualMove( 0, 0 );
	reset();
	return stops;

}

// Inspect the understory and stone sets separately after the route counters are complete.
async function checkWithies( { withies, renderer, guide } ) {

	const pending = new Set( Object.keys( withies ) );
	const water = new Set();
	for ( let i = 0; i < 32; ++ i ) {

		guide( i / 30 );
		const requests = [];
		for ( const [ name, field ] of Object.entries( withies ) ) for ( const view of [ 'main', 'reflection' ] )
			requests.push( [ name, view, renderer.inspectNextFrame( field, { view, pass: 'colour' } ) ] );
		renderer.render( 1 / 30 );
		for ( const [ name, view, work ] of requests ) {

			const { instances, draws, fadingInstances } = await work;
			if ( view === 'reflection' ) {

				if ( fadingInstances ) throw Error( 'Unexpected reflection fade for ' + name );
				if ( instances > draws ) water.add( name );

			} else if ( instances > draws && fadingInstances ) pending.delete( name );

		}

	}
	if ( pending.size || water.size !== Object.keys( withies ).length )
		throw Error( 'Missing transitions or water draws for withies, pending ' + [ ...pending ] + ', reflected ' + [ ...water ] );

}

async function checkStones( { stones, renderer, guide } ) {

	if ( stones.count !== 31299 )
		throw Error( 'Incomplete stone inventory' );
	const pending = new Set( [ 'main', 'reflection' ] );
	for ( let i = 0; i < 32 && pending.size; ++ i ) {

		guide( i / 30 );
		const requests = Array.from( pending, view => [ view, renderer.inspectNextFrame( stones, { view, pass: 'colour' } ) ] );
		renderer.render( 1 / 30 );
		for ( const [ view, work ] of requests ) {

			const { instances, draws, fadingInstances } = await work;
			if ( draws > 5 * 4 ) throw Error( 'Split stone geometry in ' + view );
			if ( view === 'reflection' && fadingInstances ) throw Error( 'Unexpected stone fade in reflection' );
			if ( instances > draws && ( view === 'reflection' || fadingInstances ) ) pending.delete( view );

		}

	}
	if ( pending.size ) throw Error( 'Missing instanced stone selection in ' + Array.from( pending ).join( ', ' ) );

}

export async function measure( container ) {

	const app = await openThaw( container );
	const { renderer, guide, duration, nav, toWorld, height } = app;
	const hut = checkHut( app );
	const poses = [], draws = checkDraws( app );
	// Include all the frames in a 30 fps recording plus the exact end pose.
	for ( let i = 0; i <= duration * 30; ++ i ) poses.push( [ 'walk-' + i, () => guide( i / 30 ) ] );
	const walkFrames = poses.length;
	function turn( label, x, z, count, floor = height( x, z ) ) {

		const y = floor + 1.62;
		for ( let i = 0; i < count; ++ i ) {

			const angle = i * 2 * Math.PI / count;
			const target = [ x + Math.sin( angle ), y - ( i % 3 === 0 ? .73 : .21 ), z - Math.cos( angle ) ];
			poses.push( [ label + '/' + i, () => nav.viewFrom( { position: [ x, y, z ], target } ) ] );

		}

	}
	for ( const d of [ -2.7, .3, 2.1, 4.7, 7.6, 11.4, 15.9 ] ) for ( const s of [ -11.4, -5.7, -2.8, 1, 6.8, 13.2 ] )
		turn( s + '/' + d, ...toWorld( s, d ), 18 );
	for ( const [ label, x, y, z ] of hut ) turn( 'hut/' + label, x, z, 12, y );
	const samples = await budgetFrames( renderer, {
		frames: poses.length,
		draw( dt, index ) {

			poses[ index ][ 1 ]();
			renderer.render( dt );
			draws.sample( renderer.camera, index > 0 && index < walkFrames );

		},
	} );
	draws.verify();
	await checkStones( app );
	await checkWithies( app );
	const rows = samples.map( ( sample, i ) => ( { view: poses[ i ][ 0 ], ...sceneTriangleCounts( sample ) } ) );
	return { rows, fitted: draws.fitted };

}
