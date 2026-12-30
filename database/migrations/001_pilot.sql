begin;
create schema if not exists khelsetu;
revoke all on schema khelsetu from public;
create table if not exists khelsetu.profiles (
  id uuid primary key default gen_random_uuid(),
  role text not null check (role in ('coach','athlete')),
  name text not null,
  location text not null default '',
  languages text not null default '',
  fee integer not null default 0 check (fee >= 0)
);
create table if not exists khelsetu.accounts (
  user_id uuid primary key references khelsetu.profiles on delete cascade,
  email text unique not null check (email = lower(email)),
  password_hash text not null,
  salt text not null
);
create table if not exists khelsetu.sessions (
  token_hash text primary key,
  user_id uuid not null references khelsetu.accounts on delete cascade,
  expires_at timestamptz not null default now() + interval '24 hours'
);
create index if not exists session_expiry on khelsetu.sessions(expires_at);
create table if not exists khelsetu.books (
  owner uuid primary key references khelsetu.profiles on delete cascade,
  revision bigint not null default 0,
  book jsonb not null
);
create index if not exists assigned_reviews on khelsetu.books using gin (book jsonb_path_ops);
commit;
