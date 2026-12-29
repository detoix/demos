import { gardenFiles, GROUND_DETAIL, textureSetFiles, TURF } from '@aezakmi/library/authoring';
import { treeAsset, winterMaps, winterSpecies } from '../WinterStand.js';
import { RIVER_ASSET } from '../River.js';
import { WOOD_SCANS } from '../Wood.js';

export function sceneAssets() {

	// These models refer to local winter maps. Scans are shared across sites.
	const maps = new Set( winterSpecies.flatMap( species => Object.values( winterMaps( species ) ) ) );
	const scans = [ ...gardenFiles( TURF ), ...WOOD_SCANS.flatMap( textureSetFiles ) ];
	return {
		files: [ 'terrace.aezp', 'stones.aezp', RIVER_ASSET, treeAsset, ...maps, 'ridges.png',
			'gi/manifest.json', 'gi/thaw-base.bin', 'gi/thaw-bar.bin', 'gi/thaw-hut.bin' ],
		shared: [ GROUND_DETAIL, ...scans.map( file => 'textures/' + file ) ],
	};

}
