export const treeAsset = 'trees.aezp';
export const standCellSize = 16;
export const standTypes = {
	treeTypes: Array.from( { length: 16 }, ( _, i ) => 'winter-' + i ),
	plantKinds: [],
};

// Bare shoots use their own species' bark, including in the relit views.
export function winterMaps( species ) {

	const bark = species + '-bark', tips = species === 'spruce' ? species : bark;
	return {
		barkAlbedo: bark + '.png', barkNormal: bark + '-nr.png', barkMaterial: bark + '-nr.png',
		leavesAlbedo: tips + '.png', leavesNormal: tips + '-nr.png', leavesMaterial: tips + '-nr.png',
	};

}

export const winterSpecies = [
	...Array( 4 ).fill( 'alder' ), ...Array( 4 ).fill( 'birch' ), ...Array( 4 ).fill( 'spruce' ),
	'dogwood', 'dogwood', 'purple-willow', 'hazel',
];
export const needleCutoff = .18;
export const needleAO = .84;
export const spruceType = name => /^winter-(8|9|10|11)$/.test( name );
export const impostorCutoff = name => spruceType( name ) ? .105 : .11;
