# Ideias de sistema para o site do Centro Odontológico Imperial

Diferenciais para a clínica, parecidos com os da barbearia (agenda automatizada e painéis).
Estão em ordem de importância.

---

## 1. Agenda online por dentista
O paciente escolhe o tratamento, o dentista (Dra. Sandra ou Dr. Luciano), o dia e o horário livre.
Cada tratamento ocupa o tempo certo: uma avaliação dura menos que um implante.
**Por quê:** é a base de tudo.

## 2. Confirmação e lembrete automático (contra faltas)
Um dia antes, o paciente recebe "Confirma sua consulta amanhã às 14h?" e responde Sim ou Não.
Se cancelar, o horário volta a ficar livre na agenda.
**Por quê:** cadeira vazia é dinheiro perdido. Costuma ser o que mais dá retorno.

## 3. Painel da recepção e painel de cada dentista
- **Recepção ou dona:** a agenda de todos, encaixes, cancelamentos e quem faltou.
- **Dentista:** a própria agenda do dia, com o nome do paciente e o tratamento.

**Por quê:** a mesma lógica dos painéis da dona e do barbeiro na barbearia.

## 4. Lembrete de retorno ("volta daqui a 6 meses")
O sistema avisa sozinho quem fez limpeza há 6 meses ou está no meio de um tratamento de ortodontia.
**Por quê:** traz o paciente de volta sem ninguém precisar lembrar. É o grande diferencial de uma clínica.

## 5. Orientações pós-tratamento automáticas
Depois de uma extração, um clareamento ou um implante, o paciente recebe as orientações ("nas próximas 24h, evite...").
**Por quê:** passa cuidado e profissionalismo, e diminui as ligações com dúvidas.

## 6. Pedido de avaliação no Google
Depois da consulta: "Como foi seu atendimento? Avalie a gente no Google".
**Por quê:** mais estrelas no Google trazem mais pacientes novos.

## 7. Ficha de saúde (anamnese) antes da consulta
O paciente preenche alergias, remédios e histórico em casa.
**Atenção:** é dado de saúde e exige cuidado extra pela LGPD. Deixar para depois.

---

## Sugestão de ordem
1. **Primeiro:** itens 1, 2 e 3 juntos, o "pacote barbearia" adaptado para a clínica.
2. **Depois:** item 4 (retorno).
3. **Por último:** itens 5, 6 e 7.

## Antes de começar, descobrir
- A clínica já usa algum programa de agenda (Clinicorp, Simples Dental, caderno, planilha)?
- Quanto tempo dura cada tratamento?
- Quais são os dias e horários de cada dentista?
- Quem marca as consultas hoje e como?

## Observação técnica
O site está no GitHub Pages, que só mostra páginas e não guarda dados.
Para o sistema, é preciso um serviço com banco de dados e login, por exemplo o **Supabase**, como na barbearia.
