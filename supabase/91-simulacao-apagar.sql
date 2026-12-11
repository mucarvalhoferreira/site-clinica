-- =====================================================================
-- 91 · SIMULAÇÃO: apaga os pacientes FICTÍCIOS
--
--   Apaga só as consultas criadas pelo 90-simulacao-colocar.sql
--   (as que têm telefone "(17) 90000-xxxx"). Consultas de verdade
--   não são tocadas. Rode no SQL Editor do Supabase.
-- =====================================================================

delete from public.agendamentos
where paciente_telefone like '(17) 90000-%';

select count(*) as pacientes_ficticios_que_sobraram
from public.agendamentos where paciente_telefone like '(17) 90000-%';
