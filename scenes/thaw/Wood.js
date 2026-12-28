import { readCompiledBatches } from 'aezakmi/geometry';
import { Mesh } from 'aezakmi/scene';
import { standard } from 'aezakmi/rendering';
import { disposeTextureSet, uploadDecodedImageTexture } from 'aezakmi/webgpu';
import { CAPTURE } from 'aezakmi/captures';
import { groundDetailTexture, loadTextureSet, scannedSurface } from '@aezakmi/library/runtime';

export const WOOD_SCANS = [ 'wood_floor_deck', 'concrete_tiles' ];

function finishes( gpu, visibility, boards, rock ) {

	const aoMap = uploadDecodedImageTexture( { image: visibility, gpu, channel: 1, mips: false, lazy: true, format: 'r8unorm', label: 'Thaw · timber contacts' } );
	const base = { gpu, vertexColors: true, shadowFilter: 'pcf', aoMap, aoMapIntensity: .91 };
	// Preserve the linear colour of each plank, stone and splinter from Blender.
	// The neutral scan supplies small-scale reflectance and relief.
	function scan( name, { a, n, r }, options ) {

		const surface = scannedSurface( { ...base, name, map: a, normalMap: n, armMap: r, detail: 0, ...options } );
		surface.surface += /* wgsl */`
	s.albedo *= in.color.rgb;`;
		return surface;

	}
	const timber = scan( 'Weathered pine', boards, {
		texMean: .073, contrast: .74, roughMin: .69, roughBias: .16, normalScale: .59, color: 0xe7c5aa,
	} );
	timber.surface += 's.specularIntensity = .37;';
	const driftwood = scan( 'Water-worn alder', boards, {
		texMean: .078, contrast: .61, roughMin: .64, roughBias: .16, normalScale: .55, color: 0xf1dfc7,
	} );
	driftwood.surface += /* wgsl */`
	let splash = 1.0 - smoothstep( .025, .24, in.P.y - frame.seaLevel );
	s.albedo *= 1.0 - .29 * splash;
	s.roughness -= .28 * splash;
	s.specularIntensity = .39 + .55 * splash;`;
	const stone = scan( 'Stone sill', rock, {
		tile: 3.9, texMean: .12, contrast: .85, roughMin: .68, normalScale: .8,
	} );
	const snow = standard( {
		...base, name: 'Wind-packed snow', roughness: .82, textures: { snowDetail: groundDetailTexture( gpu ) },
		surface: /* wgsl */`
	let crust = textureSample( snowDetail, smpAniso4Repeat, in.P.xz * 1.73 ).rgb - .5;
	s.normal = normalize( s.normal + vec3f( crust.x, 0., crust.y ) * .18 );
	s.albedo *= 1.0 + .18 * crust.z;
	s.roughness += .19 * crust.z;
	s.specularIntensity = .39;`,
	} );
	const iron = standard( { ...base, name: 'Forged iron', roughness: .53, metalness: .74 } );
	const glass = standard( { ...base, name: 'Dark window', roughness: .17 } );
	return { materials: { timber, driftwood, stone, snow, iron, glass }, aoMap };

}

export async function addWood( ctx ) {

	const { pack, gpu, scene, signal } = ctx;
	const { boxes, meshes, visibility } = readCompiledBatches( pack, 'wood' );
	ctx.timberBoxes = boxes;
	if ( ! visibility || meshes.some( m => ! m.visibility ) ) throw Error( 'Missing timber contact bake' );
	const scans = [], objects = [];
	let surfaces;
	function dispose() {

		for ( const mesh of objects ) mesh.removeFromParent();
		for ( const { geometry } of meshes ) geometry.dispose();
		if ( surfaces ) {

			for ( const material of Object.values( surfaces.materials ) ) material.dispose();
			surfaces.aoMap.dispose();

		}
		for ( const set of scans ) disposeTextureSet( set );

	}
	try {

		for ( const name of WOOD_SCANS ) {

			scans.push( await loadTextureSet( name, { signal } ) );
			signal.throwIfAborted();

		}
		surfaces = finishes( gpu, visibility, ...scans );
		for ( const { id, geometry, material } of meshes ) {

			if ( ! Object.hasOwn( surfaces.materials, material ) ) throw Error( 'Unknown pasture material ' + material );
			const mesh = new Mesh( geometry, surfaces.materials[ material ] );
			mesh.name = id;
			mesh.staticVelocity = true;
			mesh.castShadow = true;
			mesh.captureExclude |= CAPTURE.REFRACTION;
			scene.add( mesh );
			objects.push( mesh );

		}
		signal.addEventListener( 'abort', dispose, { once: true } );

	} catch ( error ) {

		dispose();
		throw error;

	}

}
