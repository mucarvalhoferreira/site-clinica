-- =====================================================================
-- 03 · O dentista também pode marcar consulta pelo painel dele
--
--   Os botões "+ Livre" do painel do dentista abrem a janela de
--   "Nova consulta". Para o banco aceitar, o dentista ganha permissão
--   de lançar consultas, mas SÓ na própria agenda (nunca na do outro).
--   Na tabela a consulta fica com origem 'recepcao' (= marcada pela
--   equipe da clínica, não pelo site).
--
-- Rode uma vez no SQL Editor do Supabase (pode rodar de novo sem problema).
-- =====================================================================

begin;

drop policy if exists "dentista lanca os seus" on public.agendamentos;
create policy "dentista lanca os seus" on public.agendamentos for insert to authenticated
  with check (
    (select public.meu_papel()) = 'dentista'
    and dentista_id = (select public.meu_dentista_id())
    and origem = 'recepcao'
  );

commit;

notify pgrst, 'reload schema';

select 'pronto: dentista pode marcar consultas na própria agenda' as resultado;
