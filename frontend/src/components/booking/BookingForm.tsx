import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Alert, Button, SelectField, TextField } from '@/components/ui';
import { formatPhone } from '@/helpers/format';
import { nearest } from '@/helpers/geo';
import { normalizeIndianPhone } from '@/helpers/phone';
import { useCreateBooking } from '@/hooks/useBookings';
import { useHospitals, useLocations } from '@/hooks/useLookups';
import { useAuthStore } from '@/stores/auth.store';
import type { Booking, BookingPriority } from '@/types';
import { errorMessage, fieldErrors } from '@/utils/errors';
import { AreaPicker } from './AreaPicker';
import { PriorityPicker } from './PriorityPicker';

type Errors = Partial<Record<'patientName' | 'patientPhone' | 'pickup' | 'hospitalId', string>>;

export function BookingForm({ onCreated }: { onCreated: (booking: Booking) => void }) {
  const user = useAuthStore((s) => s.user);
  const locations = useLocations();
  const hospitals = useHospitals();
  const create = useCreateBooking();

  const [patientName, setPatientName] = useState(user?.name ?? '');
  const [patientPhone, setPatientPhone] = useState(user ? formatPhone(user.phone) : '');
  const [areaId, setAreaId] = useState<number | null>(user?.locationId ?? null);
  const [hospitalId, setHospitalId] = useState<number | null>(null);
  const [hospitalTouched, setHospitalTouched] = useState(false);
  const [priority, setPriority] = useState<BookingPriority>('urgent');
  const [errors, setErrors] = useState<Errors>({});

  const area = useMemo(() => locations.data?.find((l) => l.id === areaId), [locations.data, areaId]);

  // Suggest the nearest hospital to the pickup area until the user picks one themselves.
  useEffect(() => {
    if (hospitalTouched || !area || !hospitals.data) return;
    setHospitalId(nearest(area, hospitals.data)?.id ?? null);
  }, [area, hospitals.data, hospitalTouched]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const phone = normalizeIndianPhone(patientPhone);
    const next: Errors = {};
    if (patientName.trim().length < 2) next.patientName = 'Name must be at least 2 characters';
    if (!phone) next.patientPhone = 'Enter a valid 10-digit Indian mobile number';
    if (!areaId) next.pickup = 'Choose the pickup area';
    if (!hospitalId) next.hospitalId = 'Choose a hospital';
    setErrors(next);
    if (Object.keys(next).length) return;

    create.mutate(
      { patientName: patientName.trim(), patientPhone: phone!, pickup: { locationId: areaId! }, hospitalId: hospitalId!, priority },
      {
        onSuccess: onCreated,
        onError: (err) => {
          const fields = fieldErrors(err);
          setErrors({
            patientName: fields.patientName,
            patientPhone: fields.patientPhone,
            pickup: fields['pickup.locationId'] ?? fields.pickup,
            hospitalId: fields.hospitalId,
          });
        },
      },
    );
  };

  const lookupError = locations.isError || hospitals.isError;

  return (
    <form onSubmit={submit} noValidate>
      <div className="grid gap-x-3 sm:grid-cols-2">
        <TextField label="Patient name" autoComplete="name" value={patientName} onChange={(e) => setPatientName(e.target.value)} error={errors.patientName} />
        <TextField
          label="Patient phone"
          inputMode="tel"
          value={patientPhone}
          onChange={(e) => setPatientPhone(e.target.value)}
          error={errors.patientPhone}
          hint="The driver calls this number"
        />
      </div>

      {locations.data ? (
        <AreaPicker locations={locations.data} value={areaId} onChange={setAreaId} error={errors.pickup} />
      ) : (
        <p className="mb-3.5 text-xs text-muted">{locations.isError ? '' : 'Loading pickup areas…'}</p>
      )}

      <SelectField
        label="Hospital"
        value={hospitalId ?? ''}
        onChange={(e) => {
          setHospitalTouched(true);
          setHospitalId(e.target.value ? Number(e.target.value) : null);
        }}
        error={errors.hospitalId}
        hint={!hospitalTouched && hospitalId ? 'Nearest to the pickup area' : undefined}
        disabled={!hospitals.data}
      >
        <option value="">{hospitals.isLoading ? 'Loading hospitals…' : 'Choose a hospital'}</option>
        {hospitals.data?.map((h) => (
          <option key={h.id} value={h.id}>
            {h.name}, {h.address}
          </option>
        ))}
      </SelectField>

      <PriorityPicker value={priority} onChange={setPriority} />

      {lookupError && <Alert tone="error">Could not load areas or hospitals. Refresh the page to try again.</Alert>}
      {create.error && <Alert tone="error">{errorMessage(create.error)}</Alert>}

      <Button type="submit" variant="primary" size="lg" block loading={create.isPending} disabled={lookupError}>
        Request ambulance
      </Button>
    </form>
  );
}
