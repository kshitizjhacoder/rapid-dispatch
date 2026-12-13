-- 004: users
-- Both normal users and admins. Signup always creates role 'user'; admins are seeded.

CREATE TYPE user_role AS ENUM ('user', 'admin');

CREATE TABLE users (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name              text NOT NULL CHECK (length(name) BETWEEN 2 AND 100),
  email             text NOT NULL CHECK (position('@' IN email) > 1),
  -- stored normalised as +91 followed by a 10-digit Indian mobile number
  phone             text NOT NULL CHECK (phone ~ '^\+91[6-9][0-9]{9}$'),
  address           text NOT NULL CHECK (length(address) BETWEEN 3 AND 300),
  location_id       integer NOT NULL REFERENCES locations(id),
  role              user_role NOT NULL DEFAULT 'user',
  phone_verified_at timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

-- case-insensitive unique email
CREATE UNIQUE INDEX users_email_uq ON users (lower(email));
CREATE UNIQUE INDEX users_phone_uq ON users (phone);

CREATE TRIGGER users_set_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
