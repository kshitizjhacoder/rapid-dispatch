/** Base URL of the RapidDispatch API. */
export const API_URL: string = import.meta.env.VITE_API_URL ?? 'http://localhost:4000';

/** How often live screens (dispatch board, booking tracker) refetch. */
export const POLL_INTERVAL_MS = 3000;

/** Rows per page in history tables. */
export const HISTORY_PAGE_SIZE = 10;

/** Map centre: the seed's service area. */
export const MAP_CENTER: [number, number] = [17.42, 78.46];
export const MAP_ZOOM = 11;

/**
 * Map background tiles. Default: Esri World Street Map, which works without an API key.
 * (tile.openstreetmap.org blocks app traffic and CARTO now asks for a key.)
 * Override with VITE_MAP_TILE_URL / VITE_MAP_ATTRIBUTION, e.g. for a keyed provider.
 */
export const MAP_TILE_URL: string =
  import.meta.env.VITE_MAP_TILE_URL ??
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}';
export const MAP_ATTRIBUTION: string =
  import.meta.env.VITE_MAP_ATTRIBUTION ??
  'Tiles &copy; Esri &mdash; Esri, HERE, Garmin, &copy; OpenStreetMap contributors, and the GIS user community';
