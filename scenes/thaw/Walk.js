import { Input } from '@aezakmi/library/runtime';
import { Vector3 } from 'aezakmi/math';
import { Colliders } from 'aezakmi/physics';
import { attachWalkControls } from '../shared/WalkControls.js';
import { WalkNavigation } from '../shared/WalkNavigation.js';
import { defaultTime } from './Daylight.js';

const start = { position: [ 0, 0 ], target: [ 0, 2.38 - 20 * Math.tan( 4.7 * Math.PI / 180 ), -20 ] };

export function walk( { renderer, height, toWorld, water, setTime, forest, timberBoxes } ) {

	const input = new Input( renderer.domElement ), colliders = new Colliders( renderer.kernel );
	const world = { terrain: { heightAt: height }, colliders };
	// Keep the riverbank barrier along the channel.
	colliders.addBarrier( toWorld( -36, 16.4 ), toWorld( 26, 16.4 ), start.position );
	for ( const { center, half, yaw, tag } of timberBoxes ) {

		colliders.addBox( new Vector3( ...center ), new Vector3( ...half ), yaw, { tag, walkable: tag === 'step' } );

	}
	for ( const { type, position: [ x, y, z ], height, trunkRadius } of forest.instances ) {

		if ( /^winter-1[2-5]$/.test( type ) ) continue;
		colliders.addCylinder( x, z, trunkRadius + .05, y - .5, y + height, { tag: 'trunk' } );

	}
	const nav = new WalkNavigation( renderer.camera, world, input, () => {

		water.requestRefresh();
		renderer.resetHistory();

	}, { waterLevel: 0 } );
	attachWalkControls( nav, renderer.domElement );
	const duration = 13;
	let guided = false, elapsed = 0, minutes = defaultTime;
	function reset() {

		guided = false;
		elapsed = 0;
		setTime( minutes = defaultTime );
		nav.visit( start );

	}
	function guide( seconds ) {

		const t = Math.min( 1, Math.max( 0, ( seconds - .55 ) / ( duration - 1.2 ) ) );
		const u = t * t * ( 3 - 2 * t );
		const x = 1.65 * u ** 2 + .12 * Math.sin( u * 7 ), z = -15.75 * u;
		const stride = Math.sin( Math.PI * u ) * .014 * Math.sin( 47 * u );
		let floor = 0;
		for ( let i = -9; i <= 9; ++ i ) floor += height( x, z + i * .086 ) * ( 10 - Math.abs( i ) ) / 100;
		floor += ( height( 0, 0 ) - floor ) * Math.max( 0, 1 - u * 18 );
		const y = floor + 1.62 + stride;
		const heading = .19 * u + .20 * Math.sin( u * 3.2 ) - .66 * u ** 4;
		const drop = .08203 + .055 * u + .126 * Math.sin( u * Math.PI * .96 );
		nav.viewFrom( { position: [ x, y, z ], target: [ x + Math.sin( heading ), y - Math.tan( drop ), z - Math.cos( heading ) ] } );

	}
	function resume() {

		const p = renderer.camera.position, dir = renderer.camera.getWorldDirection( new Vector3() );
		nav.visit( { position: [ p.x, p.z ], target: p.clone().addScaledVector( dir, 10 ).toArray() } );
		guided = false;

	}
	function update( dt ) {

		const { reset: restart, play, step, manual } = input.guide();
		if ( restart ) return reset();
		if ( play ) {

			if ( guided ) resume();
			else {

				reset();
				guided = true;

			}

		}
		if ( step ) setTime( minutes = Math.min( 1030, Math.max( 410, minutes + step * dt * 48 ) ) );
		if ( guided ) {

			if ( manual ) resume();
			else {

				guide( elapsed += dt );
				input.endFrame();
				if ( elapsed >= duration ) resume();
				return;

			}

		}
		nav.update( dt );

	}
	reset();
	return { input, nav, guide, update, reset, duration };

}
