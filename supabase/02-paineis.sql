-- =====================================================================
-- 02 · Ajustes para os painéis (recepção e dentistas)
--
--   1. observacao: um campo de anotação em cada consulta
--      (ex.: "vem com a mãe", "remarcou por telefone").
--   2. bloqueios: a equipe toda pode VER os bloqueios (o dentista vê os
--      feriados da clínica). Mudar continua como antes: recepção muda
--      todos; cada dentista muda só os seus.
--   3. quando_mudou: guarda quando cada consulta foi alterada pela
--      última vez (o painel usa para avisar das novidades).
--
-- Rode uma vez no SQL Editor (pode rodar de novo sem problema).
-- =====================================================================

begin;

-- 1. anotação
alter table public.agendamentos add column if not exists observacao text;
alter table public.agendamentos drop constraint if exists agendamentos_observacao_ok;
alter table public.agendamentos add constraint agendamentos_observacao_ok
  check (observacao is null or length(observacao) <= 300);

-- 2. a equipe vê todos os bloqueios
drop policy if exists "equipe ve bloqueios" on public.bloqueios;
create policy "equipe ve bloqueios" on public.bloqueios for select to authenticated
  using ((select public.meu_papel()) is not null);

-- 3. última alteração
alter table public.agendamentos add column if not exists quando_mudou timestamptz not null default now();

create or replace function public.marcar_mudanca()
returns trigger language plpgsql as $$
begin
  new.quando_mudou := now();
  return new;
end
$$;
revoke execute on function public.marcar_mudanca() from public, anon, authenticated;

drop trigger if exists c_quando_mudou on public.agendamentos;
create trigger c_quando_mudou
  before update on public.agendamentos
  for each row execute function public.marcar_mudanca();

-- deixa rápida a busca da agenda de um dia
create index if not exists agendamentos_dia_idx on public.agendamentos (data, dentista_id);

commit;

notify pgrst, 'reload schema';

select 'pronto: ajustes dos painéis aplicados' as resultado;
