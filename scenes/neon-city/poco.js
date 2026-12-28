import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { strict as assert } from 'node:assert';
import { playback } from './checks.js';

const adb = ( ...args ) => execFileSync( 'adb', [ '-d', ...args ], { encoding: 'utf8' } ).trim();
const model = adb( 'shell', 'getprop', 'ro.product.marketname' );
assert.equal( model, 'POCO X7 Pro' );
const scale = 0.6;
const html = await readFile( 'dist/index.html', 'base64' );
await mkdir( 'checks', { recursive: true } );
const pid = adb( 'shell', 'pidof', 'com.android.chrome' );
const sockets = adb( 'shell', 'cat', '/proc/net/unix' );
const chromeSocket = 'chrome_devtools_remote_' + pid;
const port = adb( 'forward', 'tcp:0', 'localabstract:' + ( sockets.includes( '@' + chromeSocket ) ? chromeSocket : 'chrome_devtools_remote' ) );
const endpoint = 'http://127.0.0.1:' + port;
const origin = 'https://neon-city.test/';
let ws, tab, fault, id = 0;
const pending = new Map();
function send( method, params = {} ) {
	const key = ++ id;
	return new Promise( ( resolve, reject ) => {
		const timer = setTimeout( () => reject( Error( 'Timeout ' + method ) ), 95000 );
		pending.set( key, msg => {
			clearTimeout( timer );
			pending.delete( key );
			if ( msg.error ) reject( Error( method + ' ' + msg.error.message ) );
			else resolve( msg.result );
		} );
		ws.send( JSON.stringify( { id: key, method, params } ) );
	} );
}
async function evaluate( expression ) {
	const { result, exceptionDetails } = await send( 'Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true } );
	if ( exceptionDetails ) throw Error( exceptionDetails.exception?.description || exceptionDetails.text );
	if ( fault ) throw fault;
	return result.value;
}
async function open() {
	// Android Chrome needs a VIEW intent to create a tab. Match only our
	// marked loopback URL and intercept every navigation after attaching.
	const version = await ( await fetch( endpoint + '/json/version' ) ).json();
	assert.equal( version[ 'Android-Package' ], 'com.android.chrome' );
	console.log( version.Browser );
	const marker = 'http://127.0.0.1:1/neon-city-' + ( process.env.TEST_TAB || Date.now() );
	if ( !process.env.TEST_TAB ) adb( 'shell', 'am', 'start', '-a', 'android.intent.action.VIEW', '-d', marker, '--ez', 'create_new_tab', 'true', 'com.android.chrome' );
	for ( let i = 0; i < 30 && !tab; ++ i ) {
		await new Promise( resolve => setTimeout( resolve, 200 ) );
		tab = ( await ( await fetch( endpoint + '/json/list' ) ).json() ).find( t => t.url === marker );
	}
	if ( !tab ) throw Error( 'Chrome did not open the temporary tab.' );
	ws = new WebSocket( tab.webSocketDebuggerUrl );
	await new Promise( ( resolve, reject ) => {
		ws.onopen = resolve;
		ws.onerror = () => reject( Error( 'Cannot attach to the new tab' ) );
	} );
	ws.onmessage = event => {
		const msg = JSON.parse( event.data );
		if ( msg.id ) pending.get( msg.id )?.( msg );
		if ( msg.method === 'Fetch.requestPaused' ) {
			const { requestId, resourceType } = msg.params;
			send( 'Fetch.fulfillRequest', resourceType === 'Document'
				? { requestId, responseCode: 200, responseHeaders: [ { name: 'Content-Type', value: 'text/html;charset=UTF-8' }, { name: 'Cache-Control', value: 'no-store' } ], body: html }
				: { requestId, responseCode: 204 } ).catch( error => { fault = error; } );
		}
		if ( msg.method === 'Runtime.exceptionThrown' ) fault = Error( msg.params.exceptionDetails.exception?.description );
		if ( msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error' ) fault = Error( msg.params.args[ 0 ].value );
	};
	await send( 'Runtime.enable' );
	await send( 'Page.enable' );
	await send( 'Page.bringToFront' );
	await send( 'Fetch.enable', { patterns: [ { urlPattern: '*' } ] } );
	await send( 'Page.navigate', { url: origin + '#inspect' } );
	for ( let i = 0; i < 120; i ++ ) {
		await new Promise( resolve => setTimeout( resolve, 400 ) );
		const ready = await evaluate( 'window.study ? true : document.getElementById("status")?.textContent' );
		if ( ready === true ) return;
		if ( i % 10 === 0 ) console.log( 'Preparing preview', ready );
	}
	throw Error( 'Phone could not initialize the scene.' );
}
async function prepare( width, height, scale ) {
	const { renderer, draw, car, pose, mirror } = window.study;
	if ( document.hidden ) throw Error( 'Chrome tab is hidden' );
	renderer.setFixedSize( width, height );
	renderer.setRenderScale( scale );
	renderer.resetHistory();
	pose.angle = 0.808;
	for ( let i = 0; i < 25; ++ i ) {
		draw( 1 / 30 );
		if ( i % 3 === 0 ) await renderer.gpu.queue.onSubmittedWorkDone();
	}
	await renderer.gpu.queue.onSubmittedWorkDone();
	const { vendor, architecture, description, isFallbackAdapter } = renderer.gpu.adapter.info;
	return {
		model: car.stats, vendor, architecture, description, isFallbackAdapter,
		css: [ innerWidth, innerHeight ], dpr: devicePixelRatio,
		timestamps: renderer.gpu.hasTimestamp, scale: renderer.post.scale, mirror: mirror.stats,
	};
}
async function image() {
	const { renderer } = window.study;
	const { data, width, height } = await renderer.capture();
	const canvas = document.createElement( 'canvas' );
	canvas.width = width; canvas.height = height;
	for ( let i = 3; i < data.length; i += 4 ) data[ i ] = 255;
	canvas.getContext( '2d' ).putImageData( new ImageData( data, width, height ), 0, 0 );
	return canvas.toDataURL().split( ',' )[ 1 ];
}
try {
	await open();
	const cases = process.argv.slice( 2 );
	for ( const spec of cases.length ? cases : [ '1280x720', '720x1280', '2712x1220' ] ) {
		const [ w, h ] = spec.split( 'x' ).map( Number );
		const report = await evaluate( '(' + prepare + ')(' + [ w, h, scale ] + ')' );
		console.log( spec, JSON.stringify( report ) );
		assert.equal( report.isFallbackAdapter, false );
		assert.equal( report.model.triangles, 199978 );
		const run = await evaluate( '(' + playback + ')()' );
		console.log( JSON.stringify( run ) );
		assert.deepEqual( run.output, [ w, h ] );
		assert.deepEqual( run.internal, [ Math.round( w * scale ), Math.round( h * scale ) ] );
		assert.ok( run.refreshes >= run.frames );
		assert.equal( run.moving.unresolvedCalls, 0 );
		const dir = 'checks/' + ( process.env.RUN || 'batched' );
		await mkdir( dir, { recursive: true } );
		const name = dir + '/poco-' + spec + '-60';
		await writeFile( name + '.json', JSON.stringify( { model, report, run }, null, 2 ) );
		await writeFile( name + '.png', Buffer.from( await evaluate( '(' + image + ')()' ), 'base64' ) );
	}
	await evaluate( 'window.study.dispose()' );
} finally {
	try {
		ws?.close();
		if ( tab?.id ) await fetch( endpoint + '/json/close/' + tab.id );
	} finally { adb( 'forward', '--remove', 'tcp:' + port ); }
}
