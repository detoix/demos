import { chromium } from 'playwright-core';
const browser = await chromium.launch( {
	executablePath: '/usr/bin/chromium',
	args: [ '--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=gl', '--use-vulkan=native' ],
} );
try {
	const page = await browser.newPage( { viewport: { width: 820, height: 820 } } );
	const errors = [];
	page.on( 'response', r => { if ( r.status() >= 400 ) errors.push( [ r.status(), r.url() ] ); } );
	page.on( 'pageerror', e => errors.push( e.message ) );
	page.on( 'console', msg => { if ( msg.type() === 'error' ) errors.push( msg.text().slice( 0, 250 ) ); } );
	await page.goto( 'http://127.0.0.1:5176/#inspect' );
	try {
		await page.waitForFunction( () => document.querySelector( '#status' )?.hidden, undefined, { timeout: 9000 } );
		console.log( 'Loaded', await page.title() );
		await page.evaluate( () => window.study.renderer.start( window.study.draw ) );
		await page.evaluate( () => window.study.car.toggle( 'Open.L' ) );
		await page.waitForTimeout( 1200 );
		console.log( await page.evaluate( () => { const { renderer } = window.study; const door = renderer.scene.getObjectByName( 'Door.L' ); return [ renderer.gpu.frame, door.quaternion.y, renderer.info.render.triangles ]; } ) );
		await page.screenshot( { path: 'checks/driver-door.png' } );
	} finally { console.log( errors.slice( 0, 10 ) ); }
} finally { await browser.close(); }
