import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { authService } from '@/services/auth.service';
import { useAuthStore } from '@/stores/auth.store';
import type { AuthSession, OtpChallenge } from '@/types';

/** Holds the current OTP challenge, verifies codes and resends. */
export function useOtpVerification(onSignedIn: (session: AuthSession) => void) {
  const setSession = useAuthStore((s) => s.setSession);
  const [challenge, setChallengeState] = useState<OtpChallenge | null>(null);
  const [sentAt, setSentAt] = useState<number | null>(null);

  const setChallenge = (next: OtpChallenge | null) => {
    setChallengeState(next);
    setSentAt(next ? Date.now() : null);
  };

  const verify = useMutation({
    mutationFn: ({ phone, code }: { phone: string; code: string }) => authService.verifyOtp(phone, code),
    onSuccess: (session) => {
      setSession(session);
      onSignedIn(session);
    },
  });

  const resend = useMutation({
    mutationFn: (phone: string) => authService.requestLoginOtp(phone),
    onSuccess: ({ otp }) => {
      verify.reset();
      setChallenge(otp);
    },
  });

  return {
    challenge,
    setChallenge,
    expiresAt: challenge && sentAt ? sentAt + challenge.expiresInSeconds * 1000 : null,
    resendAt: challenge && sentAt ? sentAt + challenge.resendAfterSeconds * 1000 : null,
    verify,
    resend,
  };
}
