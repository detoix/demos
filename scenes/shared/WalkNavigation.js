import { Euler, Vector3 } from 'aezakmi/math';
import { WalkingController } from '@aezakmi/library/runtime';

const clamp = ( v, a, b ) => Math.max( a, Math.min( b, v ) );

// Keep the pedestrian's capsule and view completely still during a flight.
export class WalkNavigation {

	constructor( camera, world, input, refresh, { Walker = WalkingController, bounds, ceiling, waterLevel = 0, flightField } ) {

		this.camera = camera;
		this.terrain = world.terrain;
		this.input = input;
		this.bounds = bounds;
		this.flightField = flightField;
		this.ceiling = ceiling;
		this.waterLevel = waterLevel;
		this.refresh = refresh;
		this.walker = new Walker( camera, world, input );
		this.walker.bounds = bounds;
		this.walker.player.runByDefault = true;
		this.rotation = new Euler( 0, 0, 0, 'YXZ' );
		this.velocity = new Vector3();
		this.flying = false;
		this.paused = false;

	}

	setPaused( paused ) {

		this.paused = paused;
		if ( ! paused ) return;
		this.velocity.set( 0, 0, 0 );
		const { velocity } = this.walker.player;
		velocity.x = velocity.z = 0;

	}

	visit( { position: [ x, z ], target } ) {

		this.endTour?.();
		this.flying = false;
		this.walker.setView( { position: [ x, this.terrain.heightAt( x, z ), z ], target } );
		this.refresh();

	}

	viewFrom( { position, target } ) {

		this.flying = true;
		this.velocity.set( 0, 0, 0 );
		this.camera.position.fromArray( position );
		const front = new Vector3().fromArray( target ).sub( this.camera.position ).normalize();
		this.yaw = Math.atan2( -front.x, -front.z );
		this.pitch = Math.asin( front.y );
		if ( this.flightField ) this.clampFlight();
		this.orient();

	}

	toggleFlight() {

		this.endTour?.();
		this.flying = ! this.flying;
		this.velocity.set( 0, 0, 0 );
		if ( this.flying ) {

			this.yaw = this.walker.player.yaw;
			this.pitch = this.walker.player.pitch;

		} else {

			// A zero-time walker update still applies look and jump presses.
			// Finish the flight input first, leaving held movement keys intact.
			this.input.consumeLook();
			this.input.endFrame();
			this.walker.update( 0 );

		}
		this.refresh();

	}

	orient() {

		this.camera.quaternion.setFromEuler( this.rotation.set( this.pitch, this.yaw, 0 ) );

	}

	update( dt ) {

		if ( this.paused ) return;
		const { input, camera, velocity, walker } = this;
		if ( ! this.flying ) return walker.update( dt );

		const look = input.consumeLook(), move = input.movement();
		const climb = Number( input.down( 'KeyE' ) || input.down( 'Space' ) ) - Number( input.down( 'KeyQ' ) );
		if ( this.guideFlight?.( dt, look.x || look.y || move.x || move.y || climb ) ) {

			input.endFrame();
			return;

		}
		this.yaw -= look.x * 0.0022;
		this.pitch = clamp( this.pitch - look.y * 0.0022, -Math.PI / 2, Math.PI / 2 );
		const p = camera.position, boosted = input.down( 'ShiftLeft' ) || input.down( 'ShiftRight' );
		const speed = ( boosted ? 4 : 1 ) * clamp( 10 + p.y * 0.29, 10, 78 );
		const t = clamp( dt, 0, 0.1 ), k = 1 - Math.exp( -10 * t );
		// In overhead mode WASD pans the map. Only the vertical controls
		// change altitude, so moving forward never dives into the terrain.
		const direction = this.flightField ? 0 : this.pitch;
		const fx = Math.sin( this.yaw ), fz = Math.cos( this.yaw ), forward = Math.cos( direction ) * move.y;
		velocity.x += ( ( move.x * fz - forward * fx ) * speed - velocity.x ) * k;
		velocity.z += ( ( -move.x * fx - forward * fz ) * speed - velocity.z ) * k;
		velocity.y += ( ( climb + move.y * Math.sin( direction ) ) * speed - velocity.y ) * k;
		p.addScaledVector( velocity, t );
		this.clampFlight();
		this.orient();
		input.endFrame();

	}

	clampFlight() {

		const p = this.camera.position;
		const { west, east, north, south } = this.bounds;
		p.x = clamp( p.x, west, east );
		p.z = clamp( p.z, north, south );
		const floor = Math.max( this.waterLevel, this.terrain.heightAt( p.x, p.z ) );
		p.y = clamp( p.y, floor + 0.75, this.ceiling );
		if ( ! this.flightField ) return;

		// Fit every corner inside the surveyed square, even while rotating.
		// The farthest ray runs through an upper corner of the viewport.
		const { origin, size } = this.flightField;
		const radius = Math.min( p.x - origin, p.z - origin, origin + size - p.x, origin + size - p.z ) - 4;
		const half = this.camera.fov * Math.PI / 360;
		const diagonal = Math.tan( half ) * Math.hypot( 1, this.camera.aspect );
		const base = this.waterLevel - 3, limit = base + radius / diagonal;
		p.y = Math.max( floor + 0.75, Math.min( p.y, limit ) );
		// Keep free look near the ground. At a wide viewport's edge the
		// flight ceiling can arrive before the usual ten-metre transition.
		const free = this.waterLevel + 3;
		if ( p.y <= free ) return;
		const height = p.y - base;
		const sine = height / Math.hypot( radius, height ) * Math.hypot( 1, diagonal ) * Math.cos( half );
		const angle = half + Math.asin( Math.min( 1, sine ) );
		const t = p.y >= limit ? 1 : Math.min( 1, ( p.y - free ) / Math.min( 7, limit - free ) );
		this.pitch = Math.min( this.pitch, Math.PI / 2 - ( Math.PI / 2 + angle ) * t * t * ( 3 - 2 * t ) );

	}

}
