import { Vector3 } from 'aezakmi/math';
import { keyBindings } from 'aezakmi/runtime';
import { Input } from '@aezakmi/library/runtime';
import { attachWalkControls } from '../../shared/WalkControls.js';
import { WalkNavigation } from '../../shared/WalkNavigation.js';
import { streetPoint } from './viaduct.js';

// The parked body is fixed in world coordinates. Each door swings on its
// actual animated hinge, so reversing a clip also reverses its collision box.
function roadsterShapes( scene, colliders ) {
	colliders.addPrism( [
		[ -0.65, -2.02 ], [ 0.65, -2.02 ], [ 0.86, -1.53 ], [ 0.86, 1.53 ],
		[ 0.69, 1.98 ], [ -0.69, 1.98 ], [ -0.86, 1.53 ], [ -0.86, -1.53 ],
	], 0, 1.23, { tag: 'roadster' } );
	const doors = [ 'Door.L', 'Door.R' ].map( name => {
		const hinge = scene.getObjectByName( name );
		const center = hinge.position.clone().add( new Vector3( 0, 0, 0.57 ) );
		const shape = colliders.addBox( center, new Vector3( 0.105, 0.43, 0.58 ), 0, { tag: name } );
		return { hinge, center, shape };
	} );
	return () => {
		for ( const { hinge, center, shape } of doors ) {
			const q = hinge.quaternion;
			const angle = 2 * Math.atan2( q.y, q.w );
			if ( angle === shape.rotY ) continue;
			center.set( 0, 0, 0.57 ).applyQuaternion( q ).add( hinge.position );
			shape.place( center, angle );
		}
	};
}

export function walk( renderer, car, mirror, colliders ) {
	const { camera, domElement: canvas, scene } = renderer;
	const input = new Input( canvas );
	const nav = new WalkNavigation( camera, { terrain: { heightAt: () => 0 }, colliders }, input, () => {
		mirror.dirty = true;
		renderer.resetHistory();
	}, { bounds: { west: -65, east: 65, north: -65, south: 85 } } );
	const syncDoors = roadsterShapes( scene, colliders );
	attachWalkControls( nav, canvas );
	const action = keyBindings( { 'Open.L': 'KeyJ', 'Open.R': 'KeyL', 'Fold.Windstopper': 'KeyK', reset: 'Home' } );
	window.addEventListener( 'keydown', e => {
		if ( ! input.enabled ) return;
		const key = action( e );
		if ( key === 'reset' ) reset();
		else if ( key ) car.toggle( key );
	}, { signal: input.abort.signal } );

	const lane = -2.58;
	let guided = false, elapsed = 0, start;
	function reset() {
		guided = false;
		elapsed = 0;
		start = -Math.min( 11.25, Math.max( 3.45, 4.75 / camera.aspect ) );
		const p = streetPoint( lane, 0, start );
		nav.visit( { position: [ p.x, p.z ], target: [ 0, 0.81, -0.07 ] } );
	}
	function resume() {
		const p = camera.position, dir = camera.getWorldDirection( new Vector3() );
		nav.visit( { position: [ p.x, p.z ], target: p.clone().addScaledVector( dir, 10 ).toArray() } );
		guided = false;
	}
	function guide( dt ) {
		const t = Math.min( 1, ( elapsed += dt ) / 12 );
		const z = start + 17 * t * t * ( 3 - 2 * t );
		const turn = Math.min( 1, Math.max( 0, ( z + 2.8 ) / 5.2 ) );
		const p = streetPoint( lane, 1.62 + 0.015 * Math.sin( ( z - start ) * 2.4 ), z );
		const target = new Vector3( 0, 0.81, -0.07 ).lerp( streetPoint( -1, 1.82, z + 7 ), turn * turn * ( 3 - 2 * turn ) );
		nav.viewFrom( { position: p.toArray(), target: target.toArray() } );
		input.endFrame();
		if ( t === 1 ) resume();
	}
	function update( dt ) {
		syncDoors();
		const { reset: restart, play, manual } = input.guide();
		if ( restart ) return reset();
		if ( guided && ( manual || play ) ) resume();
		else if ( play ) {
			reset();
			guided = true;
		}
		if ( guided ) guide( dt );
		else {
			// A mouse jump can put the old sky and the viaduct on opposite sides of the frame.
			const { yaw, pitch } = nav.walker.player;
			nav.update( dt );
			if ( Math.hypot( nav.walker.player.yaw - yaw, nav.walker.player.pitch - pitch ) > 0.9 ) renderer.resetHistory();
		}
	}
	reset();
	return { nav, reset, update, dispose: () => nav.walker.dispose() };
}
