import { loadImageTexture } from 'aezakmi/webgpu';

// Cylindrical relief at optical infinity, looking down the valley towards
// the Tatras. Sampling by view ray keeps this layer fixed during the walk.
export async function horizon( gpu, signal ) {

	const texture = await loadImageTexture( {
		gpu, signal, url: './ridges.webp', label: 'Thaw · distant relief',
		mimeType: 'image/webp', srgb: true, mips: false,
	} );
	const shader = /* wgsl */`
	if ( ray.y < .32 && ray.z > -.77 ) {
		let azimuth = atan2( -ray.x, ray.z );
		// 280° centred on south, with the horizon at row 263 of 288.
		let uv = vec2f( .5 + azimuth * .20462778, .9131944 - 2.91026 * ray.y );
		let relief = textureSampleLevel( ridges, smpLinearClamp, uv, 0. );
		s.albedo = mix( s.albedo, ( relief.r * vec3f(.92,1.,1.) + vec3f(0.,.02,.06) ) * frame.skyIrradiance, relief.a );
	}`;
	return { texture, shader };

}
