export const brushForms = { willow: 5, leader: 3, root: 3, rush: 3, weed: 3 };
export const brushTypes = {
	treeTypes: Object.entries( brushForms ).flatMap( ( [ form, length ] ) =>
		Array.from( { length }, ( _, i ) => form + i ) ),
	plantKinds: [],
};

// A clump of grass already fits in a single spatial leaf. Divide woody
// plants along their branches and retain the same transform for each cut.
export const shootFields = [
	{ name: 'grass', parts: 1, forms: [ 'rush', 'weed' ] },
	{ name: 'brush', parts: 3, forms: [ 'willow', 'leader', 'root' ] },
];
// The pose already scales each source by the shoot height.
export const shootLevels = [ 0, 1 / 173, 1 / 68 ];
export const shootKey = ( type, part, level ) => 'shoot/' + type + '/' + part + '/' + level;

export function shootGroups( brush ) {

	return shootFields.map( ( { name, parts, forms } ) => {

		const models = brushTypes.treeTypes.filter( type => forms.includes( type.slice( 0, -1 ) ) );
		return { name, parts, models, plants: brush.filter( plant => models.includes( plant.type ) ) };

	} );

}
