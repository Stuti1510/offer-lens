CREATE TABLE users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email         text UNIQUE,
  password_hash text,
  is_guest      boolean NOT NULL DEFAULT false,
  created_at    timestamptz NOT NULL DEFAULT now(),
  CHECK (is_guest OR (email IS NOT NULL AND password_hash IS NOT NULL))
);

-- Only a hash of the session token is stored, so a leaked database can't be used to sign in.
CREATE TABLE sessions (
  token_hash bytea PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_user ON sessions(user_id);

CREATE TABLE postings (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  raw_text   text NOT NULL,
  company    text NOT NULL DEFAULT '',
  role       text NOT NULL DEFAULT '',
  location   text NOT NULL DEFAULT '',
  work_mode  text NOT NULL DEFAULT 'unclear' CHECK (work_mode IN ('remote','hybrid','onsite','unclear')),
  duration   text NOT NULL DEFAULT '',
  deadline   date,
  pay_type   text NOT NULL DEFAULT 'unclear' CHECK (pay_type IN ('fixed','incentive','mixed','unpaid','unclear')),
  pay_text   text NOT NULL DEFAULT '',
  skills     text[] NOT NULL DEFAULT '{}',
  highlights jsonb NOT NULL DEFAULT '[]',
  questions  jsonb NOT NULL DEFAULT '[]',
  read_by    text NOT NULL DEFAULT 'rules' CHECK (read_by IN ('claude','rules')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, user_id)
);
CREATE INDEX postings_user ON postings(user_id);

-- The two-column foreign keys make it impossible to attach a row to someone else's data,
-- even if a query in the API forgets to check.
CREATE TABLE applications (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  posting_id uuid NOT NULL UNIQUE,
  status     text NOT NULL DEFAULT 'saved' CHECK (status IN ('saved','applied','interview','offer')),
  position   integer NOT NULL DEFAULT 0,
  notes      text NOT NULL DEFAULT '',
  applied_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, user_id),
  FOREIGN KEY (posting_id, user_id) REFERENCES postings(id, user_id) ON DELETE CASCADE
);
CREATE INDEX applications_board ON applications(user_id, status, position);

CREATE TABLE reminders (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        uuid NOT NULL,
  application_id uuid NOT NULL,
  title          text NOT NULL,
  due_on         date NOT NULL,
  done           boolean NOT NULL DEFAULT false,
  created_at     timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (application_id, user_id) REFERENCES applications(id, user_id) ON DELETE CASCADE
);
CREATE INDEX reminders_due ON reminders(user_id, done, due_on);
