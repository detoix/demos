import { Renderer } from 'aezakmi/app';
import { CAPTURE, CubeCapture, createCubeSkyPass, PlanarReflectionCapture } from 'aezakmi/captures';
import { PlaneGeometry } from 'aezakmi/geometry';
import { Vector3 } from 'aezakmi/math';
import { LocalLights } from 'aezakmi/rendering';
import { Mesh, Scene } from 'aezakmi/scene';
import credits from '../CREDITS.md?raw';
import { generateMipmaps } from 'aezakmi/webgpu';
import { wetAsphaltMaterial } from '@aezakmi/library/runtime';
import { makeDetail } from './aggregate.js';
import { roadster } from './roadster.js';
import { mist, streetXZ, viaduct } from './viaduct.js';

document.querySelector( '#credits' ).prepend( credits );
const status = document.querySelector( '#status' );
const debug = location.hash === '#inspect';
const events = new AbortController();
const { signal } = events;
const disposables = new Set();
function own( item ) { disposables.add( item ); return item; }
let renderer, road, lights, car, cube, background, mirror, detail, captured = false;
const pose = { angle: 0.808, height: 1.43, distance: 6.54, drift: 0 };
let playing = !matchMedia( '(prefers-reduced-motion: reduce)' ).matches && !debug;

function frameCamera() {
	const camera = renderer.camera;
	const a = pose.angle + 0.099 * Math.sin( pose.drift );
	const distance = pose.distance;
	camera.position.set( -distance * Math.sin( a ), pose.height, -distance * Math.cos( a ) );
	camera.fov = 2 * Math.atan( Math.max( 0.234, 0.381 / camera.aspect ) ) * 180 / Math.PI;
	camera.lookAt( -0.16 * Math.sin( a ), 0.905, -0.302 * Math.cos( a ) - 0.03 );
	camera.updateProjectionMatrix();
}
function update( dt ) {
	if ( playing ) pose.drift += dt * Math.PI / 10;
	frameCamera();
	if ( car.update( dt ) ) mirror.dirty = true;
}
function capture() {
	const precompile = renderer.meshRenderer.precompiling;
	if ( ! captured ) {
		if ( ! precompile ) generateMipmaps( detail );
		cube.record( { background, precompile } );
		captured = ! precompile;
	}
	mirror.render();
}

function controls() {
	const canvas = renderer.domElement;
	let drag;
	canvas.addEventListener( 'pointerdown', e => {
		playing = false;
		canvas.setPointerCapture( e.pointerId );
		drag = { x: e.clientX, y: e.clientY, ...pose };
	}, { signal } );
	canvas.addEventListener( 'pointermove', e => {
		if ( ! drag || !canvas.hasPointerCapture( e.pointerId ) ) return;
		pose.angle = drag.angle + 3.4 * ( e.clientX - drag.x ) / canvas.clientWidth;
		pose.height = Math.min( 3.8, Math.max( 0.28, drag.height + 4 * ( e.clientY - drag.y ) / canvas.clientHeight ) );
	}, { signal } );
	canvas.addEventListener( 'lostpointercapture', () => { drag = null; }, { signal } );
	canvas.addEventListener( 'wheel', e => {
		pose.distance = Math.min( 10, Math.max( 3.75, pose.distance * Math.exp( 0.00072 * e.deltaY ) ) );
	}, { signal, passive: true } );
	window.addEventListener( 'keydown', e => {
		if ( e.repeat || e.altKey || e.ctrlKey || e.metaKey ) return;
		if ( e.code === 'Space' ) playing = !playing;
		if ( e.code === 'Home' ) Object.assign( pose, { angle: 0.808, height: 1.43, distance: 6.54, drift: 0 } );
		car.toggle( { KeyL: 'Open.L', KeyR: 'Open.R', KeyW: 'Fold.Windstopper' }[ e.code ] );
	}, { signal } );
}

function dispose() {
	events.abort();
	renderer?.stop();
	for ( const item of [ ...disposables ].reverse() ) item.dispose();
	disposables.clear();
	renderer?.dispose();
}

