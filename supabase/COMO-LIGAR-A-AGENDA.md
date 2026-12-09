# Como ligar a agenda online da clínica

Hoje a janela de agendamento já funciona no **modo WhatsApp**: o paciente escolhe tudo e, no fim, abre o WhatsApp da clínica com o pedido preenchido.
Depois destes passos, o agendamento fica **automático**. Os horários ocupados somem da agenda e cada consulta fica guardada no banco.

## 1. Criar o projeto (uma vez)
1. Entre em **supabase.com** e faça login.
2. Clique em **New project**.
   - Nome: `clinica-imperial`
   - Senha do banco: crie uma forte e **guarde**.
   - Região: **South America (São Paulo)**.
   - Plano: **Free**.
3. Espere uns 2 minutos até o projeto ficar pronto.

## 2. Criar o banco da agenda
1. No menu da esquerda, abra **SQL Editor** e clique em **New query**.
2. Abra o arquivo `supabase/01-agenda.sql`, copie **tudo**, cole e clique em **Run**.
3. No fim, deve aparecer uma tabela com os 10 tratamentos e quem faz cada um.

## 3. Pegar o endereço e a chave pública
1. Abra **Project Settings → API Keys** (ou **Data API**).
2. Copie:
   - o **Project URL** (algo como `https://abcdefgh.supabase.co`);
   - a **Publishable key** (começa com `sb_publishable_`).
3. Mande os dois para o Claude. Ele cola no começo do arquivo `agenda.js`.

> A chave **publishable** pode ficar no site: o banco só deixa o visitante marcar horário e ver horários livres.
> **Nunca** use nem mande a chave **secret** / **service_role**.

## Onde ver os agendamentos (até o painel ficar pronto)
Supabase → **Table Editor** → tabela **agendamentos**.

## Fechar um dia ou horário (férias, feriado, folga)
Supabase → **Table Editor** → tabela **bloqueios** → **Insert row**:
- `dentista_id`: `sandra` ou `luciano` (vazio = clínica inteira)
- `data_inicio` e `data_fim`: os dias
- `hora_inicio` e `hora_fim`: vazios = dia inteiro; ou, por exemplo, `14:00` e `16:00`

## Próxima etapa
Fazer o **painel da recepção e dos dentistas**, com login, para ver a agenda do dia, confirmar, remarcar e cancelar consultas.
