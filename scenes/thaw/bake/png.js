import { crc32, deflateSync, inflateSync } from 'node:zlib';
import { readFileSync, writeFileSync } from 'node:fs';

// An unfiltered PNG scanline starts with a zero byte. Keep all scanlines
// in one IDAT so checks compare pixels across zlib versions.
function chunk( type, data ) {

	const result = Buffer.alloc( data.length + 12 );
	result.writeUInt32BE( data.length );
	result.write( type, 4 );
	data.copy( result, 8 );
	result.writeUInt32BE( crc32( result.subarray( 4, -4 ) ), result.length - 4 );
	return result;

}

export function savePNG( path, width, height, data, format, check = false ) {

	const header = Buffer.alloc( 13 );
	header.writeUInt32BE( width );
	header.writeUInt32BE( height, 4 );
	header[ 8 ] = 8;
	header[ 9 ] = format;
	const start = Buffer.concat( [ Buffer.from( '89504e470d0a1a0a', 'hex' ), chunk( 'IHDR', header ) ] );
	if ( check ) {

		const previous = readFileSync( path );
		if ( ! previous.subarray( 0, start.length ).equals( start ) ||
			! inflateSync( previous.subarray( start.length + 8, -16 ) ).equals( data ) ) throw Error( 'Stale texture ' + path );

	} else writeFileSync( path, Buffer.concat( [ start, chunk( 'IDAT', deflateSync( data ) ), chunk( 'IEND', Buffer.alloc( 0 ) ) ] ) );

}

// Same unfiltered RGBA rows as the four sprays saved by the tree exporter.
export function readNeedles() {

	const bytes = readFileSync( new URL( '../public/spruce.png', import.meta.url ) );
	const stride = 512 * 4 + 1;
	const rows = inflateSync( bytes.subarray( 41, -16 ) );
	if ( bytes.readUInt32BE( 16 ) !== 512 || bytes.readUInt32BE( 20 ) !== 512 || rows.length !== 512 * stride )
		throw Error( 'Expected the exported 512² spruce atlas.' );
	return rows;

}
