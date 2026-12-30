import { Renderer } from 'aezakmi/app';
import { Vector3 } from 'aezakmi/math';
import { createWaterfrontFrame } from 'aezakmi/water';
import { POLISH_ATMOSPHERE } from '@aezakmi/library/runtime';
import { loadBakedGI } from '../shared/BakedGI.js';
import { makeTerrace } from './Terrace.js';
import { addStones } from './Stones.js';
import { addForest } from './Forest.js';
import { addWeather } from './Weather.js';
import { addWithies } from './Withies.js';
import { addWood } from './Wood.js';
import { defaultTime, daylight } from './Daylight.js';
import { walk } from './Walk.js';

export async function openThaw( container ) {

	const signal = new AbortController().signal;
	const renderer = new Renderer( { container }, {
		settings: { skyBackground: false, depthPrepass: false },
		camera: { fov: 45, near: .045, far: 400 },
		atmosphere: POLISH_ATMOSPHERE, clouds: false, environment: false, weather: { overcast: true },
		shadows: { size: 1024, splits: [ 9, 25, 82 ], lightMargin: 38, depthFormat: 'depth16unorm' },
		scene: ( { frameBlock } ) => ( { frameBlock: createWaterfrontFrame( frameBlock, { surfaceY: 0 } ) } ),
		post: {
			exposureMode: 'manual', exposureValue: 6.65, sunDir: null, gradeLut: true,
			stages: { bloom: null },
			params: { balance: new Vector3( .99, 1.05, 1.19 ), photoSaturation: .86, photoContrast: .87, clarity: .045, grain: .007, vignette: .05,
				bloom: 0, sharpen: .22, aoStrength: .76 },
		},
	} );
	await renderer.init( { signal } );
	const [ ctx, gi ] = await Promise.all( [
		makeTerrace( renderer, signal ),
		loadBakedGI( renderer, { manifestUrl: './gi/manifest.json', required: true },
			{ signal, initialTime: defaultTime, initialSunDir: daylight( defaultTime ) } ),
	] );
	[ ctx.stones ] = await Promise.all( [ addStones( ctx ), addForest( ctx ), addWood( ctx ) ] );
	ctx.withies = addWithies( ctx );
	ctx.build();
	ctx.water = await addWeather( ctx );
	renderer.post.haze.density.value = 11;
	renderer.post.haze.shafts.value = 0;
	const fields = renderer.frameBlock.fields;
	fields.windSpeed.value = 2.8;
	fields.windDir.value.set( Math.cos( .559 ), Math.sin( .559 ) );
	ctx.setTime = minutes => {

		const dir = daylight( minutes );
		renderer.setSunDirection( dir );
		gi.setTime( minutes, dir );

	};
	const controls = walk( ctx );
	await renderer.precompile( { signal } );
	renderer.render( 0 );
	return { ...ctx, ...controls };

}
