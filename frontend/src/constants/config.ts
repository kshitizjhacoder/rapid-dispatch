/** Base URL of the RapidDispatch API. */
export const API_URL: string = import.meta.env.VITE_API_URL ?? 'http://localhost:4000';

/** How often live screens (dispatch board, booking tracker) refetch. */
export const POLL_INTERVAL_MS = 3000;

/** Rows per page in history tables. */
export const HISTORY_PAGE_SIZE = 10;

/** Map centre: the seed's service area. */
export const MAP_CENTER: [number, number] = [17.42, 78.46];
export const MAP_ZOOM = 11;
