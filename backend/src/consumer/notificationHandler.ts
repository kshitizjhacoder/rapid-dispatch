import type { BookingEvent, EventHandler } from '../queue';
import type { SmsSender } from '../services/sms';

/** The SMS a patient gets for each event. */
export function notificationText(event: BookingEvent): string {
  switch (event.type) {
    case 'booking.assigned': {
      const eta = event.etaMinutes === null ? '' : ` ETA about ${event.etaMinutes} min.`;
      return (
        `RapidDispatch: ambulance ${event.vehicleNumber} (${event.vehicleType}) is on the way for ${event.patientName}.` +
        ` Driver ${event.driverName}, ${event.driverPhone}.${eta}`
      );
    }
    case 'booking.completed':
      return `RapidDispatch: ${event.patientName} has reached ${event.hospitalName}. Wishing a speedy recovery.`;
  }
}

/** Consumer: turns each booking event into an SMS to the patient. */
export function createNotificationHandler(sms: SmsSender): EventHandler {
  return async (event) => {
    await sms.send(event.patientPhone, notificationText(event));
  };
}
