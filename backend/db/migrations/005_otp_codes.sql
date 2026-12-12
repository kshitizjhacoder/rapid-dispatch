-- 005: otp_codes
-- One-time codes for signup and login. Only a hash of the code is stored.
-- Rules enforced in the service: 5 min expiry, single use, max 5 attempts,
-- 1 code per phone per 60 s.

CREATE TYPE otp_purpose AS ENUM ('signup', 'login');

CREATE TABLE otp_codes (
  id          bigserial PRIMARY KEY,
  phone       text NOT NULL,
  purpose     otp_purpose NOT NULL,
  code_hash   text NOT NULL,
  expires_at  timestamptz NOT NULL,
  attempts    smallint NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  consumed_at timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now(),
  CHECK (expires_at > created_at)
);

-- "latest code for this phone" lookups and resend rate limiting
CREATE INDEX otp_codes_phone_recent_idx ON otp_codes (phone, created_at DESC);
