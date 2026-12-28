import { files } from '../bake/assets.js';

// The standalone build embeds the same three files as data URLs.
export const assets = import.meta.env.NEON_CITY_ASSETS ?? files;
