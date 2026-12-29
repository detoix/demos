import { realpath } from 'node:fs/promises';
import { defineConfig } from 'vite';

export default defineConfig( async () => ( {
	server: {
		host: '127.0.0.1', port: 5176, strictPort: true,
		fs: { allow: await Promise.all( [
			'.', '../shared', 'node_modules/aezakmi', 'node_modules/@aezakmi/library', 'node_modules/vite/dist/client', 'node_modules/aezakmi/../node_modules/jolt-physics',
		].map( path => realpath( path ) ) ) },
	},
} ) );
