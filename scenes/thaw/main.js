import { sceneTriangleCounts } from 'aezakmi/app';
import { RenderQuality } from 'aezakmi/policy';
import { openThaw } from './Thaw.js';

openThaw( document.querySelector( 'main' ) ).then( app => {

	if ( import.meta.env.DEV && location.search === '?capture' ) {

		// Recordings and benchmarks set their own frame clock and resolution.
		window.thaw = { ...app, counts: sceneTriangleCounts };

	} else {

		const quality = new RenderQuality( {
			post: app.renderer.post, targetFps: 30,
			onProfile: profile => app.water.setQuality( profile ),
		} );
		quality.apply();
		app.renderer.start( dt => {

			if ( ! document.hidden ) quality.updateFrame();
			app.update( dt );
			app.renderer.render( dt );

		} );

	}
	document.querySelector( 'output' ).remove();

} ).catch( error => {

	document.querySelector( 'output' ).textContent = error.message;
	console.error( error );

} );
