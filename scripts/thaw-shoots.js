import { Vector3 } from 'aezakmi/math';
import { mergeGeometries, encodeCompiledVertexMesh } from 'aezakmi/geometry';
import { MAX_LEAF_SCALE, leafCardMesh, leafCardAreaPrefix, coarseLeafScale } from 'aezakmi/world/vegetation';

// The exporter places summer leaves around each shoot. A bare winter tip
// or a needle spray follows the exported limb. Interpolate between bark
// seams so the shoots spread along a branch rather than all meeting at a ring.
function anchors( wood ) {

	const { position, aData } = wood.attributes, rings = new Map();
	const vertex = i => new Vector3().fromBufferAttribute( position, i );
	const axes = [];
	function ring( id ) {

		if ( rings.has( id ) ) return rings.get( id );
		let end = id + 1;
		while ( end < aData.count && aData.getX( end ) < .99 ) ++ end;
		if ( end >= aData.count || ( end - id ) % 2 ) throw Error( 'Expected a closed bark seam' );
		const center = vertex( id ).lerp( vertex( ( id + end ) / 2 ), .5 );
		rings.set( id, center );
		return center;

	}
	const index = wood.index.array;
	for ( let i = 0; i < index.length; i += 6 ) {

		if ( aData.getX( index[ i ] ) ) continue;
		const base = ring( index[ i ] ), axis = ring( index[ i + 2 ] ).clone().sub( base );
		axes.push( { base, axis, lengthSq: axis.lengthSq() } );

	}
	return ( bud, forks ) => {

		let distance = Infinity;
		const point = new Vector3(), root = new Vector3();
		for ( const tree of [ axes, forks ] ) for ( const { base, axis, lengthSq } of tree ) {

			const t = point.subVectors( bud, base ).dot( axis ) / lengthSq;
			point.copy( base ).addScaledVector( axis, Math.max( 0, Math.min( 1, t ) ) );
			const d = point.distanceToSquared( bud );
			if ( d < distance ) {

				distance = d;
				root.copy( point );

			}

		}
		return root;

	};

}

function attach( { position, aData }, rings, recipe ) {

	const vertex = i => new Vector3().fromBufferAttribute( position, i );
	const forks = [];
	for ( let i = 0; i < position.count; i += 4 ) {

		const bud = vertex( i ), tip = vertex( i + 3 );
		const root = rings( bud, forks );
		tip.lerp( bud, recipe.needles ? .22 : .39 );
		// When the wood budget omits a fork, the nearest surviving limb
		// can be metres away. Grow a short shoot from that limb. Stretching
		// a fitted card to reach the original bud also inflates its width.
		const axis = tip.clone().sub( root ).clampLength( 0, recipe.shootLength );
		const length = axis.length();
		tip.copy( root ).add( axis );
		// Sprays can share a primary shoot. Every bare tip needs its own
		// wood anchor because a neighbouring card can drop out of the LOD.
		if ( recipe.needles && i % 24 === 0 ) forks.push( { base: root, axis, lengthSq: length * length } );
		const wing = vertex( i + 2 ).sub( vertex( i + 1 ) );
		const side = new Vector3().crossVectors( axis, wing ).normalize();
		wing.crossVectors( side, axis ).multiplyScalar( recipe.width );
		const bend = root.clone().lerp( tip, recipe.needles ? .52 : .12 ).addScaledVector( side, ( recipe.needles ? .018 : .003 ) * length );
		const points = [ root, bend.clone().sub( wing ), bend.add( wing ), tip ];
		for ( const [ j, p ] of points.entries() ) {

			position.setXYZ( i + j, p.x, p.y, p.z );
			aData.setZ( i + j, p.y / recipe.height );
			if ( recipe.needles ) {

				const u = aData.getX( i + j ) * 4, tile = Math.floor( u );
				aData.setXY( i + j, .5 * ( ( tile & 1 ) + u - tile ), .5 * ( ( tile >> 1 ) + aData.getY( i + j ) ) );

			}

		}

	}

}

export async function winterShoots( exporter, recipe, plant, entries, wood ) {

	const { encodeLeafCards, readLeafCards } = await import( new URL( '../../packages/engine/src/vegetation/LeafCardRecord.js', exporter ) );
	const rings = anchors( wood ), shadows = [];
	for ( const cluster of plant.clusters ) {

		const fine = leafCardMesh( readLeafCards( entries.get( cluster.high ) ) );
		attach( fine.attributes, rings, recipe );
		const bytes = encodeLeafCards( fine, recipe.lowCards );
		const cards = readLeafCards( bytes );
		if ( ! cards.fitted || cards.lowCount !== recipe.lowCards ) throw Error( 'Invalid winter shoot ' + cluster.high );
		entries.set( cluster.high, bytes );
		const coarse = leafCardMesh( cards, cards.lowCount, coarseLeafScale( cards ) );
		coarse.computeBoundingBox();
		const size = coarse.boundingBox.getSize( new Vector3() );
		cluster.error = Math.cbrt( size.x * size.y * size.z / cards.lowCount );
		const bound = leafCardMesh( cards, cards.count, MAX_LEAF_SCALE );
		bound.computeBoundingSphere();
		cluster.center = bound.boundingSphere.center.toArray();
		cluster.radius = bound.boundingSphere.radius;
		const area = leafCardAreaPrefix( cards );
		shadows.push( leafCardMesh( cards, recipe.shadowCards, Math.sqrt( area.at( -1 ) / area[ recipe.shadowCards ] ) ) );

	}
	for ( const level of plant.chain ) level.error = Math.max( ...plant.clusters.map( cluster => cluster.error ) );
	entries.set( plant.meshes.shadowMasked, encodeCompiledVertexMesh( mergeGeometries( shadows ) ) );

}
