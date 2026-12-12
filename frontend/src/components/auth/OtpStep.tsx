import { useState, type FormEvent } from 'react';
import { Alert, Button } from '@/components/ui';
import { formatPhone, mmss } from '@/helpers/format';
import { useCountdown } from '@/hooks/useCountdown';
import type { useOtpVerification } from '@/hooks/useOtpVerification';
import type { OtpChallenge } from '@/types';
import { errorCode, errorMessage } from '@/utils/errors';
import { OtpInput } from './OtpInput';

interface OtpStepProps {
  challenge: OtpChallenge;
  otp: ReturnType<typeof useOtpVerification>;
  onChangeNumber: () => void;
}

const OTP_LENGTH = 6;

export function OtpStep({ challenge, otp, onChangeNumber }: OtpStepProps) {
  const [code, setCode] = useState('');
  const expiresIn = useCountdown(otp.expiresAt);
  const resendIn = useCountdown(otp.resendAt);

  const verifyError = otp.verify.error;
  // After a lockout or expiry the only way forward is a new code.
  const needsNewCode = ['OTP_LOCKED', 'OTP_EXPIRED', 'OTP_NOT_FOUND'].includes(errorCode(verifyError) ?? '') || expiresIn === 0;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (code.length === OTP_LENGTH) otp.verify.mutate({ phone: challenge.phone, code });
  };

  const resend = () => {
    setCode('');
    otp.resend.mutate(challenge.phone);
  };

  return (
    <form onSubmit={submit} noValidate>
      <p className="mb-3 text-[13px] text-muted">
        We sent a 6-digit code to <b className="text-ink">{formatPhone(challenge.phone)}</b>.{' '}
        <button type="button" onClick={onChangeNumber} className="font-semibold text-fleet-available hover:underline">
          Change number
        </button>
      </p>

      {challenge.devOtp && (
        <div className="mb-3.5 rounded-[9px] bg-amber-soft px-3 py-2 text-xs text-amber">
          <b>Test mode.</b> No SMS is sent; your code is <b className="font-display text-sm tracking-widest">{challenge.devOtp}</b>.
        </div>
      )}

      <div className="mb-1 text-xs font-semibold">Enter the code</div>
      <OtpInput value={code} onChange={setCode} invalid={Boolean(verifyError)} autoFocus disabled={otp.verify.isPending} />
      <p className="mt-1.5 text-xs text-muted" aria-live="polite">
        {expiresIn > 0 ? `Code expires in ${mmss(expiresIn)}` : 'This code has expired.'}
        {' · '}
        {resendIn > 0 ? (
          `Resend in ${resendIn} s`
        ) : (
          <button type="button" onClick={resend} disabled={otp.resend.isPending} className="font-semibold text-fleet-available hover:underline">
            Send a new code
          </button>
        )}
      </p>

      {verifyError && <Alert tone="error">{errorMessage(verifyError)}</Alert>}
      {otp.resend.error && <Alert tone="error">{errorMessage(otp.resend.error)}</Alert>}
      {otp.resend.isSuccess && !verifyError && <Alert tone="success">A new code is on its way.</Alert>}

      <Button
        type="submit"
        variant="primary"
        size="lg"
        block
        className="mt-3"
        loading={otp.verify.isPending}
        disabled={code.length !== OTP_LENGTH || needsNewCode}
      >
        Verify and continue
      </Button>
    </form>
  );
}
