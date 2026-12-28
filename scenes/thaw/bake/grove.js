export function buildGrove( { height, rand, toWorld } ) {

	let random = rand( 275880 );
	const stand = [];
	const pigment = rand( 1341589 );
	const spruceTones = [ 0x8390af, 0x9696a1, 0xa49d9b, 0x80849f, 0x908b96, 0x778484 ];
	const needleTone = () => spruceTones[ Math.floor( pigment() * spruceTones.length ) ];
	const variant = group => group + Math.floor( 4 * random() );
	let hero = true;
	function tree( x, z, w, h, tile, tone, turn = ( random() - 0.5 ) * w * 0.39, keep = true ) {

		const radius = Math.hypot( x, z ), yaw = Math.atan2( -x, -z ) + ( random() - 0.5 ) * 0.56;
		const bed = height( x, z ), y = bed - .04 * h - .07;
		const rotation = yaw + turn + ( random() < .5 ? 0 : Math.PI );
		const record = { hero, x, y, z, w, h: h * 1.07, radius, tile, tone, yaw: rotation, tint: 0.67 + random() * 0.59 };
		if ( keep && bed > .01 ) stand.push( record );

	}

	// Stand of Norway spruce on the bend, two tall leaders and an old
	// forked alder sharing their skyline. Isolated smaller trees downstream.
	for ( const [ x, z, w, h, tile, turn ] of [
		[ -7.65, -63, 7.15, 15.42, 10, -0.18 ], [ -5.73, -61, 4.65, 14.54, 11, 0.09 ],
		[ -4.5, -64, 6.3, 11.84, 9, -0.5 ], [ -8.7, -59, 4.77, 9.2, 11, -0.11 ],
		[ -2.54, -60, 4.12, 7.72, 10, -0.28 ], [ -11.2, -57, 3.4, 5.6, 8, 0.1 ],
		[ -15.01, -70, 2.64, 7.4, 11, 0.02 ], [ -17.5, -59, 3.56, 8.2, 10, 0.11 ],
		[ -3.8, -68, 7.9, 15.3, 0, 0.29 ], [ 4.51, -55, 4.6, 8.44, 2, 0.27 ],
		[ 3.63, -61, 3.6, 7.81, 3, 0.09 ], [ -27.9, -72, 4.9, 5.1, 5, -0.36 ],
	] ) tree( x, z, w, h, tile, tile >= 8 ? needleTone() : 0x322627, turn );

	hero = false;
	// Separate layers of coppice, mature trees and a low, dark secondary
	// treeline. The tall bare crowns are concentrated upstream to the right.
	for ( let i = 0; i < 1590; i ++ ) {

		const a = random() * Math.PI * 2 - Math.PI;
		const radius = 72 + random() * 48, x = radius * Math.sin( a ), z = -radius * Math.cos( a );
		if ( z > -32 + 0.62 * x && z < -14 + 0.62 * x ) continue;
		const right = Math.min( 1, Math.max( 0, ( a - 0.15 ) * 4.5 ) );
		const left = Math.min( 1, Math.max( 0, ( -a - 0.37 ) * 4 ) );
		const front = Math.abs( a ) < 0.86;
		const slender = i < 410, evergreen = !slender && random() < ( front ? .035 : .09 );
		const skyline = slender ? 0.055 + 0.045 * right : 0.039 + 0.025 * right;
		const rolling = 8.6 + 4.1 * Math.cos( 8 * a ) + 2.8 * Math.sin( a * 17 ) + 2.1 * Math.cos( .26 * radius );
		const h = ( front ? 1 + radius * skyline * ( 1 - 0.75 * left ) : Math.max( 1.6, rolling ) ) * ( 0.68 + random() * 0.40 );
		const tile = evergreen ? variant( 8 ) : variant( random() < 0.8 ? 0 : 4 );
		// Leave breaks between the distant hillsides and space for the new, closer copses.
		const keep = front || i % 3 === 0 && Math.cos( a * 9 + radius * .08 ) >= -.6;
		tree( x, z, h * ( 0.31 + random() * 0.23 ), h, tile, evergreen ? needleTone() : slender ? 0x382d2a : 0x392722, undefined, keep );

	}

	const stems = [ 0x68423a, 0x59423e, 0x493731, 0x615044, 0x4c3b38, 0x412f29, 0x5d4535 ];
	const rodColor = () => stems[ Math.floor( random() * stems.length ) ];
	for ( let i = 0; i < 730; i ++ ) {

		const x = random() * 100 - 60, offset = 1.6 + 22 * random(), z = -28 + 0.62 * x - offset;
		const h = Math.min( 1.85, Math.max( 0.46, 1 + 0.37 * Math.sin( x * 0.43 ) + ( x > 0 ? 0.09 : -0.07 ) - 0.15 * Math.cos( x * 0.92 ) ) )
			* ( 0.42 + 0.84 * random() ) * ( 0.74 + 0.054 * offset );
		tree( x, z, 0.36 + h * ( 0.58 + 0.38 * random() ), h, variant( 12 ), rodColor() );

	}

	// A broken line of younger willows in the shelter of the stand,
	// with loose clumps of low, sun-bleached stems on the outer edge.
	for ( let i = 0; i < 430; i ++ ) {

		const x = random() * 108 - 54, z = -60 - 18 * random();
		if ( z > -31 + x * 0.62 ) continue;
		const h = ( 0.74 + random() * 0.54 ) * ( x < -31 ? 2.3 : x < 11 ? 3.2 : 4.6 );
		tree( x, z, h * 0.91, h, variant( 12 ), 0x332a23 );

	}
	for ( let i = 0; i < 350; i ++ ) {

		const x = random() * 60 - 33, z = -30.4 + 0.62 * x - 5.2 * random();
		const h = ( 0.38 + random() * 0.73 ) * ( 0.81 + 0.21 * Math.cos( x * 0.85 ) );
		tree( x, z, 0.52 + h * 0.88, h, variant( 12 ), rodColor() );

	}

	random = rand( 629964539 );
	// Bare alder and willow crowns above dense red canes. Small groups of spruce break the ridgeline.
	for ( let i = 0; i < 145; i ++ ) {

		const x = 10 + random() * 65, z = -93 - random() * 22;
		const lift = Math.min( 1, ( x - 10 ) / 58 );
		const h = 3.35 + lift * 4.7 + random() * 1.94 + Math.sin( x * 0.18 ) * 0.78;
		const fir = Math.sin( x * .26 + z * .16 ) > .73;
		tree( x, z, h * .64, h, variant( fir ? 8 : 0 ), fir ? needleTone() : 0x694337 );

	}
	hero = true;
	for ( let i = 0; i < 24; i ++ ) {

		const x = 20 + random() * 29, z = -63 - 14 * random();
		const h = 8.5 + 2.73 * random() + 1.35 * Math.sin( x * 0.62 );
		tree( x, z, h * ( 0.23 + random() * 0.16 ), h, variant( 0 ), 0x3c3933 );

	}

	// The pasture opens behind the hut. Plant groups on the shoulders of
	// the hollow and in the two old channels, with gaps down the valley.
	hero = false;
	for ( const [ s, d, radius, depth, height, count, spruce ] of [
		[ -39, -28, 22, 12, 14, 66, .36 ], [ -6, -43, 19, 14, 10, 40, .25 ],
		[ 25, -34, 12, 16, 16, 44, .48 ], [ 41, -16, 16, 11, 12, 45, .29 ],
		[ -59, 5, 16, 9, 8, 40, .37 ], [ 63, 6, 14, 10, 9, 39, .43 ],
		[ 48, 41, 18, 12, 12, 72, .57 ], [ 21, 36, 11, 9, 7, 29, .23 ],
		[ -35, -6, 8, 9, 14, 27, .46 ], [ -22, -19, 8, 6, 9, 13, .32 ],
		[ 19, -10, 5, 7, 9, 14, .21 ], [ 26, 5, 6, 4, 6, 8, .8 ],
		[ -31, 8, 6, 3.8, 7.8, 11, .13 ], [ 35, 29, 4, 6, 8, 11, .71 ],
		[ -52, 33, 7, 6, 4, 10, .36 ], [ -78, 20, 9, 5, 5, 26, .26 ], [ 49, 17, 7, 4, 3.6, 10, .15 ],
		[ -58, 18, 6, 3, 5, 19, .12 ], [ -66, 26, 7, 4, 6.4, 22, .61 ],
		[ 34, 23, 8, 3.1, 4.7, 24, .12 ], [ 41, 28, 8, 3, 4.1, 17, .24 ],
		[ 37, 21, 3.3, 1.8, 4.2, 14, .25 ], [ 46, 22.9, 5, 1.6, 3.8, 13, .25 ],
		[ 52, 13.1, 6, 3.6, 5.1, 23, .35 ], [ 66, 17, 7, 3.4, 5.8, 20, .21 ],
	] ) {

		for ( let j = 0; j < count; ++ j ) {

			const r = Math.sqrt( random() ), a = random() * 6.283;
			const [ x, z ] = toWorld( s + radius * r * Math.cos( a ), d + depth * r * Math.sin( a ) );
			if ( Math.hypot( x + 6.5, z - 21 ) < 6 ) continue;
			const fir = random() < ( z < -30 && Math.abs( x ) < -z * .8 ? spruce * .23 : spruce );
			const h = height * ( 1.16 - .49 * r ) * ( .62 + .61 * random() );
			const w = h * ( fir ? .34 + .23 * random() : .44 + .34 * random() );
			const tile = variant( fir ? 8 : random() < .77 ? 0 : 4 );
			tree( x, z, w, h, tile, fir ? needleTone() : tile >= 4 ? 0x554841 : 0x473431 );

		}

	}
	// Purple willow, dogwood and hazel along the woodland edge and among the bars.
	for ( const [ s, d, rx, rz, h, count ] of [
		[ -26, 5, 7, 6, 2.5, 34 ], [ -45, 13, 9, 7, 3.1, 42 ], [ -18, -9, 8, 6, 2.7, 36 ],
		[ 24, 6, 6, 8, 3.2, 45 ], [ 39, 9, 7, 3, 2.8, 29 ], [ 58, 18, 5, 2, 2.1, 21 ],
		[ 33, 26, 11, 3, 3.8, 62 ], [ 15, -23, 8, 6, 2.8, 30 ], [ -28, -24, 12, 6, 2.9, 35 ],
		[ -3, -32, 9, 5, 2, 23 ], [ 21, -5, 4, 7, 3, 24 ], [ -51, 15, 5, 3, 1.9, 23 ],
	] ) {

		for ( let j = 0; j < count; ++ j ) {

			const a = random() * 6.28, r = Math.sqrt( random() );
			const u = s + rx * r * Math.sin( a ), v = d + rz * r * Math.cos( a );
			const distance = Math.hypot( Math.max( -12 - u, u - 14, 0 ), Math.max( -3 - v, v - 16, 0 ) );
			if ( distance < 18 || ( v > 12 && u < -34 && random() < .61 ) ) continue;
			const [ x, z ] = toWorld( u, v );
			if ( z > 7 && z < 28 && x > -13 && x < 3 || Math.hypot( x, z ) < 19 ) continue;
			const size = h * ( .22 + random() * .38 ) * ( 1.17 - .42 * r );
			tree( x, z, size * ( .62 + .44 * random() ), size, variant( 12 ), rodColor() );

		}

	}
	hero = true;
	for ( const [ x, z, w, h, tile, turn ] of [
		[ -12.95, 18.6, 4.85, 11.6, 10, .31 ], [ -14.7, 20.25, 6.2, 14.3, 11, -.67 ],
		[ -9.1, 26.2, 5.2, 9.4, 8, .03 ], [ -3.7, 27.1, 4.5, 7, 9, .18 ],
		[ 4.6, 12.7, 7.4, 12, 4, .94 ], [ 5.8, 12.2, 5.8, 9.2, 6, -.77 ],
		[ 4.5, 12.5, 4.1, 6.4, 5, -1.53 ], [ 10.4, 12.8, 8.5, 13, 0, -.62 ],
		[ -14.1, 2.1, 8.2, 9.4, 0, -1.39 ], [ -15.8, .8, 4.2, 6.2, 2, .58 ],
		[ 18.3, 4.6, 6.4, 8.8, 2, -.82 ], [ 19.1, 7.1, 4.2, 6.5, 4, 1.18 ],
	] ) tree( x, z, w, h, tile, tile >= 8 ? needleTone() : tile >= 4 ? 0x706057 : 0x42322b, turn );

	return stand;

}
