import { chromium } from 'playwright-core';
import { mkdir, writeFile, mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const scout = process.argv.includes( '--angles' );
const size = 1080;
const frames = scout ? 16 : 540;
const fps = 30;
const folder = scout ? 'checks' : await mkdtemp( join( tmpdir(), 'roadster-orbit-' ) );
await mkdir( folder, { recursive: true } );
console.log( folder );
const browser = await chromium.launch( {
	executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
	args: [ '--enable-unsafe-webgpu', '--enable-features=Vulkan', '--disable-vulkan-surface', '--use-angle=vulkan', '--use-vulkan=native', '--disable-software-rasterizer' ],
	ignoreDefaultArgs: [ '--enable-unsafe-swiftshader' ],
} );

async function setup( { size, fps, frames, scout } ) {
	const { renderer, mirror, car, draw } = window.study;
	renderer.setRenderScale( 1 );
	mirror.scale = 1;
	renderer.post.params.grain.value = 0;
	renderer.post.params.sharpen.value = 0.21;
	const target = renderer.createCapture( { width: size, height: size } );
	const canvas = document.createElement( 'canvas' );
	canvas.width = size;
	canvas.height = size;
	const ctx = canvas.getContext( '2d', { alpha: false } );
	const frame = ctx.createImageData( size, size );
	const radius = 6.72, eyeHeight = 1.63;
	const { camera, scene } = renderer;
	const doors = [ scene.getObjectByName( 'Door.L' ), scene.getObjectByName( 'Door.R' ) ];
	let open = false;
	camera.fov = 43;
	camera.updateProjectionMatrix();
	// Override the interactive framing only for this offline take.
	renderer.hooks.update = dt => { if ( car.update( dt ) ) mirror.dirty = true; };
	function setOrbit( index ) {
		const phase = index / frames;
		const a = 0.808 + phase * 2 * Math.PI;
		camera.position.set( -radius * Math.sin( a ), eyeHeight, -radius * Math.cos( a ) );
		camera.lookAt( 0, 0.888, 0 );
		const seconds = phase * 18;
		const opening = seconds >= 0.6 && seconds < 16.4;
		if ( opening !== open ) {
			car.toggle( 'Open.L' ); car.toggle( 'Open.R' );
			if ( scout ) car.update( 1.05 );
			open = opening;
		}
	}
	renderer.resetHistory();
	for ( let i = -22; i < 0; i ++ ) {
		setOrbit( scout ? 0 : i );
		target.render( 1 / fps, draw );
		if ( i % 3 === 0 ) await renderer.gpu.queue.onSubmittedWorkDone();
	}
	window.orbitFrame = async index => {
		setOrbit( index );
		if ( scout ) {
			renderer.resetHistory();
			for ( let i = 0; i < 6; ++ i ) target.render( 1 / fps, draw );
		}
		const { data } = await target.read( 1 / fps, draw );
		if ( !scout ) {
			const radiusNow = Math.hypot( camera.position.x, camera.position.z );
			if ( Math.abs( radiusNow - radius ) > 1e-6 || camera.fov !== 43 || camera.position.y !== eyeHeight ) throw Error( 'Camera drift' );
			const degrees = doors.map( d => 360 / Math.PI * Math.asin( d.quaternion.y ) );
			if ( index === 0 || index === frames - 1 || index % 90 === 0 ) {
				console.log( 'Hinges', index, ...degrees );
				const angle = index === 0 || index === frames - 1 ? 0 : 58;
				if ( Math.abs( degrees[ 0 ] + angle ) > 0.01 || Math.abs( degrees[ 1 ] - angle ) > 0.01 ) throw Error( 'Unexpected hinge angle' );
			}
		}
		if ( renderer.sceneRenderer.width !== size || renderer.sceneRenderer.height !== size ||
			mirror.width !== size || mirror.height !== size || renderer.post.scale !== 1 ) throw Error( 'Unexpected capture scale.' );
		frame.data.set( data );
		for ( let i = 3; i < data.length; i += 4 ) frame.data[ i ] = 255;
		ctx.putImageData( frame, 0, 0 );
		return canvas.toDataURL( 'image/png' ).split( ',' )[ 1 ];
	};
	window.closeOrbit = () => { target.dispose(); window.study.dispose(); };
	return { frame: [ renderer.sceneRenderer.width, renderer.sceneRenderer.height ], mirror: [ mirror.width, mirror.height ], scale: renderer.post.scale, car: window.study.car.stats };
}

try {
	const page = await browser.newPage( { viewport: { width: size, height: size }, offline: true, serviceWorkers: 'block' } );
	const failure = Promise.withResolvers();
	page.on( 'pageerror', failure.reject );
	page.on( 'console', msg => {
		if ( msg.type() === 'error' ) failure.reject( Error( msg.text() ) );
		if ( msg.text().startsWith( 'Hinges' ) ) console.log( msg.text() );
	} );
	await Promise.race( [ failure.promise, ( async () => {
		await page.goto( new URL( './dist/index.html#inspect', import.meta.url ).href );
		await page.waitForFunction( () => !!window.study, undefined, { timeout: 50000 } );
		console.log( await page.evaluate( setup, { size, fps, frames, scout } ) );
		for ( let i = 0; i < frames; ++ i ) {
			const png = await page.evaluate( index => window.orbitFrame( index ), i );
			await writeFile( join( folder, ( scout ? 'angle-' : '' ) + i + '.png' ), Buffer.from( png, 'base64' ) );
			if ( i % 60 === 0 ) console.log( 'Captured', i + 1, 'of', frames );
		}
		await page.evaluate( () => window.closeOrbit() );
	} )() ] );
} finally { await browser.close(); }
