import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { OtpStep } from '@/components/auth/OtpStep';
import { Alert, Button, TextField } from '@/components/ui';
import { ROUTES } from '@/constants/routes';
import { normalizeIndianPhone } from '@/helpers/phone';
import { useOtpVerification } from '@/hooks/useOtpVerification';
import { usePostLoginRedirect } from '@/hooks/usePostLoginRedirect';
import { AuthLayout } from '@/layout/AuthLayout';
import { authService } from '@/services/auth.service';
import { errorCode, errorMessage } from '@/utils/errors';

export default function LoginPage() {
  const [phoneInput, setPhoneInput] = useState('');
  const [phoneError, setPhoneError] = useState<string>();
  const otp = useOtpVerification(usePostLoginRedirect());

  const request = useMutation({
    mutationFn: authService.requestLoginOtp,
    onSuccess: ({ otp: challenge }) => otp.setChallenge(challenge),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const phone = normalizeIndianPhone(phoneInput);
    if (!phone) return setPhoneError('Enter a valid 10-digit Indian mobile number');
    setPhoneError(undefined);
    request.mutate(phone);
  };

  return (
    <AuthLayout title="Welcome back" mode="login">
      {otp.challenge ? (
        <OtpStep
          challenge={otp.challenge}
          otp={otp}
          onChangeNumber={() => {
            otp.setChallenge(null);
            otp.verify.reset();
            request.reset();
          }}
        />
      ) : (
        <form onSubmit={submit} noValidate>
          <TextField
            label="Mobile number"
            inputMode="tel"
            autoComplete="tel"
            placeholder="98765 43210"
            value={phoneInput}
            onChange={(e) => setPhoneInput(e.target.value)}
            error={phoneError}
            autoFocus
          />
          {request.error && (
            <Alert tone="error">
              {errorMessage(request.error)}
              {errorCode(request.error) === 'USER_NOT_FOUND' && (
                <>
                  {' '}
                  <Link to={ROUTES.signup} className="font-semibold underline">
                    Create an account
                  </Link>
                </>
              )}
            </Alert>
          )}
          <Button type="submit" variant="dark" size="lg" block loading={request.isPending}>
            Send code
          </Button>
          <p className="mt-3 text-xs text-muted">We text a one-time code to sign you in. No password needed.</p>
        </form>
      )}
    </AuthLayout>
  );
}
