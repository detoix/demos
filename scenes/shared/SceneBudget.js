// The offline browser runs at device scale 1. Check committed attachments
// after every draw, including the first frame after a cut or a scale change.
export async function budgetFrames( renderer, { frames, dt = 1 / 30, draw = step => renderer.render( step ) } ) {

	if ( ! Number.isSafeInteger( frames ) || frames < 1 ) throw Error( 'Expected a positive frame count' );
	const { innerWidth: width, innerHeight: height } = renderer.domElement.ownerDocument.defaultView;
	let drawn = 0;
	const { samples } = await renderer.benchmark( {
		frames, dt, warmup: 0, detailed: true,
		draw( step, index ) {

			draw( step, index );
			const r = renderer.post.resolution;
			if ( renderer.width !== width || renderer.height !== height || r.scale !== 1 ||
				r.outputWidth !== width || r.outputHeight !== height || r.internalWidth !== width || r.internalHeight !== height )
				throw Error( 'Expected a full-size ' + width + '×' + height + ' render on frame ' + index );
			drawn ++;

		},
	} );
	if ( drawn !== frames || samples.length !== frames ) throw Error( 'Missing measured frames' );
	return samples;

}

export function checkStressViews( rows, minimum ) {

	const views = new Set();
	for ( const { view, main } of rows ) {

		if ( ! view || views.has( view ) ) throw Error( 'Missing or duplicate stress view ' + view );
		if ( ! Number.isSafeInteger( main ) || main <= 0 ) throw Error( 'Invalid main triangle count in ' + view );
		views.add( view );

	}
	if ( views.size < minimum ) throw Error( 'Expected at least ' + minimum + ' stress views, received ' + views.size );

}