async function start() {
	renderer = new Renderer( { container: document.querySelector( 'main' ) }, {
		camera: { near: 0.07, far: 240 }, clouds: false, wind: false,
		shadows: { size: 1024, splits: [ 10, 32, 90 ] },
		post: {
			haze: null, gradeLut: true, exposureMode: 'manual', exposureValue: 1.47,
			params: { photoContrast: 1.035, photoSaturation: 1.07, bloom: 0.078, vignette: 0.26, grain: 0.006 },
			ao: { radius: 0.68, thickness: 0.53 },
		},
		hooks: { configure: view => { lights = own( new LocalLights( { lighting: view.lighting, frameBlock: view.frameBlock, allSources: true } ) ); }, update, capture },
	} );
	await renderer.init( { signal } );
	const { scene, camera, sky, frameBlock, sceneRenderer, meshRenderer, gpu } = renderer;
	// All practical sources are LocalLights. The sun is below the horizon.
	renderer.shadows.enabled = false;
	renderer.environment.interval = Infinity;
	sceneRenderer.depthPrepass.enabled = false;
	if ( renderer.isPhoneDisplay() ) {
		renderer.useMobileOutputDensity();
		renderer.setRenderScale( 0.6 );
	}
	gpu.device.addEventListener( 'uncapturederror', e => console.error( e.error.message ), { signal } );
	renderer.setSunDirection( new Vector3( 0.98, -0.025, -0.4 ).normalize() );
	lights.daylight = 1; lights.strength = 0.43;
	detail = own( await makeDetail( gpu ) );
	const structure = viaduct( lights, detail );
	scene.add( structure );
	structure.traverse( m => { if ( m.isMesh ) { own( m.geometry ); own( m.material ); } } );
	cube = own( new CubeCapture( { meshRenderer, scene, size: 256 } ) );
	const probe = cube.addProbe( { position: new Vector3( 0, 0.93, 0 ), far: 160, label: 'Street' } );
	background = createCubeSkyPass( { sky, frameBlock, gpu, label: 'Twilight' } );
	car = own( await roadster( renderer, probe, lights ) );
	// All sources are fixed, including the car lamps. Pack them once.
	lights.update( camera, 0 );
	// The two views share the street's geometry and materials.
	const reflectionScene = new Scene().add( structure.clone(), car.reflection );
	mirror = own( new PlanarReflectionCapture( {
		scene: reflectionScene, camera, meshRenderer, sceneRenderer, surfaceY: 0, period: 0, cadence: renderer.mainView.cadence,
		mips: true, depthStoreOp: 'discard', scale: 0.8, label: 'Road reflections',
	} ) );
	road = own( wetAsphaltMaterial( { reflection: mirror, detail, wetness: 0.93, waterLevel: 0.45, dampRoughness: 0.3 } ) );
	// Static contact under the parked tyres and sill, in the car's metre coordinates.
	road.output = /* wgsl */`
	let street = ${ streetXZ };
	let aa = max( 0.002, 0.7 * fwidth( street.x ) );
	let dx = min( abs( street.x - 1.65 ), abs( street.x + 3.27 ) );
	let stripe = 1.0 - smoothstep( 0.052 - aa, 0.052 + aa, dx );
	let da = min( 1.0, fwidth( street.y ) );
	let dash = smoothstep( 0.39 - da, 0.39 + da, abs( fract( ( street.y - 2.45 ) / 5.2 ) - 0.5 ) );
	let chips = textureSample( asphaltDetail, smpAniso4Repeat, street / 1.85 ).b;
	let marking = stripe * select( 1.0, dash, street.x > 0.0 ) * smoothstep( 0.27, 0.61, chips );
	r.color = vec4f( r.color.rgb * ( 1.0 - 0.28 * marking ) + vec3f( 0.135, 0.113, 0.095 ) * marking, r.color.a );
	let sidewall = vec2f( abs( in.P.x ) - 0.725, abs( in.P.z + 0.041 ) - 1.14 );
	let footprint = sidewall * vec2f( 7.5, 6.4 );
	let under = max( abs( in.P.xz ) - vec2f( 0.58, 1.48 ), vec2f( 0.0 ) );
	let contact = ( 1.0 - 0.93 * exp( -dot( footprint, footprint ) ) ) * ( 1.0 - 0.82 * exp( -dot( under, under ) * 10.0 ) );
	r.color = vec4f( r.color.rgb * contact, r.color.a );
	${ mist }
`;
	const plane = new Mesh( own( new PlaneGeometry( 190, 190 ).rotateX( -Math.PI / 2 ) ), road );
	plane.captureExclude |= CAPTURE.PLANAR;
	plane.castShadow = false;
	scene.add( plane );
	scene.traverse( mesh => { if ( mesh.isMesh ) mesh.material.receiveShadows = false; } );
	frameCamera();
	await renderer.precompile( { signal } );
	await renderer.prepare();
	controls();
	const draw = dt => renderer.render( dt );
	for ( let i = 0; i < 6; i ++ ) draw( 1 / 30 );
	await gpu.queue.onSubmittedWorkDone();
	if ( debug ) window.study = { renderer, car, mirror, road, draw, pose, dispose };
	else renderer.start( draw );
	status.hidden = true;
}
window.addEventListener( 'pagehide', e => { if ( !e.persisted ) dispose(); }, { signal } );
start().catch( error => {
	status.textContent = navigator.gpu ? error.message : 'Open this preview in a WebGPU browser.';
	console.error( error.stack || error.message );
	dispose();
} );
