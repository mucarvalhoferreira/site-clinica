-- =====================================================================
-- Centro Odontológico Imperial — banco da agenda online (Supabase / Postgres)
--
-- Como usar: Supabase → SQL Editor → New query → cole TUDO → Run.
-- Feito para um projeto NOVO e vazio. Rode uma vez só.
--
-- O que este arquivo cria:
--   · dentistas, tratamentos e quem faz cada tratamento
--   · agendamentos (o que o paciente marca pelo site)
--   · bloqueios (férias, feriados, folgas, um horário fechado)
--   · usuarios (quem vai entrar no painel: recepção ou dentista)
--   · agenda_do_dia(): o site pergunta quais horários já estão ocupados
--     (só recebe os horários, nunca nome ou telefone de paciente)
--   · conferências feitas no próprio banco, para ninguém passar por fora
--     do site: expediente, almoço, nome e WhatsApp válidos, um paciente
--     por horário, limite por telefone e freio contra robôs.
--
-- EXPEDIENTE (o mesmo do site, de 30 em 30 minutos):
--   seg a qui 08:00–19:00 · sex 08:00–17:00 · sáb 08:00–12:00 · dom fechado
--   almoço de seg a sex: 12:00–13:00
--   Se o horário mudar, mude aqui (função expediente) E no site (agenda.js).
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1. TABELAS
-- ---------------------------------------------------------------------

create table public.dentistas (
  id     text primary key,            -- 'sandra', 'luciano' (o site usa esses nomes)
  nome   text not null,
  ativo  boolean not null default true
);

create table public.tratamentos (
  id    text primary key,             -- 'avaliacao', 'implantes'... (iguais ao site)
  nome  text not null
);

-- quem faz cada tratamento
create table public.tratamento_dentista (
  tratamento_id  text not null references public.tratamentos(id) on delete cascade,
  dentista_id    text not null references public.dentistas(id)   on delete cascade,
  primary key (tratamento_id, dentista_id)
);

-- quem entra no painel (próxima etapa): recepção vê tudo; dentista vê a própria agenda
create table public.usuarios (
  id           uuid primary key references auth.users(id) on delete cascade,
  nome         text,
  papel        text not null check (papel in ('recepcao', 'dentista')),
  dentista_id  text references public.dentistas(id),
  criado_em    timestamptz not null default now(),
  check (papel = 'recepcao' or dentista_id is not null)
);

create table public.agendamentos (
  id                 uuid primary key default gen_random_uuid(),
  dentista_id        text not null references public.dentistas(id),
  tratamento_id      text not null references public.tratamentos(id),
  data               date not null,
  horario            time not null,
  paciente_nome      text not null check (length(trim(paciente_nome)) between 2 and 80),
  paciente_telefone  text not null check (length(paciente_telefone) between 8 and 20),
  status             text not null default 'marcado'
                     check (status in ('marcado', 'confirmado', 'atendido', 'faltou', 'cancelado')),
  origem             text not null default 'site' check (origem in ('site', 'recepcao')),
  criado_em          timestamptz not null default now()
);

-- um paciente por dentista, dia e horário (cancelado libera o horário)
create unique index agendamentos_sem_conflito
  on public.agendamentos (dentista_id, data, horario)
  where status <> 'cancelado';

-- deixa rápida a conta "quantos horários esse telefone já tem"
create index agendamentos_futuros_idx
  on public.agendamentos (data) where status in ('marcado', 'confirmado');

-- férias, feriados, folgas, um horário fechado
create table public.bloqueios (
  id           uuid primary key default gen_random_uuid(),
  dentista_id  text references public.dentistas(id),   -- vazio = clínica inteira
  data_inicio  date not null,
  data_fim     date not null,
  hora_inicio  time,                                     -- vazio = dia inteiro
  hora_fim     time,
  motivo       text,
  check (data_fim >= data_inicio),
  check ((hora_inicio is null) = (hora_fim is null)),
  check (hora_fim is null or hora_fim > hora_inicio)
);


-- ---------------------------------------------------------------------
-- 2. DADOS INICIAIS (iguais aos do site)
-- ---------------------------------------------------------------------

insert into public.dentistas (id, nome) values
  ('sandra',  'Dra. Sandra Cristina Salustiano Carvalho Ferreira'),
  ('luciano', 'Dr. Luciano Pedrin Carvalho Ferreira');

insert into public.tratamentos (id, nome) values
  ('avaliacao',    'Avaliação (primeira consulta)'),
  ('reabilitacao', 'Reabilitação Oral'),
  ('lentes',       'Lentes Dentais'),
  ('proteses',     'Próteses'),
  ('implantes',    'Implantes'),
  ('clareamento',  'Clareamento Dental'),
  ('restauracoes', 'Restaurações'),
  ('endodontia',   'Endodontia'),
  ('profilaxia',   'Profilaxia (limpeza)'),
  ('ortodontia',   'Ortodontia');

