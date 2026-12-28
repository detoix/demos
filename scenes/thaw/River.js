export const RIVER_ASSET = 'river.aezp';

// A strip in along/across metres. One texel represents 6.25 cm in both axes.
export const channel = { width: 2048, height: 192, start: -64, near: 14, density: 16 };
export const gravelSize = 512;

const depth = .64;
export const river = {
	surfaceY: 0, groundY: .64, depth,
	compiledProfile: { fftSize: 128, depth, horizontal: .22, vertical: 1.5 },
	// Enclose both ends of the oblique channel, including the cut-bank bends.
	bounds: { x0: -148, z0: -117, x1: 166, z1: 84 },
	waves: {
		// One short ripple band. With the FFT's positive phase, crests
		// travel towards decreasing s, along the same axis as the foam.
		cascades: 1, sizes: [ 3.8 ], amplitude: .93, slopeScale: .7, choppiness: .36,
		local: { scale: 1.24, windDirection: 32, windSpeed: 2.8, fetch: 2, spreadBlend: .36, swell: 0,
			peakEnhancement: 1.2, shortWavesFade: .009 },
		swell: { scale: 0 },
	},
};
