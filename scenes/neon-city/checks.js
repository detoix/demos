export async function playback() {
	const { renderer, pose, draw, mirror } = window.study;
	const { host, gpu } = renderer;
	const n = 120, warmup = 30;
	const samples = [];
	const counts = [];
	const center = pose.angle;
	const step = ( dt, i ) => {
		pose.angle = center + Math.sin( Math.max( 0, i ) / n * Math.PI * 2 ) * 0.1;
		draw( dt );
	};
	const start = mirror.stats.captures;
	const timings = await renderer.benchmark( { frames: n, warmup, dt: 1 / 30, draw: step } );
	const moving = structuredClone( renderer.info.render );
	let frame = -warmup;
	host.scheduler.setGpuTiming( true );
	try {
		await new Promise( ( resolve, reject ) => {
			host.start( dt => {
				try {
					if ( document.hidden ) throw Error( 'Playback is hidden.' );
					if ( frame > 0 ) {
						samples.push( { ...host.scheduler.workload } );
						counts.push( renderer.info.render.passes );
					}
					if ( frame === n ) return resolve();
					step( dt, frame ++ );
				} catch ( error ) { reject( error ); }
			} );
		} );
	} finally { host.stop(); }
	await gpu.queue.onSubmittedWorkDone();
	const metrics = values => {
		const sorted = values.filter( Number.isFinite ).sort( ( a, b ) => a - b );
		const at = q => sorted[ Math.ceil( sorted.length * q ) - 1 ];
		return { median: at( 0.5 ), p95: at( 0.95 ), max: at( 1 ) };
	};
	const sum = key => samples.reduce( ( a, s ) => a + s[ key ], 0 );
	const passes = new Set( counts.flatMap( item => Object.keys( item ) ) );
	const summarize = values => ( { mean: values.reduce( ( a, x ) => a + x, 0 ) / values.length, peak: Math.max( ...values ) } );
	const perFrame = key => Object.fromEntries( [ ...passes, 'Total' ].map( pass => [ pass, summarize( counts.map( c =>
		pass === 'Total' ? Object.values( c ).reduce( ( sum, p ) => sum + p[ key ], 0 ) : c[ pass ]?.[ key ] ?? 0 ) ) ] ) );
	return {
		moving, refreshes: mirror.stats.captures - start,
		triangles: perFrame( 'triangles' ), draws: perFrame( 'draws' ),
		cpuMs: metrics( timings.samples.map( s => s.cpuMs ) ),
		gpuMs: metrics( timings.samples.map( s => s.gpuMs ) ),
		intervalMs: metrics( samples.map( s => s.frameMs ) ),
		fps: 1000 * samples.length / sum( 'frameMs' ), target: host.scheduler.targetFps, missed: sum( 'missedSlots' ),
		late: samples.filter( s => s.frameMs > 41.67 ).length, frames: samples.length,
		output: [ renderer.width, renderer.height ], internal: [ renderer.sceneRenderer.width, renderer.sceneRenderer.height ],
	};
}
