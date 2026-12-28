import { fileURLToPath } from 'node:url';
import { sharedAssetRoot } from '@aezakmi/library/authoring';
import { runMeasurement } from '@aezakmi/baker/video';
import { checkStressViews } from '../scenes/shared/SceneBudget.js';
import { compileBrowserModule } from './compile-browser.js';

const coverage = [];
for ( const [ width, height ] of [ [ 1920, 1080 ], [ 720, 1280 ], [ 2560, 1080 ], [ 3840, 1080 ] ] ) {

	const { rows, fitted } = await runMeasurement( {
		width, height, shared: fileURLToPath( sharedAssetRoot ),
		output: fileURLToPath( new URL( '../scenes/thaw/public/', import.meta.url ) ),
		compile: outDir => compileBrowserModule( 'scenes/thaw/bake/budget.js', outDir, 'measure.js' ),
	} );
	checkStressViews( rows, 391 + 7 * 6 * 18 + 5 * 12 );
	coverage.push( fitted );
	const busiest = rows.reduce( ( a, b ) => a.all > b.all ? a : b );
	const peak = rows.reduce( ( a, b ) => a.main > b.main ? a : b );
	// The heaviest reflection and the busiest total frame can occur at different poses.
	const passPeaks = Object.fromEntries( [ 'shadows', 'reflection', 'refraction', 'all' ].map( pass =>
		[ pass, Math.max( ...rows.map( row => row[ pass ] ) ) ] ) );
	console.log( width + '×' + height, rows.length, 'views', {
		average: Math.round( rows.reduce( ( total, row ) => total + row.main, 0 ) / rows.length ),
		opening: rows[ 0 ].main,
		walk: Math.max( ...rows.filter( r => r.view.startsWith( 'walk-' ) ).map( r => r.main ) ),
		hut: Math.max( ...rows.filter( r => r.view.startsWith( 'hut/' ) ).map( r => r.main ) ),
		peak: peak.main, view: peak.view, passPeaks, busiest,
		fittedMainPeak: fitted.main, fittedReflectionPeak: fitted.reflection,
		walkFadeFrames: fitted.walkFadeFrames, walkFadePeak: fitted.walkFadePeak,
	} );
	if ( peak.main > 1_000_000 ) console.warn( 'Main view exceeds 1M by', peak.main - 1_000_000, 'triangles at', peak.view );

}

// Projection and reflection resolution affect where the fitted level begins.
for ( const view of [ 'main', 'reflection' ] ) for ( const group of [ 'trees', 'shrubs' ] ) {

	if ( ! coverage.some( fitted => fitted[ view ][ group ] > 0 ) ) throw Error( 'No fitted ' + group + ' in ' + view );

}
if ( ! coverage.some( fitted => fitted.walkFadeFrames > 0 ) ) throw Error( 'No mesh-to-impostor fades on the continuous walk' );
