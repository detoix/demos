import { BoxGeometry, CylinderGeometry } from 'aezakmi/geometry';
import { Color, mulberry32, Vector3 } from 'aezakmi/math';
import { standard } from 'aezakmi/rendering';
import { Group, Mesh, StaticBatch } from 'aezakmi/scene';

const yaw = 0.619;
export const streetXZ = `vec2f( dot( in.P.xz, vec2f( ${ Math.cos( yaw ) }, -${ Math.sin( yaw ) } ) ), dot( in.P.xz, vec2f( ${ Math.sin( yaw ) }, ${ Math.cos( yaw ) } ) ) )`;
const axis = new Vector3( 0, 1, 0 );
export const streetPoint = ( x, y, z ) => new Vector3( x, y, z ).applyAxisAngle( axis, yaw );

// Perspective through low violet mist. Preserve nearby surface contrast.
export const mist = /* wgsl */`
	let rangeM = distance( frame.cameraPos, in.P );
	let haze = smoothstep( 6.0, 98.0, rangeM ) * 0.9 + 0.055 * smoothstep( 3.0, 20.0, rangeM );
	let dusk = mix( vec3f( 0.037, 0.032, 0.048 ), vec3f( 0.0019, 0.0025, 0.0058 ), smoothstep( 0.0, 13.0, in.P.y ) );
	r.color = vec4f( mix( r.color.rgb, dusk, haze ), r.color.a );
`;

// Rain-stained structural materials use the same packed scan as the asphalt.
// Sample streaks in projected metres so the scale survives batching.
function finish( name, color, roughness, metalness, detail ) {
	return standard( {
		name, color, roughness, metalness, textures: { strain: detail },
		surface: /* wgsl */`
	let side = ${ streetXZ };
	let st = vec2f( side.x + side.y, in.P.y );
	let runoff = textureSample( strain, smpLinearRepeat, st * vec2f( 1.21, 0.038 ) ).a;
	let patina = textureSample( strain, smpLinearRepeat, ( side + vec2f( 0., in.P.y ) ) * 0.19 ).a;
	let grain = textureSample( strain, smpAniso4Repeat, st / 1.65 ).b;
	let stain = smoothstep( 0.485, 0.85, 0.71 * runoff + 0.29 * patina );
	let foot = smoothstep( 0.0, 0.36, abs( in.P.y - 0.12 ) );
	s.albedo *= ( 0.27 + 0.68 * grain + 0.55 * patina ) * ( 1.0 - stain * 0.76 ) * mix( 0.56, 1.0, foot );
	s.albedo = mix( s.albedo, vec3f( 0.115, 0.038, 0.018 ), stain * s.metalness );
	s.roughness = clamp( s.roughness + 0.16 * ( grain - 0.5 ), 0.14, 1.0 );
	s.ao = 0.55 + 0.45 * smoothstep( 0.0, 1.5, in.P.y );
`,
	} );
}

