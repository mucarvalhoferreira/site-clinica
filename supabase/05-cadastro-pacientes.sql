-- =====================================================================
-- 05 · Cadastro de pacientes (botão "Pacientes" nos painéis)
--
--   Cria a ficha de cada paciente, com dados que a equipe pode editar:
--   nascimento, e-mail, alergias / saúde, medicamentos e observações.
--   O paciente é reconhecido pelo TELEFONE (os 10 últimos dígitos),
--   igual à aba "Ficha do paciente" (SQL 04).
--
--   Quem vê o quê:
--     - recepção: todos os pacientes, pode editar qualquer ficha;
--     - dentista: os pacientes que têm (ou tiveram) consulta com ele,
--       e pode editar a ficha deles.
--   O site (pacientes marcando pela internet) não vê nada disso.
--
-- Rode uma vez no SQL Editor do Supabase (pode rodar de novo sem problema).
-- =====================================================================

begin;

-- chave do paciente: só os números do telefone, 10 últimos dígitos
create or replace function public.chave_telefone(p text)
returns text language sql immutable as $$
  select right(regexp_replace(coalesce(p, ''), '\D', '', 'g'), 10)
$$;

create table if not exists public.pacientes (
  chave          text primary key check (chave ~ '^\d{10}$'),
  nome           text not null check (length(trim(nome)) between 2 and 80),
  telefone       text not null check (length(telefone) between 8 and 20),
  nascimento     date,
  email          text check (email is null or length(email) <= 120),
  saude          text check (saude is null or length(saude) <= 1000),        -- alergias, doenças, cuidados
  medicamentos   text check (medicamentos is null or length(medicamentos) <= 1000),
  observacoes    text check (observacoes is null or length(observacoes) <= 3000),
  atualizado_em  timestamptz not null default now(),
  atualizado_por text
);

alter table public.pacientes enable row level security;

-- o paciente (pela chave) tem ou teve consulta com o dentista logado?
create or replace function public.paciente_e_meu(p_chave text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.agendamentos a
    where a.dentista_id = public.meu_dentista_id()
      and public.chave_telefone(a.paciente_telefone) = p_chave
  )
$$;

drop policy if exists "equipe ve pacientes" on public.pacientes;
create policy "equipe ve pacientes" on public.pacientes for select to authenticated
  using ((select public.meu_papel()) = 'recepcao' or public.paciente_e_meu(chave));

drop policy if exists "equipe cria pacientes" on public.pacientes;
create policy "equipe cria pacientes" on public.pacientes for insert to authenticated
  with check ((select public.meu_papel()) = 'recepcao' or public.paciente_e_meu(chave));

drop policy if exists "equipe edita pacientes" on public.pacientes;
create policy "equipe edita pacientes" on public.pacientes for update to authenticated
  using ((select public.meu_papel()) = 'recepcao' or public.paciente_e_meu(chave))
  with check ((select public.meu_papel()) = 'recepcao' or public.paciente_e_meu(chave));

revoke all on public.pacientes from anon;
grant select, insert, update on public.pacientes to authenticated;

-- guarda quem mexeu e quando
create or replace function public.marcar_paciente()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.chave := public.chave_telefone(new.telefone);
  new.atualizado_em := now();
  new.atualizado_por := (select u.nome from public.usuarios u where u.id = auth.uid());
  return new;
end
$$;
drop trigger if exists c_marcar_paciente on public.pacientes;
create trigger c_marcar_paciente before insert or update on public.pacientes
  for each row execute function public.marcar_paciente();

-- lista de pacientes para a tela "Pacientes": junta quem tem ficha e quem só tem consulta
create or replace function public.lista_pacientes(p_busca text default null)
returns table (chave text, nome text, telefone text, consultas int, atendidas int,
               ultima date, proxima date, tem_ficha boolean)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare
  papel text := public.meu_papel();
  meu   text := public.meu_dentista_id();
  hoje  date := (now() at time zone 'America/Sao_Paulo')::date;
  b     text := nullif(trim(coalesce(p_busca, '')), '');
begin
  if papel is null then return; end if;
  return query
  with ag as (
    select public.chave_telefone(a.paciente_telefone) as k, a.*
    from public.agendamentos a
  ),
  permitidos as (
    select distinct k from ag where papel = 'recepcao' or ag.dentista_id = meu
  ),
  resumo as (
    select ag.k,
           (array_agg(ag.paciente_nome order by ag.data desc, ag.horario desc))[1] as nome_ag,
           (array_agg(ag.paciente_telefone order by ag.data desc, ag.horario desc))[1] as tel_ag,
           count(*) filter (where ag.status <> 'cancelado')::int as consultas,
           count(*) filter (where ag.status = 'atendido')::int as atendidas,
           max(ag.data) filter (where ag.data < hoje and ag.status in ('atendido', 'faltou')) as ultima,
           min(ag.data) filter (where ag.data >= hoje and ag.status in ('marcado', 'confirmado')) as proxima
    from ag join permitidos p on p.k = ag.k
    group by ag.k
  ),
  todos as (
    select coalesce(r.k, pc.chave) as chave,
           coalesce(pc.nome, r.nome_ag) as nome,
           coalesce(pc.telefone, r.tel_ag) as telefone,
           coalesce(r.consultas, 0) as consultas, coalesce(r.atendidas, 0) as atendidas,
           r.ultima, r.proxima, pc.chave is not null as tem_ficha
    from resumo r
    full join (select * from public.pacientes x
               where papel = 'recepcao' or x.chave in (select k from permitidos)) pc on pc.chave = r.k
  )
  select t.chave, t.nome, t.telefone, t.consultas, t.atendidas, t.ultima, t.proxima, t.tem_ficha
  from todos t
  where b is null
     or t.nome ilike '%' || b || '%'
     or (length(regexp_replace(b, '\D', '', 'g')) >= 3
         and regexp_replace(t.telefone, '\D', '', 'g') like '%' || regexp_replace(b, '\D', '', 'g') || '%')
  order by t.nome
  limit 300;
end
$$;

-- histórico de consultas pela chave do paciente (para a ficha aberta pela tela "Pacientes")
create or replace function public.historico_por_chave(p_chave text)
returns table (id uuid, data date, horario time, dentista_id text, tratamento_id text,
               status text, origem text, observacao text)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare
  papel text := public.meu_papel();
begin
  if papel is null then return; end if;
  if papel = 'dentista' and not public.paciente_e_meu(p_chave) then return; end if;
  return query
    select a.id, a.data, a.horario, a.dentista_id, a.tratamento_id, a.status, a.origem, a.observacao
    from public.agendamentos a
    where public.chave_telefone(a.paciente_telefone) = p_chave
    order by a.data desc, a.horario desc
    limit 100;
end
$$;

revoke execute on function public.lista_pacientes(text), public.historico_por_chave(text),
  public.paciente_e_meu(text), public.marcar_paciente() from public, anon;
grant execute on function public.lista_pacientes(text), public.historico_por_chave(text),
  public.paciente_e_meu(text) to authenticated;
grant execute on function public.chave_telefone(text) to authenticated;

commit;

notify pgrst, 'reload schema';

select 'pronto: cadastro de pacientes criado' as resultado;
