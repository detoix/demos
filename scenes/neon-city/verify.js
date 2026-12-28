import { playback } from './checks.js';
import { chromium } from 'playwright-core';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const browser = await chromium.launch( {
	executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
	args: [ '--enable-unsafe-webgpu', '--enable-features=Vulkan', '--disable-vulkan-surface', '--use-angle=vulkan', '--use-vulkan=native', '--disable-software-rasterizer' ],
	ignoreDefaultArgs: [ '--enable-unsafe-swiftshader' ],
} );
const width = Number( process.argv[ 2 ] || 1040 ), height = Number( process.argv[ 3 ] || width );
try {
	await mkdir( 'checks', { recursive: true } );
	const page = await browser.newPage( { viewport: { width, height }, offline: true, serviceWorkers: 'block' } );
	const failure = Promise.withResolvers();
	page.on( 'console', msg => {
		if ( msg.type() === 'error' ) failure.reject( Error( msg.text().slice( 0, 1700 ) ) );
		else if ( msg.type() === 'warning' ) console.warn( msg.text().slice( 0, 250 ) );
	} );
	page.on( 'pageerror', failure.reject );
	await Promise.race( [ failure.promise, ( async () => {
		await page.goto( new URL( './dist/index.html#inspect', import.meta.url ).href );
		await page.waitForFunction( () => !!window.study, undefined, { timeout: 50000 } );
		const report = await page.evaluate( () => {
			const { renderer, car, mirror, draw } = window.study;
			mirror.dirty = true;
			draw( 1 / 30 );
			const { vendor, architecture, description, isFallbackAdapter } = renderer.gpu.adapter.info;
			return { vendor, architecture, description, isFallbackAdapter, model: car.stats, mirror: mirror.stats, view: renderer.info.render };
		} );
		console.log( JSON.stringify( report ) );
		assert.equal( report.isFallbackAdapter, false );
		assert.equal( report.model.triangles, 199978 );
		assert.equal( report.model.reflected, 31768 );
		const reflected = report.view.passes[ 'Road reflections' ].triangles;
		assert.ok( reflected >= report.model.reflected && reflected < report.view.passes.opaque.triangles / 2 );
		assert.equal( report.model.coats, 14 );
		assert.equal( report.model.sheen, 1 );
		async function snap( name ) {
			const data = await page.evaluate( async () => {
				const { renderer, draw } = window.study;
				for ( let i = 0; i < 6; i ++ ) draw( 1 / 30 );
				const { data, width, height } = await renderer.capture();
				const canvas = document.createElement( 'canvas' );
				canvas.width = width; canvas.height = height;
				for ( let i = 3; i < data.length; i += 4 ) data[ i ] = 255;
				canvas.getContext( '2d' ).putImageData( new ImageData( data, width, height ), 0, 0 );
				return canvas.toDataURL().split( ',' )[ 1 ];
			} );
			await writeFile( 'checks/' + name + '.png', Buffer.from( data, 'base64' ) );
		}
		await snap( 'neon-city' );
		if ( process.argv.includes( '--profile' ) ) {
			const run = await page.evaluate( playback );
			console.log( JSON.stringify( run ) );
			assert.ok( run.refreshes >= run.frames );
			assert.equal( run.moving.unresolvedCalls, 0 );
			await writeFile( 'checks/metrics-' + width + 'x' + height + '.json', JSON.stringify( { report, run }, null, 2 ) );
		}
		await page.evaluate( () => window.study.dispose() );
	} )() ] );
} finally { await browser.close(); }