export function viaduct( lights, detail, colliders ) {
	const city = new Group();
	city.rotation.y = yaw;
	const cube = new BoxGeometry(), cylinder = new CylinderGeometry( 1, 1, 1, 16 );
	const paint = finish( 'Oxidised steel', 0x395453, 0.48, 0.51, detail );
	const black = finish( 'Cast iron', 0x33303c, 0.51, 0.32, detail );
	const wall = finish( 'Concrete', 0x72685f, 0.78, 0.02, detail );
	const red = finish( 'Brick', 0x75463b, 0.71, 0, detail );
	const curb = finish( 'Granite', 0x545365, 0.44, 0.05, detail );
	const seam = finish( 'Damp joint', 0x353544, 0.75, 0.02, detail );
	const safety = finish( 'Worn safety yellow', 0xe7a342, 0.51, 0.11, detail );
	const frame = finish( 'Door rails', 0x41404b, 0.68, 0.17, detail );
	const glass = standard( { name: 'Window', color: 0x141522, roughness: 0.17, metalness: 0.5 } );
	const glow = ( name, r, g, b ) => standard( { name, color: 0x171415, emissive: new Color( r, g, b ) } );
	const amber = glow( 'Sodium', 33, 12, 3 ), strip = glow( 'Fluorescent', 4.7, 7.9, 10.1 );
	const pink = glow( 'Rose', 7.9, 0.3, 1.85 ), blue = glow( 'Ice', 0.8, 3.8, 9 );
	const flat = glow( 'Apartment', 0.33, 0.14, 0.06 );
	const random = mulberry32( 431 );
	function box( mat, x, y, z, w, h, d, geo = cube ) {
		const part = new Mesh( geo, mat );
		part.position.set( x, y, z );
		part.scale.set( w, h, d );
		city.add( part );
		return part;
	}
	function bulb( x, y, z, color, intensity, range ) {
		lights.add( { position: streetPoint( x, y, z ), color: new Color( ...color ), intensity, range } );
	}

	// Street geometry and the pedestrian world use the same local coordinates.
	function post( x, z, radius, tag ) {
		const p = streetPoint( x, 0, z );
		colliders.addCylinder( p.x, p.z, radius, 0, 4, { tag } );
	}
	function line( x, z, u, v ) {
		const point = ( a, b ) => {
			const p = streetPoint( a, 0, b );
			return [ p.x, p.z ];
		};
		colliders.addBarrier( point( x, z ), point( u, v ), [ 0, 0 ] );
	}

	// Continuous rails, paired flanges, diaphragms and diagonal cross bracing.
	const mid = 4.65, start = -74, length = 180, centre = start + length / 2;
	box( wall, mid, 6.05, centre, 8.6, 0.36, length );
	for ( let j = -2; j <= 2; j ++ ) {
		const x = mid + j * 1.88;
		box( paint, x, 5.37, centre, 0.13, 1.04, length );
		for ( const y of [ 4.85, 5.84 ] ) box( paint, x, y, centre, 0.38, 0.072, length );
	}
	for ( const side of [ -1, 1 ] ) {
		const x = mid + 4.12 * side;
		box( curb, x, 6.33, centre, 0.23, 0.31, length );
		for ( let j = 0; j < 3; j ++ ) box( black, x, 6.7 + 0.33 * j, centre, 0.07, 0.062, length );
		for ( let z = start; z < start + length; z += 1.65 ) box( black, x, 6.86, z, 0.065, 1.08, 0.065 );
	}
	for ( let z = start; z < start + length; z += 2 ) {
		for ( let j = -2; j <= 2; j ++ ) box( paint, mid + j * 1.88, 5.35, z, 0.32, 0.96, 0.047 );
		box( paint, mid, 5.04, z, 7.57, 0.17, 0.13 );
		for ( let j = -1; j <= 1; j += 2 ) {
			box( paint, mid + j * 1.88, 4.99, z + 1, 4.23, 0.058, 0.08 ).rotation.y = j * 0.49;
		}
	}
	for ( let bay = start; bay < start + length; bay += 12 ) {
		const z = bay === -2 ? -6.5 : bay;
		post( mid, z, 0.854, 'column' );
		post( mid - 0.83, z - 0.686, 0.074, 'pipe' );
		box( wall, mid, 2.04, z, 0.78, 4.08, 0.78, cylinder );
		box( seam, mid, 0.22, z, 0.854, 0.44, 0.854, cylinder );
		for ( const y of [ 1.12, 2.79 ] ) box( seam, mid, y, z, 0.788, 0.018, 0.788, cylinder );
		box( wall, mid, 4.44, z, 8.49, 0.74, 1.25 );
		for ( const side of [ -1, 1 ] ) {
			box( wall, mid + side * 2.04, 3.9, z, 3.42, 0.47, 1.07 ).rotation.z = 0.17 * side;
		}
		box( black, mid - 0.83, 2.2, z - 0.686, 0.056, 4.4, 0.056, cylinder );
		box( black, mid - 2.36, 4.4, z - 0.69, 3.12, 0.096, 0.092 );
		box( black, mid - 3.92, 4.61, z - 0.69, 0.05, 0.5, 0.05, cylinder );
		for ( const y of [ 0.44, 1.6, 3.35 ] ) {
			box( curb, mid - 0.83, y, z - 0.686, 0.074, 0.052, 0.074, cylinder );
			box( black, mid - 0.735, y, z - 0.51, 0.053, 0.038, 0.53 ).rotation.y = 0.56;
		}
		const lx = mid - 1.92;
		box( black, lx, 4.77, bay + 6, 0.58, 0.17, 0.5 );
		box( strip, lx, 4.67, bay + 6, 0.46, 0.065, 0.39 );
		bulb( lx, 4.44, bay + 6, [ 0.51, 0.82, 1 ], 48, 14 );
	}

	// Pavements and a line of amber lamps on the opposite kerb.
	for ( const x of [ 5.82, -6.08 ] ) {
		colliders.addBox( streetPoint( x, 0.065, centre ), new Vector3( 2.26, 0.065, length / 2 ), yaw,
			{ walkable: true, tag: 'pavement' } );
		box( seam, x, 0.046, centre, 4.2, 0.133, length );
		for ( let z = start; z < start + length; z += 1.04 ) {
			box( wall, x - Math.sign( x ) * 2.17, 0.065, z, 0.18, 0.13, 1.025 );
			for ( const shift of [ -1.05, 1.05 ] ) box( curb, x + shift, 0.103, z, 2.09, 0.026, 1.026 );
		}
	}
	for ( let slot = -74; slot < 106; slot += 13 ) {
		const z = slot === 4 ? 6.5 : slot;
		post( -4.43, z, 0.117, 'lamp' );
		box( black, -4.43, 3.1, z, 0.06, 6.2, 0.06, cylinder );
		box( black, -4.43, 0.61, z, 0.117, 1.22, 0.117, cylinder );
		box( black, -3.76, 6.19, z, 1.52, 0.067, 0.07 ).rotation.z = 0.09;
		box( black, -3.04, 6.2, z, 0.68, 0.16, 0.35 );
		box( amber, -3.04, 6.1, z, 0.45, 0.102, 0.255 );
		if ( z < 96 ) bulb( -3.04, 5.97, z, [ 1, 0.44, 0.14 ], 92, 20 );
	}

	// Recessed industrial windows and roller shutters catch the coloured lights.
	for ( const side of [ -1, 1 ] ) {
		const x = side === 1 ? 9.6 : -8.13;
		line( x - side * 0.24, -71, x - side * 0.24, 96 );
		for ( let z = -67; z < 96; z += 9 ) {
			const floors = 1 + Math.floor( random() * 4 );
			const h = floors * 3.1 + 4;
			box( random() > 0.41 ? red : wall, x + 3 * side, h / 2, z, 6, h, 8.98 );
			for ( let j = 0; j <= floors; j ++ ) {
				box( curb, x, 3.96 + j * 3.1, z, 0.4, 0.16, 9 );
				if ( ! j ) continue;
				for ( let k = -1; k <= 1; k ++ ) {
					const y = 2.35 + j * 3.1;
					const at = z + k * 2.8;
					box( black, x, y, at, 0.19, 1.98, 1.39 );
					box( random() > 0.81 ? flat : glass, x - 0.104 * side, y, at, 0.05, 1.76, 1.17 );
					box( black, x - 0.14 * side, y, at, 0.05, 1.76, 0.056 );
					box( black, x - 0.14 * side, y + 0.38, at, 0.05, 0.067, 1.23 );
					box( wall, x - 0.1 * side, y - 1, at, 0.35, 0.1, 1.48 );
				}
			}
			for ( const d of [ -2.04, 2.04 ] ) {
				box( black, x, 1.54, z + d, 0.32, 3.06, 3.65 );
				const shop = Math.abs( z ) < 24 && d < 0;
				if ( shop ) {
					box( glass, x - 0.173 * side, 1.51, z + d, 0.044, 2.7, 3.43 );
					for ( const off of [ -0.8, 0, 0.8 ] ) box( frame, x - 0.204 * side, 1.54, z + d + off, 0.056, 2.86, 0.056 );
					for ( const y of [ 0.32, 2.35, 2.87 ] ) box( frame, x - 0.204 * side, y, z + d, 0.054, 0.054, 3.4 );
					box( wall, x - 0.223 * side, 1.01, z + d - 0.61, 0.047, 0.35, 0.047 );
				} else {
					for ( let i = 0; i < 13; i ++ ) box( frame, x - 0.16 * side, 0.26 + 0.21 * i, z + d, 0.05, 0.19, 3.39 );
					box( black, x - 0.2 * side, 0.239, z + d, 0.084, 0.19, 3.5 );
				}
				if ( Math.abs( z ) < 18 ) {
					const bx = x - side * 0.69, bz = z + d + 1.83;
					post( bx, bz, 0.074, 'bollard' );
					box( black, bx, 0.55, bz, 0.072, 1.10, 0.072, cylinder );
					for ( const y of [ 0.4, 0.68, 0.96 ] ) box( safety, bx, y, bz, 0.074, 0.145, 0.074, cylinder );
				}
			}
			box( black, x - 0.08 * side, 3.42, z, 0.46, 0.53, 8.86 );
			if ( z > 33 || z % 2 === 0 ) continue;
			box( side < 0 ? pink : strip, x - 0.33 * side, 3.49, z, 0.08, 0.079, 7.78 );
			box( side < 0 ? blue : pink, x - 0.33 * side, 3.29, z, 0.08, 0.044, 7.78 );
		}
	}
	for ( const [ x, z, rgb ] of [ [ 8.7, 4, [ 0.16, 0.54, 1 ] ], [ -6.79, 4.5, [ 1, 0.235, 0.42 ] ], [ 8, 13, [ 1, 0.035, 0.15 ] ] ] ) {
		bulb( x, 3.04, z, rgb, 82, 17 );
	}
	line( -10, -67, 11, -67 );
	line( -10, 89.5, 11, 89.5 );
	// Tall buildings close the end of the road behind the last span.
	for ( let i = -4; i <= 4; i ++ ) {
		const x = i * 6.3, h = 8 + random() * 10, z = 92 + random() * 11;
		box( black, x, h / 2, z, 6.32, h, 5 );
		box( curb, x + 1.3, h, z, 1.2, 3, 0.87 );
		box( red, x, h / 2, -69.6, 6.32, h, 5 );
		for ( let y = 2; y < h - 1; y += 3 ) {
			for ( const dx of [ -1.7, 0, 1.7 ] ) if ( random() < 0.3 ) {
				box( flat, x + dx, y, z - 2.52, 0.74, 1.3, 0.1 );
				box( flat, x + dx, y, -67.06, 0.74, 1.3, 0.1 );
			}
		}
	}
	// Double-sided projecting tube sign, built from bent segments in the street plane.
	const hotel = glow( 'Hotel tubes', 15, 1.8, 3.1 );
	const sx = -6.99, sy = 6.08, sz = 43;
	box( black, sx, sy, sz, 1.02, 4.16, 0.25 );
	for ( const s of [ -1, 1 ] ) {
		box( black, -7.86, sy + s * 1.67, sz, 1.18, 0.075, 0.084 );
		box( blue, sx + 0.452 * s, sy, sz - 0.158, 0.026, 4.04, 0.025 );
		box( blue, sx, sy + s * 2.02, sz - 0.158, 0.924, 0.024, 0.025 );
	}
	const letters = [
		[ [ 0, 0, 0, 1 ], [ 1, 0, 1, 1 ], [ 0, 0.5, 1, 0.5 ] ],
		[ [ 0, 0.16, 0.19, 0, 0.81, 0, 1, 0.16, 1, 0.84, 0.81, 1, 0.19, 1, 0, 0.84, 0, 0.16 ] ],
		[ [ 0, 0, 1, 0 ], [ 0.5, 0, 0.5, 1 ] ],
		[ [ 1, 0, 0, 0, 0, 1, 1, 1 ], [ 0, 0.5, 0.8, 0.5 ] ],
		[ [ 0, 0, 0, 1, 1, 1 ] ],
	];
	for ( const [ index, strokes ] of letters.entries() ) for ( const line of strokes ) {
		for ( let i = 2; i < line.length; i += 2 ) {
			const x0 = sx + ( 0.5 - line[ i - 2 ] ) * 0.455, y0 = sy + 1.815 - index * 0.768 - line[ i - 1 ] * 0.565;
			const dx = ( line[ i - 2 ] - line[ i ] ) * 0.455, dy = ( line[ i - 1 ] - line[ i + 1 ] ) * 0.565;
			box( hotel, x0 + dx / 2, y0 + dy / 2, sz - 0.161, Math.hypot( dx, dy ) + 0.045, 0.052, 0.039 ).rotation.z = Math.atan2( dy, dx );
		}
	}
	bulb( sx, sy, sz - 0.5, [ 0.78, 0.084, 0.54 ], 107, 14 );
	bulb( -5.7, 3.05, -4.7, [ 0.57, 0.69, 1 ], 33, 11 );
	bulb( 3.25, 4.0, -0.7, [ 0.66, 0.78, 1 ], 15, 8 );
	// Pale lamps along the far kerb give the asphalt a second colour at distance.
	for ( const z of [ -46, -23, -10, 16, 35, 44, 59, 70, 87 ] ) {
		box( blue, 8.82, 2.89, z, 0.11, 0.11, 3 );
		bulb( 7.8, 2.84, z, [ 0.26, 0.48, 1 ], 46, 11 );
	}
	const batch = new StaticBatch( { name: 'Railway', cellSize: 64, originX: -26, originZ: -25 } ).add( city ).compile();
	batch.traverse( mesh => { if ( mesh.isMesh ) mesh.material.output = mist; } );
	cube.dispose();
	cylinder.dispose();
	return batch;
}
