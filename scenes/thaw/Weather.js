import { SphereGeometry } from 'aezakmi/geometry';
import { DataUtils } from 'aezakmi/math';
import { Mesh } from 'aezakmi/scene';
import { LAYERS, proceduralSurfaceModule, standard } from 'aezakmi/rendering';
import { ShaderModule, Texture, uploadDecodedImageTexture } from 'aezakmi/webgpu';
import { Water } from 'aezakmi/water';
import { horizon } from './Horizon.js';
import { channel, river } from './River.js';

// The terrace survey is nonuniform. Sample a narrow strip in channel coordinates
// so the FFT displacement, optical path and walker all follow the same bed.
function riverBed( { gpu, height, toWorld } ) {

	const width = 2048, rows = 160;
	const data = new Uint16Array( width * rows );
	for ( let j = 0; j < rows; ++ j ) for ( let i = 0; i < width; ++ i ) {

		const [ x, z ] = toWorld( ( ( i + .5 ) / width - .5 ) * 384, 12 + ( j + .5 ) * 16 / rows );
		data[ j * width + i ] = DataUtils.toHalfFloat( height( x, z ) );

	}
	const bed = new Texture( { gpu, label: 'Thaw · river bed', format: 'r16float', width, height: rows, data } );
	const [ ux, uz ] = toWorld( 1, 0 );
	const module = new ShaderModule( {
		name: 'thaw-bed', bindings: { riverFloor: { texture: bed } },
		code: /* wgsl */`
fn terrainHeightAt( xz: vec2f ) -> f32 {
	let along = vec2f( ${ ux }, ${ uz } );
	let s = dot( xz, along );
	let d = dot( xz, vec2f( along.y, -along.x ) );
	let uv = vec2f( .5 + s / 384., ( d - 12. ) / 16. );
	return textureSampleLevel( riverFloor, smpLinearClamp, uv, 0. ).x;
}
fn terrainNormalRock( xz: vec2f ) -> vec4f {
	let dx = vec2f( .1, 0. );
	let dz = vec2f( 0., .1 );
	let nx = terrainHeightAt( xz - dx ) - terrainHeightAt( xz + dx );
	let nz = terrainHeightAt( xz - dz ) - terrainHeightAt( xz + dz );
	return vec4f( normalize( vec3f( nx, nz, .2 ) ).xy, 0., 0. );
}
fn terrainSunShadowAt( P: vec3f ) -> f32 { return 1.; }`,
	} );
	return { gpu, terrain: { heightAt: height }, module, bed };

}

function current( { gpu, toWorld, currentMap } ) {

	const { width, height, start, near, density } = channel;
	const texture = uploadDecodedImageTexture( {
		gpu, label: 'Białka · streamlines and riffles', format: 'rg8unorm', mips: false, lazy: true,
		image: { width, height, data: currentMap },
	} );
	const [ ux, uz ] = toWorld( 1, 0 );
	const module = new ShaderModule( {
		name: 'surfaceDisturbance', bindings: { riverCurrent: { texture } },
		code: /* wgsl */`
fn surfaceDisturbance( xz: vec2f, distanceToSurface: f32 ) -> vec2f {
	let axis = vec2f( ${ ux }, ${ uz } );
	let sd = vec2f( dot( xz, axis ), dot( xz, vec2f( axis.y, -axis.x ) ) );
	let uv = ( sd - vec2f( ${ start }., ${ near }. ) ) * vec2f( ${ density / width }, ${ density / height } );
	let flow = textureSampleLevel( riverCurrent, smpLinearClamp, uv, 0. ).rg;
	let strength = flow.g * ( 1. - smoothstep( 32., 48., distanceToSurface ) );
	// Follow the bent channel. Fragments of foam outrun the larger rafts.
	let across = 1.53 * flow.r + .38 * sd.y;
	let drift = -sd.x - frame.time * .96;
	let a = textureSample( waterFoamTex, smpLinearRepeat, vec2f( drift*.36, across*.64 ) );
	let b = textureSample( waterFoamTex, smpLinearRepeat,
		vec2f( (drift-.16*frame.time)*.82, across*.91 + .45*a.a ) );
	let crest = smoothstep( .72, .94, .35*a.r + .34*b.r + .37*a.a + .23*strength );
	let foam = crest * crest * strength * ( .16 + .87*b.a + .69*b.g );
	return vec2f( foam, .54 * ( 1. - strength ) * a.b );
}`,
	} );
	return { module, dispose: () => texture.dispose() };

}

export async function addWeather( ctx ) {

	const { scene, gpu, renderer, groundMeshes, riverPack } = ctx;
	// Reflect the same cloud deck at low frequency, without resampling the cloud noise.
	const skyLight = new ShaderModule( {
		name: 'thaw-stratus',
		code: /* wgsl */`
fn stratusColour( ray: vec3f ) -> vec3f {
	return mix( vec3f(.416,.58,.80), vec3f(.237,.382,.619), smoothstep( -.05,.52,ray.y ) ) + .09 * ray.x;
}
fn skyReflectionRadiance( ray: vec3f ) -> vec3f {
	return stratusColour( ray ) * frame.skyIrradiance / vec3f(.85,.92,1.04);
}
fn skyRadianceWithClouds( ray: vec3f, includeSun: bool ) -> vec3f {
	return skyReflectionRadiance( ray );
}`,
	} );
	const relief = await horizon( gpu, ctx.signal );
	const overcast = standard( {
		textures: { ridges: relief.texture },
		gpu, name: 'Stratus', side: 'back', lit: false, modules: [ proceduralSurfaceModule, skyLight ],
		surface: /* wgsl */`
	let ray = -in.V;
	let cloud = ray.xz / ( .16 + max( ray.y, 0. ) ) + .0013 * frame.time;
	let stratus = rsFbm2( cloud * vec2f( 1.65, 3.3 ) );
	let fine = rsFbm2( cloud * 8. ) - .5;
	let storm = .237 * (stratus-.5) + .069 * fine;
	let hill = .02 + .045 * (rsFbm2( ray.xz * 6. ) - .5) + .007 * rsNoise2( ray.xz * 64. );
	let haze = smoothstep( hill-.001,hill+.002,ray.y );
	s.albedo = mix( vec3f(.28,.36,.46) + .24*ray.y + .023*fine, stratusColour( ray ) + storm, haze ) * frame.skyIrradiance / vec3f(.85,.92,1.04);
	${ relief.shader }`,
	} );
	overcast.addEventListener( 'dispose', () => relief.texture.dispose() );
	const sky = new Mesh( new SphereGeometry( 350, 48, 24 ), overcast );
	sky.castShadow = sky.receiveShadow = false;
	sky.renderOrder = 20;
	scene.add( sky );

	const field = riverBed( ctx );
	const disturbance = current( ctx );
	const water = new Water( {
		renderer, sky: { module: skyLight }, basin: { ...river, field, disturbance },
		compiledPack: riverPack, surfaceDetail: false,
		reflection: { scale: .42, layerMask: 1 << LAYERS.OPAQUE },
		refraction: { candidates: groundMeshes, layerMask: 1 << LAYERS.OPAQUE },
		optics: {
			absorption: [ 1.53, .42, .47 ], scattering: [ .056, .20, .158 ],
			reflectionSoftening: 3.2, reflectionStrength: .86, capillaryStrength: 3.58, roughness: .06,
			ssr: 0, foamCoverage: .015, foamIntensity: 1.22,
		},
	} );
	water.material.addEventListener( 'dispose', () => {

		field.bed.dispose();
		disturbance.dispose();

	} );
	return water;

}
