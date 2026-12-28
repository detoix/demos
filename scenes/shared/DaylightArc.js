import { sunDirectionFromAngles } from 'aezakmi/runtime';

export const dawn = 360;
export const dusk = 1080;
const span = 240;

// Synthetic daylight through an authored elevation and azimuth in degrees.
// Azimuth increases steadily so a manual slider can recover solar time.
export function createDaylightArc( elevation, azimuth, start = 60 ) {

	const u = ( azimuth - start ) / span;
	const peak = ( elevation + 2 ) / Math.sin( Math.PI * u );
	const time = dawn + ( dusk - dawn ) * u;
	// Anchor one baked lighting sample exactly at the opening sun.
	const times = Array.from( { length: 12 }, ( _, i ) => dawn + ( dusk - dawn ) * i / 11 );
	times[ Math.round( 11 * u ) ] = time;
	const arc = {
		time, times,
		daylightTimes: () => times.slice(),
		minutes( angle ) {

			const t = ( angle - start ) / span;
			return dawn + ( dusk - dawn ) * Math.max( 0, Math.min( 1, t ) );

		},
		angles( minutes ) {

			const t = Math.max( 0, Math.min( 1, ( minutes - dawn ) / ( dusk - dawn ) ) );
			return [ -2 + peak * Math.sin( Math.PI * t ), start + span * t ];

		},
		daylight( minutes, out, trajectory = arc ) {

			const [ elevation, azimuth ] = trajectory.angles( minutes );
			return sunDirectionFromAngles( elevation, azimuth, out );

		},
	};
	return arc;

}
