import { CAPTURE } from 'aezakmi/captures';
import { createForestField, gardenTreeCellHierarchies, installCanopyOcclusion } from '@aezakmi/library/runtime';
import { detailLimits } from './Cells.js';
import { standCellSize, treeAsset, spruceType } from './WinterStand.js';

export async function addForest( ctx ) {

	const { gpu, scene, stand, pack, signal, renderer } = ctx;
	const field = await createForestField( {
		gpu, kernel: renderer.kernel, frameBlock: renderer.frameBlock, signal,
		placements: stand, bakedCellHierarchies: gardenTreeCellHierarchies( pack ),
		packURL: './' + treeAsset, assetRoot: './', cellSize: standCellSize, invisibleBudget: 1, shadowRange: 78,
	} );
	const canopy = installCanopyOcclusion( {
		trees: field.instances.filter( plant => spruceType( plant.type ) ), lighting: renderer.lighting,
		floor: .55, bake: { cell: .75, crownBase: .16, crownDepth: 2.45, nearRadius: 1.6, wideRadius: 5.5 },
	} );
	function aboveWater( mesh ) {

		if ( ! mesh.isMesh ) return;
		mesh.captureExclude |= CAPTURE.REFRACTION;
		mesh.material.underwaterLighting = 'none';

	}
	field.group.traverse( aboveWater );
	field.setDetailPolicy( detailLimits );
	scene.add( field.group );
	signal.addEventListener( 'abort', () => {

		canopy.dispose();
		field.dispose();

	}, { once: true } );
	ctx.forest = field;

}
