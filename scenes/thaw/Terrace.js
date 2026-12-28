import { decodeVisibilityPage, installCompiledGeometryPack, loadCompiledGeometryPack } from 'aezakmi/geometry';
import { RIVER_ASSET, gravelSize } from './River.js';
import { bankMesh } from './Bank.js';
import { floorGrid } from './GroundLayout.js';
import { generateMipmaps, Texture } from 'aezakmi/webgpu';
import { proceduralSurfaceModule, standard } from 'aezakmi/rendering';
import { groundDetailTexture, loadGardenTurf } from '@aezakmi/library/runtime';
import { readSurvey, readPack } from './Survey.js';

export async function makeTerrace( renderer, signal ) {

	const { gpu, scene } = renderer;
	const [ pack, riverPack, turf ] = await Promise.all( [
		loadCompiledGeometryPack( './terrace.aezp', { signal } ),
		loadCompiledGeometryPack( './' + RIVER_ASSET, { signal } ),
		loadGardenTurf( gpu, { signal } ),
	] );
	// Water expects only its two grids and their spatial indices.
	const currentMap = riverPack.get( 'current' ), gravelMap = riverPack.get( 'gravel' );
	riverPack.delete( 'current' );
	riverPack.delete( 'gravel' );
	const survey = readPack( pack );
	const { stand, brush } = survey;
	const groundMeshes = [];
	const size = 2048, mask = new Uint8Array( size * size ).fill( 255 );
	function stamp( x, z, rx, rz, strength ) {

		const u = ( x + 24 ) * 32, v = ( z + 44 ) * 32;
		const a = rx * 64, b = rz * 64;
		for ( let j = Math.max( 0, Math.floor( v - b ) ); j < Math.min( size, v + b ); ++ j ) {

			const dy = ( j + .5 - v ) / b;
			for ( let i = Math.max( 0, Math.floor( u - a ) ); i < Math.min( size, u + a ); ++ i ) {

				const dx = ( i + .5 - u ) / a, f = Math.max( 0, 1 - dx * dx - dy * dy );
				const p = j * size + i;
				mask[ p ] = Math.min( mask[ p ], 255 * ( 1 - strength * f * f ) );

			}

		}

	}

	function build() {

		// Adjacent bytes store ground visibility and snow loss at the same point.
		const { width, height, data } = decodeVisibilityPage( pack.get( 'contacts' ) );
		if ( width !== 2 * floorGrid.res || height !== floorGrid.res ) throw Error( 'Expected paired contact and snow loss channels' );
		const shelter = new Texture( {
			gpu, label: 'Ground visibility and snow loss', width: width / 2, height, format: 'rg8unorm', data, mips: true,
		} );
		generateMipmaps( shelter );
		const shade = new Texture( { gpu, label: 'Pebble occlusion', width: size, height: size, format: 'r8unorm', data: mask, mips: true } );
		generateMipmaps( shade );
		const gravel = new Texture( {
			gpu, label: 'Białka · gravel', width: gravelSize, height: gravelSize,
			format: 'rgba8unorm-srgb', data: gravelMap, mips: true,
		} );
		generateMipmaps( gravel );
		const material = standard( {
			gpu, name: 'Silt and granular snow', side: 'double', shadowFilter: 'pcf', modules: [ proceduralSurfaceModule ],
			textures: { ...turf, shelter, shade, gravel, grit: groundDetailTexture( gpu ) }, surface: ground,
		} );
		material.addEventListener( 'dispose', () => {

			for ( const texture of Object.values( turf ) ) texture.dispose();
			shelter.dispose();
			gravel.dispose();
			shade.dispose();

		} );
		groundMeshes.push( bankMesh( survey, material ) );
		installCompiledGeometryPack( groundMeshes, pack );
		for ( const mesh of groundMeshes ) scene.add( mesh );

	}
	return { ...readSurvey( survey ), stand, brush, renderer, scene, gpu, pack, riverPack, currentMap, stamp, build, groundMeshes, signal };

}

