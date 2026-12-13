/** Row of `vehicle_drivers`: who drives which vehicle. unassignedAt = null means current. */
export interface VehicleDriver {
  id: string;
  vehicleId: string;
  driverId: string;
  assignedAt: Date;
  unassignedAt: Date | null;
}
