/* Centro Odontológico Imperial — MODO DEMONSTRAÇÃO dos painéis
   Abra recepcao.html?demo ou dentista.html?demo para ver a agenda cheia de pacientes FICTÍCIOS.
   Nada aqui vai para o banco de dados: tudo fica só na memória da aba e some ao recarregar.
   Não precisa de login. Usado só quando o endereço tem "?demo"; sem isso este arquivo não faz nada. */
(() => {
    "use strict";
    if (!new URLSearchParams(location.search).has("demo")) return;

    const p = (n) => String(n).padStart(2, "0");
    const iso = (d) => `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;

    const NOMES = ["Ana Paula Souza", "Bruno Henrique Lima", "Carla Mendes", "Diego Ferreira", "Eduarda Rocha", "Felipe Martins",
        "Gabriela Nunes", "Henrique Alves", "Isabela Castro", "João Pedro Ribeiro", "Juliana Costa", "Lucas Oliveira", "Mariana Gomes",
        "Natália Pereira", "Otávio Barbosa", "Patrícia Duarte", "Rafael Teixeira", "Renata Cardoso", "Sérgio Monteiro", "Tatiane Freitas",
        "Vinícius Araújo", "Yasmin Carvalho", "Maria Aparecida dos Santos", "José Carlos Moreira", "Beatriz Lopes", "Rodrigo Pinto",
        "Camila Ramos", "Fernando Batista", "Larissa Dias", "Gustavo Correia"];
    // cada paciente fictício tem sempre o mesmo telefone, para a ficha mostrar as vindas anteriores
    const TELEFONES = Object.fromEntries(NOMES.map((n, i) => [n, `(17) 90000-${String(1001 + i * 37).padStart(4, "0")}`]));
    const ANOTACOES = ["Vem com a mãe", "Sensibilidade no dente de trás", "Remarcou por telefone", "Prefere horário cedo", "Primeira consulta", "Trazer exames"];

    // mesmos dentistas e tratamentos do banco de verdade (pasta "Banco de dados (Supabase)", arquivo 01-agenda.sql)
    const dentistas = [
        { id: "luciano", nome: "Dr. Luciano Pedrin Carvalho Ferreira", ativo: true },
        { id: "sandra", nome: "Dra. Sandra Cristina Salustiano Carvalho Ferreira", ativo: true }
    ];
    const tratamentos = [["avaliacao", "Avaliação (primeira consulta)"], ["reabilitacao", "Reabilitação Oral"], ["lentes", "Lentes Dentais"],
        ["proteses", "Próteses"], ["implantes", "Implantes"], ["clareamento", "Clareamento Dental"], ["restauracoes", "Restaurações"],
        ["endodontia", "Endodontia"], ["profilaxia", "Profilaxia (limpeza)"], ["ortodontia", "Ortodontia"]].map(([id, nome]) => ({ id, nome }));
    const FAZ = {
        sandra: ["avaliacao", "restauracoes", "endodontia", "ortodontia"],
        luciano: ["avaliacao", "reabilitacao", "lentes", "proteses", "implantes", "clareamento", "restauracoes", "profilaxia"]
    };
    const tratamento_dentista = Object.entries(FAZ).flatMap(([den, ts]) => ts.map((t) => ({ tratamento_id: t, dentista_id: den })));

    // pacientes sorteados (sempre os mesmos, para a demonstração ficar igual a cada vez)
    let semente = 7;
    const sorte = () => { semente = (semente * 9301 + 49297) % 233280; return semente / 233280; };
    const um = (lista) => lista[Math.floor(sorte() * lista.length)];

    const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    const segunda = new Date(hoje); segunda.setDate(hoje.getDate() - ((hoje.getDay() + 6) % 7));
    const agendamentos = [];
    let proximoId = 1;
    for (let i = -7; i < 21; i++) {
        const d = new Date(segunda); d.setDate(segunda.getDate() + i);
        const s = d.getDay();
        if (s === 0) continue;
        const fecha = s === 6 ? 720 : s === 5 ? 1020 : 1140;
        for (const den of ["sandra", "luciano"]) {
            for (let m = 480; m < fecha; m += 30) {
                if (s !== 6 && m >= 720 && m < 780) continue;          // almoço
                if (sorte() > 0.58) continue;                            // ~60% dos horários ocupados
                const nome = um(NOMES);
                const passou = d < hoje;
                const status = passou ? (sorte() < 0.85 ? "atendido" : "faltou")
                    : (sorte() < 0.08 ? "cancelado" : sorte() < 0.55 ? "confirmado" : "marcado");
                agendamentos.push({
                    id: proximoId++, dentista_id: den, tratamento_id: um(FAZ[den]), data: iso(d),
                    horario: `${p(Math.floor(m / 60))}:${p(m % 60)}:00`, paciente_nome: nome, paciente_telefone: TELEFONES[nome],
                    status, origem: sorte() < 0.35 ? "site" : "recepcao", observacao: sorte() < 0.18 ? um(ANOTACOES) : null,
                    criado_em: "2026-01-01T12:00:00Z"
                });
            }
        }
    }
    const quarta = new Date(segunda); quarta.setDate(segunda.getDate() + 2);
    const bloqueios = [{ id: 1, dentista_id: "luciano", data_inicio: iso(quarta), data_fim: iso(quarta), hora_inicio: "15:00:00", hora_fim: "17:00:00", motivo: "Curso de atualização" }];
    let proximoBloqueio = 2;

    // cadastro de pacientes (SQL 05): alguns já com ficha preenchida
    const chave = (t) => t.replace(/\D/g, "").slice(-10);
    const pacientes = [
        { chave: chave(TELEFONES["Ana Paula Souza"]), nome: "Ana Paula Souza", telefone: TELEFONES["Ana Paula Souza"], nascimento: "1986-04-12", email: "ana.exemplo@email.com", saude: "Alergia a dipirona. Hipertensa.", medicamentos: "Losartana 50 mg", observacoes: "Tem medo de agulha, prefere anestesia tópica antes.", atualizado_em: "2026-12-01T14:00:00Z", atualizado_por: "Recepção" },
        { chave: chave(TELEFONES["José Carlos Moreira"]), nome: "José Carlos Moreira", telefone: TELEFONES["José Carlos Moreira"], nascimento: "1952-09-30", email: null, saude: "Diabético tipo 2. Usa prótese parcial superior.", medicamentos: "Metformina", observacoes: "Vem acompanhado da filha.", atualizado_em: "2026-11-20T10:30:00Z", atualizado_por: "Dr. Luciano Pedrin" }
    ];
    function listaPacientes(busca, modo) {
        const hj = iso(hoje), b = (busca || "").trim().toLowerCase(), bd = b.replace(/\D/g, "");
        const mapa = new Map();
        agendamentos.forEach((a) => {
            if (modo === "dentista" && !agendamentos.some((x) => x.dentista_id === "sandra" && chave(x.paciente_telefone) === chave(a.paciente_telefone))) return;
            const k = chave(a.paciente_telefone);
            const p = mapa.get(k) || { chave: k, nome: a.paciente_nome, telefone: a.paciente_telefone, consultas: 0, atendidas: 0, ultima: null, proxima: null, tem_ficha: false };
            if (a.status !== "cancelado") p.consultas++;
            if (a.status === "atendido") p.atendidas++;
            if (a.data < hj && (a.status === "atendido" || a.status === "faltou") && (!p.ultima || a.data > p.ultima)) p.ultima = a.data;
            if (a.data >= hj && (a.status === "marcado" || a.status === "confirmado") && (!p.proxima || a.data < p.proxima)) p.proxima = a.data;
            mapa.set(k, p);
        });
        pacientes.forEach((c) => { const p = mapa.get(c.chave); if (p) { p.tem_ficha = true; p.nome = c.nome; } else if (modo !== "dentista") mapa.set(c.chave, { chave: c.chave, nome: c.nome, telefone: c.telefone, consultas: 0, atendidas: 0, ultima: null, proxima: null, tem_ficha: true }); });
        return [...mapa.values()].filter((p) => !b || p.nome.toLowerCase().includes(b) || (bd.length >= 3 && p.telefone.replace(/\D/g, "").includes(bd))).sort((x, y) => x.nome.localeCompare(y.nome, "pt-BR"));
    }

    /* ---------- imitação do Supabase, só na memória ---------- */
    function consulta(tabela, modo) {
        const tabelas = { agendamentos, bloqueios, dentistas, tratamentos, tratamento_dentista, pacientes };
        const filtros = [];
        let acao = "select", dados = null, umSo = false, ordem = null;
        const q = {
            select: () => q, limit: () => q, in: (c, v) => { filtros.push((r) => v.includes(r[c])); return q; },
            eq: (c, v) => { filtros.push((r) => r[c] === v); return q; },
            neq: (c, v) => { filtros.push((r) => r[c] !== v); return q; },
            gt: (c, v) => { filtros.push((r) => r[c] > v); return q; },
            lt: (c, v) => { filtros.push((r) => r[c] < v); return q; },
            gte: (c, v) => { filtros.push((r) => r[c] >= v); return q; },
            lte: (c, v) => { filtros.push((r) => r[c] <= v); return q; },
            order: (c) => { ordem = c; return q; },
            maybeSingle: () => { umSo = true; return q; }, single: () => { umSo = true; return q; },
            insert: (v) => { acao = "insert"; dados = v; return q; },
            upsert: (v) => { acao = "upsert"; dados = v; return q; },
            update: (v) => { acao = "update"; dados = v; return q; },
            delete: () => { acao = "delete"; return q; },
            then: (ok, falha) => Promise.resolve(executar()).then(ok, falha)
        };
        function executar() {
            if (tabela === "usuarios") {
                const perfil = modo === "dentista" ? { nome: "Dra. Sandra Cristina", papel: "dentista", dentista_id: "sandra" } : { nome: "Recepção", papel: "recepcao", dentista_id: null };
                return { data: umSo ? perfil : [perfil], error: null };
            }
            const lista = tabelas[tabela] || [];
            const passa = (r) => filtros.every((f) => f(r));
            if (acao === "upsert") {
                [].concat(dados).forEach((r) => { const i = lista.findIndex((x) => x.chave === r.chave); const novo = { ...r, atualizado_em: new Date().toISOString(), atualizado_por: modo === "dentista" ? "Dra. Sandra Cristina" : "Recepção" }; if (i >= 0) Object.assign(lista[i], novo); else lista.push(novo); });
                return { data: null, error: null };
            }
            if (acao === "insert") {
                const novos = [].concat(dados).map((r) => ({ ...r, id: tabela === "bloqueios" ? proximoBloqueio++ : proximoId++, criado_em: new Date().toISOString() }));
                if (tabela === "agendamentos" && novos.some((n) => lista.some((a) => a.status !== "cancelado" && a.dentista_id === n.dentista_id && a.data === n.data && a.horario.slice(0, 5) === n.horario.slice(0, 5))))
                    return { data: null, error: { code: "23505", message: "duplicado" } };
                lista.push(...novos);
                return { data: novos, error: null };
            }
            if (acao === "update") { lista.filter(passa).forEach((r) => Object.assign(r, dados)); return { data: null, error: null }; }
            if (acao === "delete") { for (let i = lista.length - 1; i >= 0; i--) if (passa(lista[i])) lista.splice(i, 1); return { data: null, error: null }; }
            let res = lista.filter(passa).map((r) => ({ ...r }));
            if (ordem) res.sort((a, b) => (a[ordem] > b[ordem] ? 1 : a[ordem] < b[ordem] ? -1 : 0));
            return { data: umSo ? (res[0] || null) : res, error: null };
        }
        return q;
    }

    window.PainelDemo = {
        criar(modo) {
            return {
                auth: {
                    getSession: async () => ({ data: { session: { user: { id: "demo" } } } }),
                    signInWithPassword: async () => ({ error: null }),
                    signOut: async () => ({ error: null }),
                    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } })
                },
                from: (t) => consulta(t, modo),
                rpc: async (nome, args) => {
                    if (nome === "lista_pacientes") return { data: listaPacientes(args.p_busca, modo), error: null };
                    if (nome === "historico_por_chave") return { data: agendamentos.filter((x) => chave(x.paciente_telefone) === args.p_chave).map((x) => ({ ...x })).sort((x, y) => (x.data + x.horario < y.data + y.horario ? 1 : -1)), error: null };
                    if (nome !== "historico_paciente") return { data: null, error: { message: "função desconhecida" } };
                    const base = agendamentos.find((x) => x.id === args.p_agendamento);
                    if (!base) return { data: [], error: null };
                    const tel = base.paciente_telefone.replace(/\D/g, "");
                    const lista = agendamentos.filter((x) => x.paciente_telefone.replace(/\D/g, "") === tel).map((x) => ({ ...x }))
                        .sort((x, y) => (x.data + x.horario < y.data + y.horario ? 1 : -1));
                    return { data: lista, error: null };
                },
                channel: () => ({ on() { return this; }, subscribe() { return this; } }),
                removeChannel() {}
            };
        }
    };

    // faixa avisando que é demonstração
    document.addEventListener("DOMContentLoaded", () => {
        const faixa = document.createElement("div");
        faixa.className = "pn-demo-faixa";
        const sair = location.pathname.split("/").pop() || "recepcao.html";
        faixa.innerHTML = `<strong>Demonstração</strong> · pacientes fictícios, nada aqui é real nem vai para o banco · <a href="${sair}">Sair da demonstração</a>`;
        document.body.prepend(faixa);
    });
})();
