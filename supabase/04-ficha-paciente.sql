-- =====================================================================
-- 04 · Ficha do paciente: histórico de consultas
--
--   Ao abrir uma consulta no painel, a aba "Ficha do paciente" mostra
--   todas as consultas daquela pessoa (mesmo telefone), com os dois
--   dentistas: quando foi, com quem, qual tratamento, se compareceu e
--   as anotações. Assim o dentista sabe se é a 1ª, 2ª ou 3ª vez.
--
--   Segurança: só a equipe logada usa. A recepção vê o histórico de
--   qualquer paciente; o dentista só consegue abrir o histórico de quem
--   tem (ou teve) consulta com ele.
--
-- Rode uma vez no SQL Editor do Supabase (pode rodar de novo sem problema).
-- =====================================================================

begin;

create or replace function public.historico_paciente(p_agendamento uuid)
returns table (
  id uuid, data date, horario time, dentista_id text, tratamento_id text,
  status text, origem text, observacao text
)
language plpgsql stable security definer set search_path = public as $$
declare
  base record;
  papel text := public.meu_papel();
begin
  select a.dentista_id, regexp_replace(a.paciente_telefone, '\D', '', 'g') as tel
    into base
    from public.agendamentos a where a.id = p_agendamento;

  if base is null or papel is null then
    return;
  end if;
  if papel = 'dentista' and base.dentista_id <> public.meu_dentista_id() then
    return;                                   -- dentista só abre a ficha dos próprios pacientes
  end if;

  return query
    select a.id, a.data, a.horario, a.dentista_id, a.tratamento_id, a.status, a.origem, a.observacao
    from public.agendamentos a
    where right(regexp_replace(a.paciente_telefone, '\D', '', 'g'), 10) = right(base.tel, 10)
    order by a.data desc, a.horario desc
    limit 60;
end
$$;

revoke execute on function public.historico_paciente(uuid) from public, anon;
grant execute on function public.historico_paciente(uuid) to authenticated;

commit;

notify pgrst, 'reload schema';

select 'pronto: ficha do paciente com histórico' as resultado;
