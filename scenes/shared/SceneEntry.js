import './entry.css';
import './mobile.css';

const expand = 'M3 9V3h6 M15 3h6v6 M21 15v6h-6 M9 21H3v-6';
const collapse = 'M9 3v6H3 M21 9h-6V3 M15 21v-6h6 M3 15h6v6';

export function sceneEntry( nav, start ) {
	const card = document.querySelector( '.postcard' );
	const { input } = nav;
	const { signal } = input.abort;
	const canvas = input.dom;
	const viewport = document.documentElement;
	const enter = card.querySelector( '.enter' );
	const expandButton = card.querySelector( '.expand' );
	const toggle = document.querySelector( '.scene-fullscreen' );
	const available = document.fullscreenEnabled && viewport.requestFullscreen && document.exitFullscreen;
	function sync() {
		const full = document.fullscreenElement === viewport;
		toggle.title = full ? 'Exit fullscreen' : 'Fullscreen';
		toggle.setAttribute( 'aria-label', toggle.title );
		toggle.querySelector( 'path' ).setAttribute( 'd', full ? collapse : expand );
	}
	async function fullscreen() {
		try {
			if ( document.fullscreenElement === viewport ) await document.exitFullscreen();
			else await viewport.requestFullscreen( { navigationUI: 'hide' } );
		} catch {
			// A refused fullscreen request still leaves the walk available.
		}
		sync();
	}
	function begin( event ) {
		if ( card.inert ) return;
		card.inert = true;
		input.release();
		input.setEnabled( true );
		card.classList.add( 'leaving' );
		document.body.classList.remove( 'loading' );
		toggle.hidden = ! available;
		canvas.focus( { preventScroll: true } );
		if ( event.currentTarget === expandButton ) fullscreen();
		else if ( event.pointerType === 'mouse' ) input.requestLock( { trackEntryLook: true } );
		start();
		card.addEventListener( 'animationend', () => card.remove(), { once: true } );
	}

	input.setEnabled( false );
	if ( available ) {
		expandButton.hidden = false;
		expandButton.querySelector( 'path' ).setAttribute( 'd', expand );
		expandButton.addEventListener( 'click', begin, { signal } );
		toggle.addEventListener( 'click', fullscreen, { signal } );
		document.addEventListener( 'fullscreenchange', sync, { signal } );
		sync();
	}
	enter.addEventListener( 'click', begin, { signal } );
	card.querySelector( '[role=status]' ).hidden = true;
	card.querySelector( '.scene-entry' ).hidden = false;
	card.setAttribute( 'aria-busy', 'false' );
	if ( ! matchMedia( '(pointer: coarse)' ).matches ) enter.focus( { preventScroll: true } );
}

export function skipEntry() {
	document.querySelector( '[role=status]' ).hidden = true;
	document.querySelector( '.postcard' ).hidden = true;
	document.body.classList.remove( 'loading' );
}