insert into public.tratamento_dentista (tratamento_id, dentista_id) values
  ('avaliacao', 'sandra'), ('avaliacao', 'luciano'),
  ('reabilitacao', 'luciano'),
  ('lentes', 'luciano'),
  ('proteses', 'luciano'),
  ('implantes', 'luciano'),
  ('clareamento', 'luciano'),
  ('restauracoes', 'sandra'), ('restauracoes', 'luciano'),
  ('endodontia', 'sandra'),
  ('profilaxia', 'luciano'),
  ('ortodontia', 'sandra');


-- ---------------------------------------------------------------------
-- 3. FUNÇÕES DE APOIO
-- ---------------------------------------------------------------------

-- papel de quem está logado no painel ('recepcao', 'dentista' ou vazio)
create function public.meu_papel()
returns text language sql stable security definer set search_path = public as $$
  select papel from public.usuarios where id = auth.uid()
$$;

-- se quem está logado é dentista, qual dentista é
create function public.meu_dentista_id()
returns text language sql stable security definer set search_path = public as $$
  select dentista_id from public.usuarios where id = auth.uid()
$$;

-- expediente de um dia: abre, fecha, começo e fim do almoço (vazio = fechado)
create function public.expediente(p_data date)
returns table (abre time, fecha time, almoco_ini time, almoco_fim time)
language sql immutable as $$
  select * from (values
    (case when extract(dow from p_data) between 1 and 6 then time '08:00' end,
     case when extract(dow from p_data) between 1 and 4 then time '19:00'
          when extract(dow from p_data) = 5             then time '17:00'
          when extract(dow from p_data) = 6             then time '12:00' end,
     case when extract(dow from p_data) between 1 and 5 then time '12:00' end,
     case when extract(dow from p_data) between 1 and 5 then time '13:00' end)
  ) as e(abre, fecha, almoco_ini, almoco_fim)
$$;

-- Para o SITE: horários ocupados e bloqueios de um dia (de hoje até 30 dias).
-- Devolve só horários: nunca nome ou telefone de paciente.
--   { "ocupados": [["sandra","09:30"], ...],
--     "bloqueios": [{"dentista_id":null,"hora_inicio":"14:00","hora_fim":"16:00"}, ...] }
create function public.agenda_do_dia(p_data date, p_dentista text default null)
returns jsonb
language sql stable security definer set search_path = public as $$
  with periodo as (select (now() at time zone 'America/Sao_Paulo')::date as hoje)
  select case when p_data between periodo.hoje and periodo.hoje + 30 then
    jsonb_build_object(
      'ocupados', coalesce((
        select jsonb_agg(jsonb_build_array(a.dentista_id, to_char(a.horario, 'HH24:MI')))
        from public.agendamentos a
        where a.data = p_data and a.status <> 'cancelado'
          and (p_dentista is null or a.dentista_id = p_dentista)
      ), '[]'::jsonb),
      'bloqueios', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'dentista_id', x.dentista_id,
                 'hora_inicio', to_char(x.hora_inicio, 'HH24:MI'),
                 'hora_fim',    to_char(x.hora_fim,    'HH24:MI')))
        from public.bloqueios x
        where p_data between x.data_inicio and x.data_fim
          and (p_dentista is null or x.dentista_id is null or x.dentista_id = p_dentista)
      ), '[]'::jsonb))
  else jsonb_build_object('ocupados', '[]'::jsonb, 'bloqueios', '[]'::jsonb) end
  from periodo
$$;


-- ---------------------------------------------------------------------
-- 4. CONFERÊNCIAS DO QUE VEM PELO SITE (gatilhos)
--    Rodam em ordem alfabética: a_conferir_paciente → a_nao_duplicar → b_porteiro
--    A recepção (painel) e o SQL Editor passam direto.
-- ---------------------------------------------------------------------

-- 4a. nome com sobrenome e celular brasileiro de verdade
create function public.conferir_paciente()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  letra  text := 'A-Za-zÀ-ÖØ-öø-ÿ';
  nome   text;
  partes text[];
  ultimo text;
  tel    text;
  resto  text;
