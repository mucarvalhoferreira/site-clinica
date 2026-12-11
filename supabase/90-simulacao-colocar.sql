-- =====================================================================
-- 90 · SIMULAÇÃO: coloca pacientes FICTÍCIOS na agenda de verdade
--
--   Serve só para ver como os painéis ficam com a agenda cheia.
--   Cria consultas nos dois dentistas, da semana passada até daqui a
--   2 semanas, ocupando mais ou menos metade dos horários livres.
--   Nunca passa por cima de consulta que já existe.
--
--   Todos os pacientes fictícios têm telefone "(17) 90000-xxxx".
--   É assim que o arquivo 91-simulacao-apagar.sql acha e apaga só eles.
--
--   Rode no SQL Editor do Supabase. Os painéis abertos se atualizam
--   sozinhos em até 30 segundos (ou aperte F5).
-- =====================================================================

begin;

select setseed(0.42);

with
hoje as (select (now() at time zone 'America/Sao_Paulo')::date as d),
dias as (
  select g::date as dia
  from hoje, generate_series(hoje.d - 7, hoje.d + 14, interval '1 day') g
  where extract(dow from g) <> 0                                   -- sem domingo
),
horarios as (
  select dia, den, (e.abre + make_interval(mins => 30 * i))::time as horario
  from dias
  cross join lateral public.expediente(dia) e
  cross join (values ('sandra'), ('luciano')) v(den)
  cross join generate_series(0, 23) i
  where e.abre is not null
    and e.abre + make_interval(mins => 30 * i) + interval '30 minutes' <= e.fecha
    and not (e.almoco_ini is not null
             and e.abre + make_interval(mins => 30 * i) >= e.almoco_ini
             and e.abre + make_interval(mins => 30 * i) <  e.almoco_fim)
),
sorteio as (
  select h.*, random() as ocupa, random() as r1, random() as r2, random() as r3, random() as r4,
         row_number() over () as n
  from horarios h
)
insert into public.agendamentos
  (dentista_id, tratamento_id, data, horario, paciente_nome, paciente_telefone, status, origem, observacao)
select
  s.den,
  case s.den
    when 'sandra'  then (array['avaliacao','restauracoes','endodontia','ortodontia'])[1 + floor(s.r1 * 4)::int]
    else                (array['avaliacao','reabilitacao','lentes','proteses','implantes','clareamento','restauracoes','profilaxia'])[1 + floor(s.r1 * 8)::int]
  end,
  s.dia,
  s.horario,
  (array['Ana Paula Souza','Bruno Henrique Lima','Carla Mendes','Diego Ferreira','Eduarda Rocha','Felipe Martins',
         'Gabriela Nunes','Henrique Alves','Isabela Castro','João Pedro Ribeiro','Juliana Costa','Lucas Oliveira',
         'Mariana Gomes','Natália Pereira','Otávio Barbosa','Patrícia Duarte','Rafael Teixeira','Renata Cardoso',
         'Sérgio Monteiro','Tatiane Freitas','Vinícius Araújo','Yasmin Carvalho','Maria Aparecida dos Santos',
         'José Carlos Moreira','Beatriz Lopes','Rodrigo Pinto','Camila Ramos','Fernando Batista','Larissa Dias',
         'Gustavo Correia'])[1 + floor(s.r2 * 30)::int],
  '(17) 90000-' || lpad((1001 + floor(s.r2 * 30)::int * 37)::text, 4, '0'),   -- mesmo paciente = mesmo telefone
  case
    when s.dia < (select d from hoje) then case when s.r3 < 0.85 then 'atendido' else 'faltou' end
    when s.r3 < 0.06 then 'cancelado'
    when s.r3 < 0.55 then 'confirmado'
    else 'marcado'
  end,
  'recepcao',
  case when s.r4 < 0.18 then
    (array['Vem com a mãe','Sensibilidade no dente de trás','Remarcou por telefone',
           'Prefere horário cedo','Primeira consulta','Trazer exames'])[1 + floor(s.r4 / 0.18 * 6)::int]
  end
from sorteio s
where s.ocupa < 0.55
on conflict do nothing;                                             -- não mexe em consulta que já existe

commit;

select count(*) as pacientes_ficticios_na_agenda
from public.agendamentos where paciente_telefone like '(17) 90000-%';
