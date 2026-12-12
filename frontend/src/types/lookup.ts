/** A preset pickup area. */
export interface Location {
  id: number;
  name: string;
  address: string;
  lat: number;
  lng: number;
}

export interface Hospital {
  id: number;
  name: string;
  address: string;
  lat: number;
  lng: number;
}

export interface LatLng {
  lat: number;
  lng: number;
}
