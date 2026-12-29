import { loadCompiledGeometryPack } from 'aezakmi/geometry';
import { openAssetCatalog } from 'aezakmi/loaders/gltf';
import { files } from './files.js';

const embedded = import.meta.env.NEON_CITY_ASSETS;
export const assets = embedded ?? files;

export async function roadsterBytes( signal ) {

	if ( embedded ) {

		const pack = await loadCompiledGeometryPack( assets.model, { signal } );
		return pack.get( 'data' );

	}
	const catalog = await openAssetCatalog( assets.model, { signal } );
	try { return ( await catalog.load( 'mx5', { signal } ) ).bytes; }
	finally { catalog.dispose(); }

}
