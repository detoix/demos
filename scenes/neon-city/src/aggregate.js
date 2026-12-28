import { mulberry32 } from 'aezakmi/math';
import { Texture } from 'aezakmi/webgpu';
import { assets } from './assets.js';

const { albedo, normals } = assets;

// Periodic low-frequency height, independent of the much smaller stone scale.
function depressions( size ) {
	const random = mulberry32( 51 ), data = new Float32Array( size * size );
	const smooth = t => t * t * ( 3 - 2 * t );
	for ( let n = 4; n <= 256; n *= 2 ) {
		const layer = Float32Array.from( { length: n * n }, () => random() - 0.5 );
		const gain = ( 4 / n ) ** 0.62;
		for ( let y = 0; y < size; y ++ ) {
			const v = y * n / size, j = Math.floor( v ), dy = smooth( v - j );
			const a = j * n, b = ( j + 1 ) % n * n;
			for ( let x = 0; x < size; x ++ ) {
				const u = x * n / size, i = Math.floor( u ), k = ( i + 1 ) % n, dx = smooth( u - i );
				const top = layer[ a + i ] * ( 1 - dx ) + layer[ a + k ] * dx;
				const bottom = layer[ b + i ] * ( 1 - dx ) + layer[ b + k ] * dx;
				data[ y * size + x ] += gain * ( top * ( 1 - dy ) + bottom * dy );
			}
		}
	}
	return data;
}

async function unpack( src ) {
	const image = new Image();
	image.src = src;
	await image.decode();
	const canvas = new OffscreenCanvas( image.width, image.height );
	const ctx = canvas.getContext( '2d' );
	ctx.drawImage( image, 0, 0 );
	return ctx.getImageData( 0, 0, image.width, image.height );
}

export async function makeDetail( gpu ) {
	const [ base, normal ] = await Promise.all( [ unpack( albedo ), unpack( normals ) ] );
	const { width, height } = base, count = width * height;
	const heightField = depressions( width );
	const data = new Uint8ClampedArray( count * 4 );
	// Normalize contrast across the two source scans, preserving the original grain.
	for ( let c = 0; c < 4; c ++ ) {
		const sample = i => c === 3 ? heightField[ i ] : ( c === 2 ? base.data[ i * 4 + 1 ] : normal.data[ i * 4 + c ] );
		let sum = 0, squares = 0;
		for ( let i = 0; i < count; i ++ ) {
			const s = sample( i );
			sum += s;
			squares += s * s;
		}
		const mean = sum / count;
		const gain = [ 44, -44, 43, 41 ][ c ] / Math.sqrt( squares / count - mean * mean );
		for ( let i = 0; i < count; i ++ ) data[ i * 4 + c ] = 127.5 + ( sample( i ) - mean ) * gain;
	}
	return new Texture( { gpu, width, height, mips: true, label: 'Pavement · aggregate and elevation', data: new Uint8Array( data.buffer ) } );
}
