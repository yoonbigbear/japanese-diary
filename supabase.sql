create table public.diary_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  title text not null default '' check (char_length(title) <= 120),
  body text not null check (char_length(btrim(body)) between 1 and 20000),
  created_at timestamptz not null default now()
);

create index diary_entries_user_date_idx on public.diary_entries (user_id, date desc);

alter table public.diary_entries add column if not exists translation text not null default '';

alter table public.diary_entries enable row level security;
revoke all on public.diary_entries from anon, authenticated;
grant select, insert, update, delete on public.diary_entries to authenticated;

create policy "Account owns entry" on public.diary_entries
for all to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);
