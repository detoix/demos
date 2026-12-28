import { loadPackedGIScene } from 'aezakmi/rendering';

// Walks can open with ambient light alone. Benchmarks require every baked
// block before the first frame, including any normally deferred world states.
export async function loadBakedGI( renderer, bakedGI, { signal, initialTime, initialSunDir, deferWorldStates = false } ) {

	if ( ! bakedGI?.manifestUrl ) return null;
	try {

		return await loadPackedGIScene( bakedGI.manifestUrl, {
			lighting: renderer.lighting, gpu: renderer.gpu, signal,
			expectedInputId: bakedGI.expectedInputId ?? null,
			initialTime, initialSunDir, initialWorldState: 0,
			eagerDetails: !! ( bakedGI.required || bakedGI.eagerDetails ),
			deferWorldStates,
		} );

	} catch ( error ) {

		if ( signal?.aborted || error?.name === 'AbortError' || bakedGI.required ) throw error;
		console.warn( 'BakedGI disabled:', error );
		return null;

	}

}
