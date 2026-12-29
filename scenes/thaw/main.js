import { sceneTriangleCounts } from 'aezakmi/app';
import { RenderQuality } from 'aezakmi/policy';
import { sceneEntry, skipEntry } from '../shared/SceneEntry.js';
import { openThaw } from './Thaw.js';

openThaw( document.querySelector( 'main' ) ).then( app => {

	if ( import.meta.env.DEV && location.search === '?capture' ) {

		// Recordings and benchmarks set their own frame clock and resolution.
		skipEntry();
		window.thaw = { ...app, counts: sceneTriangleCounts };

	} else {

		const quality = new RenderQuality( {
			post: app.renderer.post, targetFps: 30,
			onProfile: profile => app.water.setQuality( profile ),
		} );
		quality.apply();
		// Match the water and post-processing targets to the active resolution.
		// Adaptive quality still chooses the scale on each frame.
		app.renderer.post.setAttachmentScales( null );
		sceneEntry( app.nav, () => app.renderer.start( dt => {

			if ( ! document.hidden ) quality.updateFrame();
			app.update( dt );
			app.renderer.render( dt );

		} ) );

	}

} ).catch( error => {

	document.querySelector( 'output' ).textContent = error.message;
	console.error( error );

} );
