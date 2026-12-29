const isTouch = event => event.pointerType === 'touch' || event.pointerType === 'pen';

export function attachWalkControls( nav, canvas ) {

	const { input, walker } = nav, { signal } = input.abort;
	walker.player.runByDefault = false;
	canvas.tabIndex = -1;
	walker.attach( canvas );

	const media = window.matchMedia( '(pointer: coarse) and (hover: none)' );
	const oldTouchAction = canvas.style.touchAction;
	const root = document.createElement( 'div' );
	root.className = 'mobile-controls';
	root.setAttribute( 'role', 'group' );
	root.setAttribute( 'aria-label', 'Touch controls' );
	root.innerHTML = '<div class="mobile-stick" role="group" aria-label="Drag to move"><span class="mobile-stick-ring" aria-hidden="true"></span><span class="mobile-stick-knob" aria-hidden="true"></span></div>';
	const joystick = root.firstElementChild, stick = joystick.lastElementChild;
	document.body.append( root );

	// Capture one finger per surface so walking and looking work together.
	const pointers = new Map();
	let lastTouch = -Infinity;
	function consume( event ) {

		if ( event.cancelable ) event.preventDefault();
		event.stopImmediatePropagation();
		if ( isTouch( event ) ) {

			lastTouch = performance.now();
			input.touchActive = true;

		}

	}
	function moveStick( point, event ) {

		const dx = event.clientX - point.centerX, dy = event.clientY - point.centerY;
		const { x, y } = input.dragStick( dx, dy, point.radius, .12 );
		stick.style.setProperty( '--stick-x', x + 'px' );
		stick.style.setProperty( '--stick-y', y + 'px' );

	}
	function start( event ) {

		const target = event.currentTarget;
		if ( target === canvas && ! isTouch( event ) ) { input.touchActive = false; return; }
		if ( ! media.matches || ! input.enabled || event.button !== 0 ) return;
		consume( event );
		if ( pointers.has( target ) ) return;
		const point = { id: event.pointerId, x: event.clientX, y: event.clientY };
		try { target.setPointerCapture( point.id ); } catch { return; }
		pointers.set( target, point );
		if ( target === joystick ) {

			const rect = joystick.getBoundingClientRect();
			point.centerX = rect.left + rect.width / 2;
			point.centerY = rect.top + rect.height / 2;
			point.radius = Math.max( 1, Math.min( rect.width, rect.height ) * .36 );
			moveStick( point, event );

		}

	}
	function move( event ) {

		const point = pointers.get( event.currentTarget );
		if ( point?.id !== event.pointerId || ! input.enabled ) return;
		consume( event );
		if ( event.currentTarget === joystick ) return moveStick( point, event );
		input.addLook( event.clientX - point.x, event.clientY - point.y );
		point.x = event.clientX;
		point.y = event.clientY;

	}
	function release( target, id ) {

		pointers.delete( target );
		if ( target.hasPointerCapture( id ) ) target.releasePointerCapture( id );
		if ( target === joystick ) {

			input.setVirtualMove( 0, 0 );
			stick.style.removeProperty( '--stick-x' );
			stick.style.removeProperty( '--stick-y' );

		}

	}
	function end( event ) {

		if ( pointers.get( event.currentTarget )?.id !== event.pointerId ) return;
		consume( event );
		release( event.currentTarget, event.pointerId );

	}
	function reset() {

		for ( const [ target, point ] of pointers ) release( target, point.id );
		input.releaseVirtual();
		input.consumeLook();

	}
	function sync() {

		reset();
		input.touchActive = media.matches;
		document.body.classList.toggle( 'touch-controls', media.matches );
		canvas.style.touchAction = media.matches ? 'none' : oldTouchAction;

	}
	const options = { signal, capture: true, passive: false };
	for ( const target of [ joystick, canvas ] ) {

		target.addEventListener( 'pointerdown', start, options );
		target.addEventListener( 'pointermove', move, options );
		for ( const type of [ 'pointerup', 'pointercancel', 'lostpointercapture' ] ) target.addEventListener( type, end, options );

	}
	// A tap on the view must not trigger the walker's mouse lock.
	document.addEventListener( 'click', event => {

		if ( event.target === canvas && media.matches && ( isTouch( event ) || event.sourceCapabilities?.firesTouchEvents || performance.now() - lastTouch < 800 ) ) {

			event.preventDefault();
			event.stopImmediatePropagation();

		}

	}, { signal, capture: true } );
	for ( const type of [ 'blur', 'pagehide', 'resize', 'orientationchange' ] ) window.addEventListener( type, reset, { signal } );
	document.addEventListener( 'visibilitychange', () => { if ( document.hidden ) reset(); }, { signal } );
	media.addEventListener( 'change', sync, { signal } );
	signal.addEventListener( 'abort', () => {

		reset();
		root.remove();
		canvas.style.touchAction = oldTouchAction;
		input.touchActive = false;
		document.body.classList.remove( 'touch-controls' );

	}, { once: true } );
	sync();

}
