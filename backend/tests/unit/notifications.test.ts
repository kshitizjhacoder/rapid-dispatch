import { describe, expect, it } from 'vitest';
import { createNotificationHandler, notificationText } from '../../src/consumer/notificationHandler';
import { bookingEventSchema } from '../../src/queue';
import { assignedEvent, completedEvent } from '../helpers/events';
import { FakeSmsSender } from '../helpers/testApp';

describe('notificationText', () => {
  it('assigned: vehicle, driver and ETA', () => {
    expect(notificationText(assignedEvent())).toBe(
      'RapidDispatch: ambulance TS09EA1041 (ALS) is on the way for Asha Rao. Driver Anil Kumar, +918000000041. ETA about 7 min.',
    );
  });

  it('assigned without an ETA leaves it out', () => {
    expect(notificationText(assignedEvent({ etaMinutes: null }))).not.toContain('ETA');
  });

  it('completed: reached the hospital', () => {
    expect(notificationText(completedEvent())).toBe(
      'RapidDispatch: Asha Rao has reached CareWell Hospital. Wishing a speedy recovery.',
    );
  });
});

describe('createNotificationHandler', () => {
  it('texts the patient phone', async () => {
    const sms = new FakeSmsSender();
    await createNotificationHandler(sms)(assignedEvent());
    expect(sms.sent).toEqual([{ phone: '+919876543200', text: notificationText(assignedEvent()) }]);
  });
});

describe('bookingEventSchema', () => {
  it('accepts both event types', () => {
    expect(bookingEventSchema.parse(assignedEvent())).toEqual(assignedEvent());
    expect(bookingEventSchema.parse(completedEvent())).toEqual(completedEvent());
  });

  it('rejects unknown types and missing fields', () => {
    expect(bookingEventSchema.safeParse({ ...completedEvent(), type: 'booking.lost' }).success).toBe(false);
    const { vehicleNumber: _omit, ...withoutVehicle } = assignedEvent();
    expect(bookingEventSchema.safeParse(withoutVehicle).success).toBe(false);
  });
});