begin
  if new.origem <> 'site' or coalesce(auth.role(), '') not in ('anon', 'authenticated') then
    return new;
  end if;

  -- nome e sobrenome, só letras (acento, hífen e apóstrofo podem)
  nome := regexp_replace(trim(coalesce(new.paciente_nome, '')), '\s+', ' ', 'g');
  if nome !~ ('^[' || letra || '''’. -]+$') then
    raise exception 'IMP:nome' using hint = 'use só letras no nome';
  end if;
  select array_agg(regexp_replace(x, '[^' || letra || ']', '', 'g') order by i) into partes
  from unnest(string_to_array(nome, ' ')) with ordinality as t(x, i)
  where regexp_replace(x, '[^' || letra || ']', '', 'g') <> '';
  ultimo := lower(coalesce(partes[array_length(partes, 1)], ''));
  if coalesce(array_length(partes, 1), 0) < 2
     or length(partes[1]) < 2 or length(ultimo) < 2
     or ultimo in ('da', 'de', 'do', 'das', 'dos', 'e')
     or exists (select 1 from unnest(partes) p where p ~* '^(.)\1+$') then
    raise exception 'IMP:nome' using hint = 'precisa de nome e sobrenome';
  end if;
  new.paciente_nome := nome;

  -- celular: DDD que existe + 9 dígitos começando com 9, sem número inventado
  tel := regexp_replace(coalesce(new.paciente_telefone, ''), '\D', '', 'g');
  tel := regexp_replace(tel, '^0+', '');
  if length(tel) > 11 and left(tel, 2) = '55' then tel := substr(tel, 3); end if;
  resto := substr(tel, 4);
  if length(tel) <> 11
     or left(tel, 2) not in ('11','12','13','14','15','16','17','18','19',
                             '21','22','24','27','28',
                             '31','32','33','34','35','37','38',
                             '41','42','43','44','45','46','47','48','49',
                             '51','53','54','55',
                             '61','62','63','64','65','66','67','68','69',
                             '71','73','74','75','77','79',
                             '81','82','83','84','85','86','87','88','89',
                             '91','92','93','94','95','96','97','98','99')
     or substr(tel, 3, 1) <> '9'
     or resto ~ '^(\d)\1+$'
     or position(resto in '0123456789') > 0
     or position(resto in '9876543210') > 0 then
    raise exception 'IMP:telefone' using hint = 'celular inválido';
  end if;
  new.paciente_telefone := '(' || left(tel, 2) || ') ' || substr(tel, 3, 5) || '-' || substr(tel, 8);
  return new;
end
$$;

create trigger a_conferir_paciente
  before insert on public.agendamentos
  for each row execute function public.conferir_paciente();

-- 4b. internet ruim: o mesmo paciente clicou duas vezes → não cria outro
create function public.nao_duplicar_agendamento()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.origem <> 'site' or coalesce(auth.role(), '') not in ('anon', 'authenticated') then
    return new;
  end if;
  if exists (
    select 1 from public.agendamentos a
    where a.data = new.data and a.horario = new.horario
      and a.status in ('marcado', 'confirmado')
      and a.paciente_telefone = new.paciente_telefone      -- já formatado pelo 4a
  ) then
    raise exception 'IMP:jafeito' using hint = 'esse paciente já tem esse horário marcado';
  end if;
  return new;
end
$$;

create trigger a_nao_duplicar
  before insert on public.agendamentos
  for each row execute function public.nao_duplicar_agendamento();

-- 4c. porteiro: dia, horário, expediente, dentista, tratamento, bloqueios e limites
create function public.porteiro_agendamento()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  agora  timestamp := now() at time zone 'America/Sao_Paulo';
  hoje   date      := (now() at time zone 'America/Sao_Paulo')::date;
  e      record;
begin
  new.criado_em := now();     -- ninguém escolhe a própria data de criação (freio do fim depende dela)

  if new.origem <> 'site' or coalesce(auth.role(), '') not in ('anon', 'authenticated') then
    return new;
  end if;

  -- de hoje até 30 dias, e não no passado
  if new.data < hoje or new.data > hoje + 30
     or (new.data = hoje and new.horario <= agora::time) then
    raise exception 'IMP:indisponivel' using hint = 'data ou horário fora do período';
  end if;

  -- dentro do expediente, fora do almoço, de 30 em 30 minutos
  select * into e from public.expediente(new.data);
  if e.abre is null
     or new.horario < e.abre
     or new.horario + interval '30 minutes' > e.fecha
     or (e.almoco_ini is not null and new.horario >= e.almoco_ini and new.horario < e.almoco_fim)
     or extract(minute from new.horario) not in (0, 30)
     or extract(second from new.horario) <> 0 then
    raise exception 'IMP:indisponivel' using hint = 'fora do expediente';
  end if;

  -- dentista ativo e que faz esse tratamento
  if not exists (
    select 1 from public.tratamento_dentista td
    join public.dentistas d on d.id = td.dentista_id and d.ativo
    where td.dentista_id = new.dentista_id and td.tratamento_id = new.tratamento_id
  ) then
    raise exception 'IMP:indisponivel' using hint = 'esse dentista não faz esse tratamento';
  end if;

  -- férias, feriado, folga, horário fechado
  if exists (
    select 1 from public.bloqueios x
    where (x.dentista_id is null or x.dentista_id = new.dentista_id)
      and new.data between x.data_inicio and x.data_fim
      and (x.hora_inicio is null or (new.horario >= x.hora_inicio and new.horario < x.hora_fim))
  ) then
    raise exception 'IMP:indisponivel' using hint = 'horário bloqueado';
  end if;

  -- no máximo 3 consultas futuras por telefone
  if (select count(*) from public.agendamentos a
      where a.data >= hoje and a.status in ('marcado', 'confirmado')
        and a.paciente_telefone = new.paciente_telefone) >= 3 then
    raise exception 'IMP:limite' using hint = 'esse telefone já tem 3 consultas marcadas';
  end if;

  -- freio contra robô enchendo a agenda
  if (select count(*) from public.agendamentos a
      where a.origem = 'site' and a.criado_em > now() - interval '10 minutes') >= 30 then
    raise exception 'IMP:ocupado' using hint = 'muitos agendamentos ao mesmo tempo';
  end if;

  return new;
end
$$;

create trigger b_porteiro
  before insert on public.agendamentos
  for each row execute function public.porteiro_agendamento();


-- ---------------------------------------------------------------------
-- 5. SEGURANÇA (RLS): quem pode ver e fazer o quê
-- ---------------------------------------------------------------------

alter table public.dentistas           enable row level security;
alter table public.tratamentos         enable row level security;
alter table public.tratamento_dentista enable row level security;
alter table public.usuarios            enable row level security;
alter table public.agendamentos        enable row level security;
alter table public.bloqueios           enable row level security;

-- começa sem nada liberado e libera só o necessário
revoke all on all tables in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;

-- dentistas e tratamentos: qualquer visitante pode ler
create policy "todos leem dentistas"   on public.dentistas           for select using (true);
create policy "todos leem tratamentos" on public.tratamentos         for select using (true);
create policy "todos leem quem faz"    on public.tratamento_dentista for select using (true);
grant select on public.dentistas, public.tratamentos, public.tratamento_dentista to anon, authenticated;

-- usuarios: cada um vê o próprio; a recepção vê todos
create policy "ver perfil" on public.usuarios for select to authenticated
  using (id = (select auth.uid()) or (select public.meu_papel()) = 'recepcao');
grant select on public.usuarios to authenticated;

-- agendamentos: o paciente do site só MARCA (não vê nada)
create policy "paciente marca pelo site" on public.agendamentos for insert to anon, authenticated
  with check (status = 'marcado' and origem = 'site');
-- equipe: recepção vê e muda tudo; dentista vê e muda só os seus
create policy "equipe ve" on public.agendamentos for select to authenticated
  using ((select public.meu_papel()) = 'recepcao' or dentista_id = (select public.meu_dentista_id()));
create policy "equipe altera" on public.agendamentos for update to authenticated
  using ((select public.meu_papel()) = 'recepcao' or dentista_id = (select public.meu_dentista_id()))
  with check ((select public.meu_papel()) = 'recepcao' or dentista_id = (select public.meu_dentista_id()));
create policy "recepcao lanca" on public.agendamentos for insert to authenticated
  with check ((select public.meu_papel()) = 'recepcao' and origem = 'recepcao');
grant insert on public.agendamentos to anon, authenticated;
grant select, update on public.agendamentos to authenticated;
-- (ninguém apaga: para desmarcar, muda o status para 'cancelado')

-- bloqueios: o site NÃO lê direto (usa agenda_do_dia); a equipe gerencia
create policy "recepcao gerencia bloqueios" on public.bloqueios for all to authenticated
  using ((select public.meu_papel()) = 'recepcao')
  with check ((select public.meu_papel()) = 'recepcao');
create policy "dentista gerencia os seus" on public.bloqueios for all to authenticated
  using (dentista_id = (select public.meu_dentista_id()))
  with check (dentista_id = (select public.meu_dentista_id()));
grant select, insert, update, delete on public.bloqueios to authenticated;

-- funções que o site e o painel podem chamar
grant execute on function public.agenda_do_dia(date, text) to anon, authenticated;
grant execute on function public.meu_papel(), public.meu_dentista_id() to authenticated;

commit;

notify pgrst, 'reload schema';

-- conferir: deve mostrar os 10 tratamentos com quem faz cada um
select t.nome, string_agg(d.nome, ' + ') as dentistas
from public.tratamentos t
join public.tratamento_dentista td on td.tratamento_id = t.id
join public.dentistas d on d.id = td.dentista_id
group by t.nome order by t.nome;
