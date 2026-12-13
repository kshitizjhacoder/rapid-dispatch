import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { OtpStep } from '@/components/auth/OtpStep';
import { Alert, Button, SelectField, TextField } from '@/components/ui';
import { ROUTES } from '@/constants/routes';
import { normalizeIndianPhone } from '@/helpers/phone';
import { useLocations } from '@/hooks/useLookups';
import { useOtpVerification } from '@/hooks/useOtpVerification';
import { usePostLoginRedirect } from '@/hooks/usePostLoginRedirect';
import { AuthLayout } from '@/layout/AuthLayout';
import { authService } from '@/services/auth.service';
import type { SignupInput } from '@/types';
import { errorCode, errorMessage, fieldErrors } from '@/utils/errors';

interface FormState {
  name: string;
  email: string;
  phone: string;
  address: string;
  locationId: string;
}

const EMPTY: FormState = { name: '', email: '', phone: '', address: '', locationId: '' };

function validate(form: FormState): { input?: SignupInput; errors: Partial<Record<keyof FormState, string>> } {
  const errors: Partial<Record<keyof FormState, string>> = {};
  const phone = normalizeIndianPhone(form.phone);
  if (form.name.trim().length < 2) errors.name = 'Name must be at least 2 characters';
  if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) errors.email = 'Enter a valid email address';
  if (!phone) errors.phone = 'Enter a valid 10-digit Indian mobile number';
  if (form.address.trim().length < 3) errors.address = 'Address must be at least 3 characters';
  if (!form.locationId) errors.locationId = 'Select the area you live in';
  if (Object.keys(errors).length) return { errors };
  return {
    errors,
    input: {
      name: form.name.trim(),
      email: form.email.trim(),
      phone: phone!,
      address: form.address.trim(),
      locationId: Number(form.locationId),
    },
  };
}

export default function SignupPage() {
  const [form, setForm] = useState<FormState>(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({});
  const locations = useLocations();
  const otp = useOtpVerification(usePostLoginRedirect());

  const signup = useMutation({
    mutationFn: authService.signup,
    onSuccess: ({ otp: challenge }) => otp.setChallenge(challenge),
    onError: (err) => setErrors(fieldErrors(err)),
  });

  const set = (key: keyof FormState) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const result = validate(form);
    setErrors(result.errors);
    if (result.input) signup.mutate(result.input);
  };

  if (otp.challenge) {
    return (
      <AuthLayout title="Verify your number" mode="signup">
        <OtpStep challenge={otp.challenge} otp={otp} onChangeNumber={() => otp.setChallenge(null)} />
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Create your account" mode="signup">
      <form onSubmit={submit} noValidate>
        <TextField label="Full name" autoComplete="name" value={form.name} onChange={set('name')} error={errors.name} autoFocus />
        <TextField label="Email" type="email" autoComplete="email" value={form.email} onChange={set('email')} error={errors.email} />
        <TextField
          label="Mobile number"
          inputMode="tel"
          autoComplete="tel"
          placeholder="98765 43210"
          value={form.phone}
          onChange={set('phone')}
          error={errors.phone}
          hint="We text a code to this number to sign you in."
        />
        <TextField
          label="Address"
          autoComplete="street-address"
          value={form.address}
          onChange={set('address')}
          error={errors.address}
        />
        <SelectField
          label="Area"
          value={form.locationId}
          onChange={set('locationId')}
          error={errors.locationId ?? (locations.isError ? 'Could not load areas. Refresh to try again.' : undefined)}
          disabled={!locations.data}
        >
          <option value="">{locations.isLoading ? 'Loading areas…' : 'Choose your area'}</option>
          {locations.data?.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </SelectField>

        {signup.error && (
          <Alert tone="error">
            {errorMessage(signup.error)}
            {errorCode(signup.error) === 'USER_ALREADY_EXISTS' && (
              <>
                {' '}
                <Link to={ROUTES.login} className="font-semibold underline">
                  Sign in
                </Link>
              </>
            )}
          </Alert>
        )}

        <Button type="submit" variant="primary" size="lg" block loading={signup.isPending}>
          Create account and send code
        </Button>
      </form>
    </AuthLayout>
  );
}
