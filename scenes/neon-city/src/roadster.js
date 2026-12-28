import { assets } from './assets.js';
import { CAPTURE, createCubemapSpecular } from 'aezakmi/captures';
import { BufferAttribute, BufferGeometry } from 'aezakmi/geometry';
import { parseGLB } from 'aezakmi/loaders/gltf';
import { Color, Quaternion, Vector3 } from 'aezakmi/math';
import { LAYERS, physical } from 'aezakmi/rendering';
import { Group, Mesh, StaticBatch } from 'aezakmi/scene';
import { loadImageTexture, readAsset } from 'aezakmi/webgpu';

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
function batchParts( root, parts ) {
	const hinges = new Set( [ 'Door.L', 'Door.R', 'Windstopper' ].map( name => root.getObjectByName( name ) ) );
	const byPivot = new Map(), batches = new Map();
	for ( const mesh of parts ) {
		let pivot = mesh.parent;
		while ( pivot !== root && !hinges.has( pivot ) ) pivot = pivot.parent;
		if ( !byPivot.has( pivot ) ) byPivot.set( pivot, [] );
		byPivot.get( pivot ).push( mesh );
	}
	if ( byPivot.size !== 4 ) throw Error( 'Missing roadster pivot.' );
	for ( const [ pivot, meshes ] of byPivot ) {
		const batch = new StaticBatch( { name: pivot.name || 'Chassis', cellSize: 8, originX: -4, originZ: -4 } ).add( ...meshes ).compile();
		for ( const mesh of meshes ) mesh.removeFromParent();
		pivot.attach( batch );
		batch.traverse( mesh => { if ( mesh.isMesh ) mesh.staticVelocity = pivot === root; } );
		batches.set( pivot, batch );
	}
	return batches;
}

// Blender's export: rigid meshes in metres, with clear coat, sheen and three colour textures.
async function load( bytes, gpu, signal ) {
	const gltf = parseGLB( bytes );
	const results = await Promise.allSettled( gltf.textures.map( ( { source } ) => {
		const { bytes, mimeType } = gltf.images[ source ];
		return loadImageTexture( { gpu, signal, bytes, mimeType, srgb: true, sampler: 'linearRepeat', label: 'Roadster ' + source } );
	} ) );
	const failed = results.find( result => result.status === 'rejected' );
	if ( failed || signal.aborted ) {
		for ( const { value } of results ) value?.dispose();
		signal.throwIfAborted();
		throw failed.reason;
	}
	const textures = results.map( result => result.value );
	const materials = gltf.materials.map( ( { name, alphaMode, doubleSided, pbrMetallicRoughness: pbr, extensions } ) => {
		const [ r, g, b, opacity ] = pbr.baseColorFactor ?? [ 1, 1, 1, 1 ];
		const coat = extensions.KHR_materials_clearcoat, sheen = extensions.KHR_materials_sheen;
		return physical( {
			name, color: new Color( r, g, b ), opacity, transparent: alphaMode === 'BLEND', side: doubleSided ? 'double' : 'front',
			map: textures[ pbr.baseColorTexture?.index ], roughness: pbr.roughnessFactor ?? 1, metalness: pbr.metallicFactor ?? 1,
			clearcoat: coat?.clearcoatFactor ?? 0, clearcoatRoughness: coat?.clearcoatRoughnessFactor ?? 0,
			sheen: sheen ? 1 : 0, sheenColor: new Color( ...sheen?.sheenColorFactor ?? [ 0, 0, 0 ] ), sheenRoughness: sheen?.sheenRoughnessFactor ?? 0,
		} );
	} );
	const nodes = gltf.nodes.map( ( { name, t, r, s, mesh } ) => {
		const node = new Group();
		node.name = name;
		node.position.fromArray( t ); node.quaternion.fromArray( r ); node.scale.fromArray( s );
		for ( const { attributes, indices, material } of gltf.meshes[ mesh ] ?? [] ) {
			const geometry = new BufferGeometry().setIndex( new BufferAttribute( indices, 1 ) );
			for ( const [ semantic, key ] of [ [ 'POSITION', 'position' ], [ 'NORMAL', 'normal' ], [ 'TEXCOORD_0', 'uv' ] ] ) {
				if ( attributes[ semantic ] ) geometry.setAttribute( key, new BufferAttribute( attributes[ semantic ].array, attributes[ semantic ].itemSize ) );
			}
			const part = new Mesh( geometry, materials[ material ] );
			part.name = name;
			node.add( part );
		}
		return node;
	} );
	gltf.nodes.forEach( ( { children }, i ) => { for ( const child of children ) nodes[ i ].add( nodes[ child ] ); } );
	const root = new Group();
	for ( const i of gltf.roots ) root.add( nodes[ i ] );
	return { root, nodes, textures, materials, clips: gltf.animations };
}

// Each clip turns one hinge. It runs forward, holds its last pose, and runs back when toggled again.
function hinge( { duration, channels: [ { node, times, values } ] }, nodes ) {
	const next = new Quaternion();
	let time = 0, direction = -1;
	return {
		toggle() { direction = -direction; },
		update( dt ) {
			const from = time;
			time = Math.min( duration, Math.max( 0, time + direction * dt ) );
			if ( time === from ) return false;
			const key = Math.min( times.length - 2, Math.max( 0, times.findLastIndex( t => t <= time ) ) );
			nodes[ node ].quaternion.fromArray( values, key * 4 )
				.slerp( next.fromArray( values, key * 4 + 4 ), ( time - times[ key ] ) / ( times[ key + 1 ] - times[ key ] ) );
			return true;
		},
	};
}

export async function roadster( renderer, probe, lights, signal ) {
	const bytes = await readAsset( assets.model, { signal } );
	const { root, nodes, textures, materials: finishes, clips } = await load( bytes, renderer.gpu, signal );
	const hinges = new Map( clips.map( clip => [ clip.name, hinge( clip, nodes ) ] ) );
	const local = createCubemapSpecular( { texture: probe.texture, gpu: renderer.gpu, label: 'Paint reflections' } );
	local.params.set( 'probeMix', 1 );
	const variants = new Map(), stats = { triangles: 0, reflected: 0, coats: 0, sheen: 0, clips: [ ...hinges.keys() ] };
	const materials = new Set(), full = [], reflected = [];
	root.traverse( m => {
		if ( ! m.isMesh ) return;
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
	batchParts( root, full );
	// The road capture sees the reduced body and three moving parts. Each
	// batch keeps the local transform it received from its original hinge.
	const reflection = new Group(), pivots = new Map();
	for ( const [ pivot, batch ] of batchParts( root, reflected ) ) {
		const mount = new Group();
		pivot.matrixWorld.decompose( mount.position, mount.quaternion, mount.scale );
		mount.add( batch );
		reflection.add( mount );
		if ( pivot !== root ) pivots.set( pivot, mount );
	}
	renderer.scene.add( root );
	return {
		stats, local, reflection,
		toggle( name ) { hinges.get( name )?.toggle(); },
		update( dt ) {
			let moving = false;
			for ( const hinge of hinges.values() ) if ( hinge.update( dt ) ) moving = true;
			if ( moving ) for ( const [ pivot, mount ] of pivots )
				pivot.matrixWorld.decompose( mount.position, mount.quaternion, mount.scale );
			return moving;
		},
		dispose() {
			root.traverse( mesh => mesh.geometry?.dispose() );
			reflection.traverse( mesh => mesh.geometry?.dispose() );
			for ( const material of [ ...variants.values(), ...finishes ] ) material.dispose();
			for ( const texture of textures ) texture.dispose();
			local.params.dispose();
		},
	};
}
