alter table public.profile_password_history
  add column if not exists password_type text not null default 'legacy'
  check (password_type in ('legacy', 'user_selected'));
