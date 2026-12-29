import { roadsterBytes } from './assets.js';
import { CAPTURE, createCubemapSpecular } from 'aezakmi/captures';
import { LoopOnce } from 'aezakmi/animation';
import { Color, Vector3 } from 'aezakmi/math';
import { LAYERS } from 'aezakmi/rendering';
import { releaseSceneCell, StaticBatch } from 'aezakmi/scene';

// Illuminate the reflector bowls behind the transparent lenses. The opaque
// parts are visible in both the main view and the road's reflection.
const bulbs = {
	headlight_part05: [ 0.58, 0.37, 0.2 ],
	headlight_part06: [ 12, 9.6, 6.7 ],
	headlight_part10: [ 7, 2.45, 0.18 ],
	headlight_part11: [ 11, 5, 0.4 ],
	headlight_part12: [ 5, 4.1, 3.2 ],
	headlight_part13: [ 2.1, 1.5, 0.96 ],
	headlight_part14: [ 2.1, 1.3, 0.64 ],
	headlight_part15: [ 0.45, 0.29, 0.18 ],
	headlight_part16: [ 0.4, 0.21, 0.12 ],
	sidelight_front_part05: [ 1.7, 0.29, 0.04 ],
	rearlight_part06: [ 3, 0.02, 0.005 ],
};

// Batch in the closed pose. Keep each hinge separate and attach its rigid
// parts in local space so the animation channels retain their pivots.
function batchParts( root, parts, layer, geometry ) {
	const hinges = new Set( [ 'Door.L', 'Door.R', 'Windstopper' ].map( name => root.getObjectByName( name ) ) );
	const byPivot = new Map();
	for ( const mesh of parts ) {
		let pivot = mesh;
		while ( pivot !== root && !hinges.has( pivot ) ) pivot = pivot.parent;
		if ( !byPivot.has( pivot ) ) byPivot.set( pivot, [] );
		byPivot.get( pivot ).push( mesh );
	}
	if ( byPivot.size !== 4 ) throw Error( 'Missing roadster pivot.' );
	for ( const [ pivot, meshes ] of byPivot ) {
		const batch = new StaticBatch( { name: pivot.name || 'Chassis', cellSize: 8, originX: -4, originZ: -4 } ).add( ...meshes ).compile();
		for ( const mesh of meshes ) mesh.layers.disableAll();
		pivot.attach( batch );
		batch.traverse( mesh => {
			if ( ! mesh.isMesh ) return;
			geometry.add( mesh.geometry );
			mesh.staticVelocity = pivot === root;
			mesh.layers.set( layer );
		} );
	}
}

export async function roadster( renderer, probe, lights, signal ) {
	const root = await renderer.assets.loadModel( await roadsterBytes( signal ), { signal } );
	const actions = new Map();
	for ( const clip of root.animations ) {
		const action = root.mixer.clipAction( clip ).setLoop( LoopOnce, 1 );
		action.clampWhenFinished = true;
		action.timeScale = -1;
		actions.set( clip.name, action );
	}
	const local = createCubemapSpecular( { texture: probe.texture, gpu: renderer.gpu, label: 'Paint reflections' } );
	local.params.set( 'probeMix', 1 );
	const variants = new Map(), stats = { triangles: 0, reflected: 0, coats: 0, sheen: 0, clips: [ ...actions.keys() ] };
	const materials = new Set(), full = [], reflected = [];
	root.traverse( m => {
		if ( ! m.isMesh ) return;
		m.name ||= m.parent.name;
		const base = m.material, coarse = m.name.endsWith( ' reflection' );
		if ( coarse ) m.name = m.name.slice( 0, - ' reflection'.length );
		if ( ! base.transparent ) ( coarse ? reflected : full ).push( m );
		m.captureExclude |= CAPTURE.CUBE;
		if ( base.transparent ) m.layers.set( LAYERS.TRANSPARENT );
		m.castShadow = ! base.transparent;
		stats[ coarse ? 'reflected' : 'triangles' ] += m.geometry.index.count / 3;
		if ( ! materials.has( base ) ) {
			materials.add( base );
			if ( base.clearcoat > 0 ) stats.coats ++;
			if ( base.sheen > 0 ) stats.sheen ++;
		}
		const lamp = bulbs[ m.name ];
		if ( lamp || base.metalness > 0.2 || base.clearcoat > 0 || base.name === 'windowglass' ) {
			const key = lamp ? m.name : base;
			if ( ! variants.has( key ) ) {
				const material = local.deriveMaterial( base, lamp ? m.name : base.name );
				if ( lamp ) material.emissive = new Color( ...lamp );
				if ( m.name === 'headlight_part16' ) {
					material.opacity = 0.42;
					material.surface += /* wgsl */`
	let lampXY = vec2f( abs( in.P.x ) - 0.642, in.P.y - 0.613 ) * vec2f( 28.0, 26.0 );
	let inner = lampXY + vec2f( 2.62, 0.2 );
	let amber = 1.0 - smoothstep( 0.405, 0.455, abs( in.P.x ) );
	s.emissive += vec3f( 1.0, 0.75, 0.48 ) * ( 8.0 * exp( -dot( lampXY, lampXY ) ) + 2.0 * exp( -dot( inner, inner ) ) );
	s.emissive += vec3f( 3.9, 0.96, 0.04 ) * amber;
`;
				}
				variants.set( key, material );
			}
			m.material = variants.get( key );
		}
	} );
	for ( const side of [ -1, 1 ] ) lights.add( {
		position: new Vector3( side * 0.54, 0.58, -1.84 ), dir: new Vector3( side * 0.09, -0.116, -1 ).normalize(),
		color: new Color( 1, 0.77, 0.48 ), intensity: 52, range: 19, cosInner: 0.96, cosOuter: 0.79,
	} );
	// The main view and the road see different geometry on the same pivots.
	const geometry = new Set();
	batchParts( root, full, LAYERS.OPAQUE, geometry );
	batchParts( root, reflected, LAYERS.REFLECT_ONLY, geometry );
	renderer.scene.add( root );
	return {
		stats, local,
		toggle( name ) {
			const action = actions.get( name );
			if ( ! action ) return;
			action.timeScale *= -1;
			action.paused = false;
			action.play();
		},
		dispose() {
			releaseSceneCell( root );
			for ( const g of geometry ) g.dispose();
			for ( const material of variants.values() ) material.dispose();
			local.params.dispose();
		},
	};
}
