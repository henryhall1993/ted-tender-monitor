-- Step 2: run AFTER the pull request is merged and the live site has updated.
-- Until then, the old live sign-up page still writes to the database from the
-- browser and would stop working.
--
-- Turns on row-level security for manufacturers and removes every existing
-- policy, so the browser (publishable key) can no longer read or write
-- profiles. The website's server uses the secret key, which is not affected.

alter table public.manufacturers enable row level security;

do $$
declare p record;
begin
  for p in
    select policyname, tablename from pg_policies
    where schemaname = 'public' and tablename in ('manufacturers', 'distributors')
  loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

-- Check: this should return no rows.
select tablename, policyname from pg_policies
where schemaname = 'public' and tablename in ('manufacturers', 'distributors');
