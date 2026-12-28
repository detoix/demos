import { createDaylightArc } from '../shared/DaylightArc.js';

// Anchor the winter afternoon to one probe sample. Azimuth is in river scene coordinates.
export const { time: defaultTime, angles: sunAnglesAt, daylightTimes, daylight } = createDaylightArc( 13, 88, -92 );
