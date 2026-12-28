export const files = {
	model: 'MX5-Roadster.glb',
	albedo: 'asphalt_a.webp',
	normals: 'asphalt_n.webp',
};

export function sceneAssets() {

	return { files: [ ...Object.values( files ), 'texture-license.txt' ] };

}
