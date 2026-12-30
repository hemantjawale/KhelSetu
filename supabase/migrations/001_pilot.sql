-- Service-only tables. Profiles are provisioned by the project administrator.
create table public.profiles (
 id uuid primary key references auth.users on delete cascade,
 role text not null check (role in ('coach','athlete')),
 name text not null,
 location text not null default '',
 languages text not null default '',
 fee integer not null default 0 check (fee>=0)
);
create table public.books (
 owner uuid primary key references public.profiles on delete cascade,
 revision bigint not null default 0,
 book jsonb not null
);
create index assigned_reviews on public.books using gin (book jsonb_path_ops);
alter table public.profiles enable row level security;
alter table public.books enable row level security;
revoke all on public.profiles, public.books from anon, authenticated;
grant select,insert,update,delete on public.profiles, public.books to service_role;
