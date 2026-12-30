-- Lux4Pets: jednou spustit v Supabase → SQL Editor.
-- Dovolí přihlášenému zákazníkovi smazat jen svůj vlastní účet (tlačítko na stránce Účet).
create or replace function public.smaz_muj_ucet()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke execute on function public.smaz_muj_ucet() from public, anon;
grant execute on function public.smaz_muj_ucet() to authenticated;
