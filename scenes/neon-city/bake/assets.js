import { readFileSync } from 'node:fs';
import { assetCompilerId, resolveAsset, sha256Hex } from '@aezakmi/baker';
import { files } from '../src/files.js';

export const root = new URL( '../public/', import.meta.url );
export const source = 'MX5-Roadster.glb';
export const settings = { positionError: 0.0005, maxNormalDegrees: 15, maxAreaChange: 0.5 };

export function recipe( manifest, page ) {

	return sha256Hex( JSON.stringify( [
		assetCompilerId(), settings, sha256Hex( readFileSync( new URL( './index.js', import.meta.url ) ) ),
		manifest, sha256Hex( page ),
	] ) );

}

// The HTML export embeds the same independently decodable page as the web build.
export function roadsterPage() {

	const { recipe: stamp, ...manifest } = JSON.parse( readFileSync( new URL( files.model, root ) ) );
	const asset = manifest.assets.mx5;
	const name = 'delivery/' + asset.page;
	if ( asset.shared.length || Object.keys( manifest.pages ).length !== 1 ||
		asset.sourceSha256 !== sha256Hex( readFileSync( new URL( source, root ) ) ) ||
		stamp !== recipe( manifest, readFileSync( resolveAsset( root, name ) ) ) )
		throw Error( 'Rebake the roadster with node scenes/neon-city/bake/index.js' );
	return name;

}

export function sceneAssets() {

	return { files: [ ...Object.values( files ), roadsterPage(), 'texture-license.txt' ] };

}
