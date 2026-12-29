import { gardenFiles, GROUND_DETAIL, textureSetFiles, TURF, webPTextureMaps } from '@aezakmi/library/authoring';
import { treeAsset, winterMaps, winterSpecies } from '../WinterStand.js';
import { RIVER_ASSET } from '../River.js';
import { WOOD_SCANS } from '../Wood.js';

// The winter prototype catalog and needle baker retain the PNG sources.
export function winterTextures() {

	const maps = winterSpecies.flatMap( species => Object.values( webPTextureMaps( winterMaps( species ) ) ) );
	return [ ...new Set( maps ), 'ridges.webp' ];

}

export function sceneAssets() {

	// These models refer to local winter maps. Scans are shared across sites.
	const scans = [ ...gardenFiles( TURF ), ...WOOD_SCANS.flatMap( textureSetFiles ) ];
	return {
		files: [ 'terrace.aezp', 'stones.aezp', RIVER_ASSET, treeAsset, ...winterTextures(),
			'gi/manifest.json', 'gi/thaw-base.bin', 'gi/thaw-bar.bin', 'gi/thaw-hut.bin' ],
		shared: [ GROUND_DETAIL, ...scans.map( file => 'textures/' + file ) ],
	};

}