const ground = /* wgsl */`
	let p = in.P.xz;
	let sd = vec2f( dot( p, vec2f( .8499, .5269 ) ), in.uv.y );
	let cut = smoothstep( 20., 21.6, sd.y ) * (1.-smoothstep(24.,26.,sd.y));
	let uv = sd + vec2f( 0., in.P.y * cut );
	let gritA = textureSample( grit, smpLinearRepeat, uv * .72 ).rgb;
	let gritB = textureSample( grit, smpLinearRepeat, rotate2( uv, 1.13 ) * .33 ).rgb;
	let contact = textureSample( shade, smpLinearClamp, ( p + vec2f(24.,44.) ) / 64. ).r;
	let local = ( p - vec2f( ${ floorGrid.origin }, ${ floorGrid.originZ } ) ) / ${ ( floorGrid.texel * floorGrid.res ).toFixed( 6 ) };
	let edge = max( abs( local.x - .5 ), abs( local.y - .5 ) );
	let mask = mix( vec2f( 1., 0. ), textureSample( shelter, smpLinearClamp, local ).rg, 1. - smoothstep( .47, .5, edge ) );
	let clod = .5 + .72 * ( rsNoise2( uv * vec2f( 2.8, 4.5 ) ) - .5 );
	let fine = rsNoise2( uv * 47.0 );
	let gritC = mix( gritA.z, gritA.x, smoothstep( .42, .69, clod ) );
	let fragment = ( gritC - .5 ) * .56 + (gritB.y-.5) * .32 + .26 * (fine-.5);
	// Snow breaks up first over litter, along the sill and in boot prints.
	let melt = mask.g * ( 1. + .57 * ( gritB.r - .5 ) + .82 * ( clod - .5 ) );
	let depth = in.uv.x - .78 * melt;
	let packed = depth + fragment + .41 * (clod - .5) - .09 * (fine-.5);
	let snowLine = smoothstep( .02, .13, in.P.y ) * ( 1. - cut * ( 1. - smoothstep(.5,.91,in.N.y) ) );
	let feather = .075 + min( .1, .32 * fwidth( packed ) );
	let powder = snowLine * smoothstep( .505 - feather, .505 + feather, packed + .035*smoothstep(5.,9.,sd.y) );
	let rime = vec3f( .688, .791, .918 ) * ( .9 + .112 * clod + .04 * fine + .06 * fragment );
	let cobbles = smoothstep( 5., 12., sd.y ) * (1.-smoothstep(17.,22.,sd.y));
	let brown = mix( vec3f(.057,.041,.031), vec3f(.163,.133,.107), gritB.r );
	let pit = 1.0 - .41 * (1.0-smoothstep(0.,2.,abs(sd.y-4.1)));
	let till = mix( brown * pit, vec3f(.175,.149,.106), cobbles );
	let scale = 1.12 + 2.25 * fragment + (clod-.5)*.8;
	let slope = clamp( .46 + .52 * in.N.y + .08 * in.N.x, .2, 1. );
	let wick = .12 + .105 * ( clod - .5 ) - .07 * ( gritA.b - .5 );
	let damp = 1. - smoothstep( .01, wick + .066, in.P.y );
	// Drift the deposit with the same low-frequency variation as the dirt.
	let upperBank = cut * smoothstep( .08, .68, in.P.y );
	let distort = vec2f( gritA.x - .5, clod - .5 ) * .04;
	let pebble = textureSample( gravel, smpAniso4Repeat, ( uv + distort ) / 1.76 );
	let deposit = smoothstep( .26, .83, clod + .42 * (gritB.r - .5) );
	let submerged = 1. - smoothstep( .01, .19, in.P.y );
	// Fine till between gravel seams, a dark organic cap, and loose
	// stones where the face has slumped to a shallower angle.
	let bed = in.P.y - .012 * sd.x + .21 * ( gritB.r - .5 ) + .14 * ( clod - .5 );
	let seam = 1. - smoothstep( .04, .18, min( abs( bed - .49 ), abs( bed - 1.12 ) ) );
	let cap = smoothstep( 1.21, 1.69, bed );
	let debris = clamp( .14 + .26 * deposit + .36 * seam + .46 * smoothstep( .58, .92, in.N.y ), 0., .9 );
	let stone = mix( till, brown * ( .86 + .47 * seam - .37 * cap ), upperBank );
	let coarse = mix( mix( .59 + .26 * deposit, debris, upperBank ), .98, submerged );
	let mixRock = mix( stone, pebble.rgb * ( mix( .64, .88, submerged ) + .14 * seam * upperBank ), coarse );
	let grain = mix( max( .18, scale ), 1., max( submerged, .54 * upperBank ) );
	let soil = mixRock * ( .65 + .35 * slope ) * grain * ( 1. - .47 * damp ) * ( 1. - .27 * cap * upperBank );
	// Thin, wet crust rims the exposed tracks and melt holes.
	let slush = 1. - smoothstep( .42, .82, mix( depth, packed, .62 ) );
	let snow = rime * ( .89 + .11*slope ) * mix( vec3f(1.), vec3f(.57,.64,.71), slush );
	let leaf = mix( vec3f(.047,.031,.019), vec3f(.19,.109,.043), smoothstep(.34,.75,gritA.r) );
	let duff = smoothstep( .04, .69, melt ) * ( 1. - damp );
	s.albedo = mix( mix( soil, leaf, duff ), snow, powder ) * contact;
	s.ao = .15 + .85 * mask.r * mask.r;
	s.specularIntensity = mix( .115 + .43*damp, .18 + .19*slush, powder );
	s.roughness = mix( mix( .87 + .14*(gritB.b-.5), .44, damp ), .84 + .12*clod - .26*slush, powder );

	// Millimetres of snow crust and gravel relief. Suppress subpixel bumps
	// at grazing angles, particularly where the bank meets the water.
	let footprint = max( length( dpdx( p ) ), length( dpdy( p ) ) );
	let near = 1. - smoothstep( .016, .13, footprint );
	// Alpha stores linear relief over 8 cm. Scale by exposed gravel
	// and soften the gradients where neighbouring pebbles overlap.
	let loose = .0026*fragment + .006*(clod-.5) + (.08 * .38) * coarse * pebble.a;
	let crust = .00086*fragment + .003*(clod-.5);
	let height = near * ( mix( loose, crust, powder ) + .009 * snowLine * smoothstep( .23, .79, packed ) );
	s.normal = rsBump( in.P, s.normal, height );

	// Retain the scan's blades, cavities and gloss in the tawny winter
	// meadow. Skip these three reads entirely on snow, stone and shingle.
	let turfUV = p * .5;
	let dx = dpdx( turfUV ); let dy = dpdy( turfUV );
	let meadow = ( 1. - smoothstep( .5, 6., sd.y ) ) * ( 1. - powder ) * ( 1. - duff ) * near;
	if ( meadow > .01 ) {
		let blade = luminance( textureSampleGrad( turfAlbedo, smpLinearRepeat, turfUV, dx, dy ).rgb );
		let n = textureSampleGrad( turfNormal, smpLinearRepeat, turfUV, dx, dy ).rg * 2. - 1.;
		let arm = textureSampleGrad( turfARM, smpLinearRepeat, turfUV, dx, dy ).rg;
		let straw = vec3f( 1.67, 1.25, .68 ) * blade * ( .67 + .57 * arm.r );
		s.albedo = mix( s.albedo, straw * contact, .63 * meadow );
		s.normal = normalize( s.normal + vec3f( n.x, 0., n.y ) * ( .38 * meadow ) );
		s.roughness = mix( s.roughness, arm.g, meadow );
		s.ao *= mix( 1., arm.r, .58 * meadow );
	}`;
