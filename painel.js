/* Centro Odontológico Imperial — painéis da recepção (recepcao.html) e do dentista (dentista.html)

   Recepção: vê a agenda dos dois dentistas, marca consultas por telefone, confirma,
             remarca, cancela, marca atendido/falta e fecha dias ou horários.
   Dentista: vê só os próprios pacientes (o banco garante isso, não só a tela),
             marca atendido/falta, anota e fecha os próprios horários.        */
(() => {
    "use strict";

    const SUPABASE_URL = "https://rwoswmtnbtjvqjdtagbt.supabase.co";
    const SUPABASE_KEY = "sb_publishable_PgW3hbQrTPzkc3fiMgyWFA_ahoUH7ZO";
    const MODO = document.body.dataset.painel;            // "recepcao" ou "dentista"
    const ATUALIZAR_A_CADA = 30000;                       // 30 segundos

    const app = document.getElementById("app");
    const janela = document.getElementById("pn-janela");
    const janelaTitulo = document.getElementById("pn-janela-titulo");
    const janelaCorpo = janela.querySelector(".pn-janela-corpo");
    const avisos = document.getElementById("pn-avisos");

    // ?demo no endereço: agenda cheia de pacientes fictícios, sem login e sem tocar no banco (js/painel-demo.js)
    const DEMO = new URLSearchParams(location.search).has("demo") && window.PainelDemo;
    if (!DEMO && !window.supabase) { app.textContent = "Não foi possível carregar o painel. Confira a internet e recarregue a página."; return; }
    // Cada painel guarda o próprio login (chave separada no navegador): entrar na recepção não derruba
    // o painel do dentista aberto em outra aba, e vice-versa. O login fica salvo até alguém clicar em "Sair".
    const CHAVE_LOGIN = (papel) => `imperial-painel-${papel}`;
    const db = DEMO ? window.PainelDemo.criar(MODO) : window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: { storageKey: CHAVE_LOGIN(MODO), persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
    });

    /* ---------- utilidades ---------- */

    const SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
    const SEMANA_LONGA = ["Domingo", "Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado"];
    const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
    const STATUS = {
        marcado: { nome: "A confirmar", icone: "fa-regular fa-clock" },
        confirmado: { nome: "Confirmado", icone: "fa-solid fa-check" },
        atendido: { nome: "Atendido", icone: "fa-solid fa-check-double" },
        faltou: { nome: "Faltou", icone: "fa-solid fa-user-xmark" },
        cancelado: { nome: "Cancelado", icone: "fa-solid fa-ban" }
    };

    const dd = (n) => String(n).padStart(2, "0");
    const iso = (d) => `${d.getFullYear()}-${dd(d.getMonth() + 1)}-${dd(d.getDate())}`;
    const deIso = (s) => { const [a, m, d] = s.split("-").map(Number); return new Date(a, m - 1, d); };
    const hhmm = (min) => `${dd(Math.floor(min / 60))}:${dd(min % 60)}`;
    const paraMin = (t) => { const [h, m] = t.slice(0, 5).split(":").map(Number); return h * 60 + m; };
    const horaTexto = (t) => t.slice(0, 5).replace(/^0/, "").replace(":00", "h").replace(":", "h");
    const somaDias = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
    const hoje = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
    const dataLonga = (d) => `${SEMANA_LONGA[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]}`;
    const soDigitos = (v) => (v || "").replace(/\D/g, "");

    function expediente(d) {
        const s = d.getDay();
        if (s >= 1 && s <= 4) return { abre: 480, fecha: 1140, almoco: [720, 780] };
        if (s === 5) return { abre: 480, fecha: 1020, almoco: [720, 780] };
        if (s === 6) return { abre: 480, fecha: 720, almoco: null };
        return null;
    }

    function el(tag, attrs, ...filhos) {
        const e = document.createElement(tag);
        if (attrs) Object.entries(attrs).forEach(([k, v]) => {
            if (v == null || v === false) return;
            if (k === "class") e.className = v;
            else if (k === "text") e.textContent = v;
            else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
            else e.setAttribute(k, v === true ? "" : v);
        });
        filhos.flat().forEach((f) => { if (f != null && f !== false) e.append(f.nodeType ? f : document.createTextNode(f)); });
        return e;
    }
    const ic = (classe) => el("i", { class: classe, "aria-hidden": "true" });

    function avisar(texto, tipo = "ok") {
        const a = el("div", { class: `pn-aviso pn-aviso-${tipo}` }, ic(tipo === "erro" ? "fa-solid fa-triangle-exclamation" : tipo === "novo" ? "fa-solid fa-bell" : "fa-solid fa-check"), texto);
        avisos.append(a);
        setTimeout(() => a.classList.add("sai"), tipo === "novo" ? 9000 : 4000);
        setTimeout(() => a.remove(), tipo === "novo" ? 9600 : 4600);
    }

    function linkWhats(tel, texto) {
        let n = soDigitos(tel);
        if (n.length === 10 || n.length === 11) n = "55" + n;
        return `https://wa.me/${n}${texto ? "?text=" + encodeURIComponent(texto) : ""}`;
    }

    function mensagemErro(e) {
        const m = (e && (e.message || e.msg)) || "";
        if (e && e.code === "23505") return "Esse horário já está ocupado para esse dentista.";
        if (/row-level security|permission/i.test(m)) return "Sua conta não tem permissão para isso.";
        if (/Failed to fetch|NetworkError/i.test(m)) return "Sem internet. Confira a conexão e tente de novo.";
        return "Não deu certo: " + m;
    }

    /* ---------- estado ---------- */

    const est = {
        perfil: null,
        dentistas: [],            // [{id, nome}]
        tratamentos: [],          // [{id, nome, dentistas: []}]
        dia: hoje(),
        filtro: "todos",          // recepção: "todos" | id do dentista
        agenda: [],
        bloqueios: [],
        semana: {},
        ultimaVerificacao: new Date().toISOString(),
        timer: null
    };
    const nomeDentista = (id) => { const d = est.dentistas.find((x) => x.id === id); return d ? d.curto : id; };
    const nomeTratamento = (id) => { const t = est.tratamentos.find((x) => x.id === id); return t ? t.nome : id; };
    const curto = (nome) => nome.split(" ").slice(0, 3).join(" ").replace(/ Salustiano| Carvalho/g, "");

    /* ---------- login ---------- */

    function telaLogin(mensagem) {
        pararAtualizacao();
        const erro = el("p", { class: "pn-erro", role: "alert", text: mensagem || "" });
        const email = el("input", { type: "email", id: "pn-email", autocomplete: "username", required: true });
        const senha = el("input", { type: "password", id: "pn-senha", autocomplete: "current-password", required: true });
        const botao = el("button", { type: "submit", class: "pn-botao pn-botao-ouro pn-largo" }, "Entrar");
        const form = el("form", { class: "pn-login-form" },
            el("label", { for: "pn-email", text: "E-mail" }), email,
            el("label", { for: "pn-senha", text: "Senha" }), senha,
            erro, botao);
        form.addEventListener("submit", async (e) => {
            e.preventDefault();
            erro.textContent = "";
            botao.disabled = true; botao.textContent = "Entrando…";
            const { error } = await db.auth.signInWithPassword({ email: email.value.trim(), password: senha.value });
            botao.disabled = false; botao.textContent = "Entrar";
            if (error) { erro.textContent = /invalid/i.test(error.message) ? "E-mail ou senha incorretos." : mensagemErro(error); return; }
            iniciar();
        });
        app.replaceChildren(el("main", { class: "pn-login" },
            el("div", { class: "pn-login-caixa" },
                el("img", { src: "imagens/logo-imperial.webp", alt: "", class: "pn-login-logo" }),
                el("p", { class: "pn-rotulo", text: "Centro Odontológico Imperial" }),
                el("h1", { text: MODO === "recepcao" ? "Painel da recepção" : "Painel do dentista" }),
                form,
                el("p", { class: "pn-login-ajuda", text: "Esqueceu a senha? Fale com o responsável pelo sistema." }))));
        email.focus();
    }

    async function sair() {
        est.perfil = null;
        await db.auth.signOut({ scope: "local" });       // sai só deste painel, sem derrubar o outro
        telaLogin();
    }

    /* ---------- início ---------- */

    async function iniciar() {
        const { data: { session } } = await db.auth.getSession();
        if (!session) { telaLogin(); return; }

        const { data: perfil, error } = await db.from("usuarios").select("nome, papel, dentista_id").eq("id", session.user.id).maybeSingle();
        if (error) { telaLogin(mensagemErro(error)); return; }
        if (!perfil) {
            await db.auth.signOut({ scope: "local" });
            telaLogin("Sua conta ainda não foi liberada para o painel. Fale com o responsável pelo sistema.");
            return;
        }
        if (perfil.papel !== MODO) {
            // Entrou pelo painel do outro tipo de conta: leva o login direto para o painel certo, sem tela no meio.
            const certo = perfil.papel === "recepcao" ? "recepcao.html" : "dentista.html";
            const salvo = localStorage.getItem(CHAVE_LOGIN(MODO));
            if (salvo && (perfil.papel === "recepcao" || perfil.papel === "dentista")) {
                pararAtualizacao();
                localStorage.setItem(CHAVE_LOGIN(perfil.papel), salvo);
                localStorage.removeItem(CHAVE_LOGIN(MODO));   // este painel volta a ficar livre para a conta certa dele
                location.replace(certo);
                return;
            }
            await db.auth.signOut({ scope: "local" });
            telaLogin("Esta conta não tem acesso a este painel.");
            return;
        }
        est.perfil = perfil;

        const [ds, ts, tds] = await Promise.all([
            db.from("dentistas").select("id, nome, ativo").order("nome"),
            db.from("tratamentos").select("id, nome").order("nome"),
            db.from("tratamento_dentista").select("tratamento_id, dentista_id")
        ]);
        if (ds.error || ts.error || tds.error) { avisar(mensagemErro(ds.error || ts.error || tds.error), "erro"); return; }
        est.dentistas = ds.data.map((d) => ({ ...d, curto: curto(d.nome) }));
        est.tratamentos = ts.data.map((t) => ({ ...t, dentistas: tds.data.filter((x) => x.tratamento_id === t.id).map((x) => x.dentista_id) }));
        if (MODO === "dentista") est.filtro = perfil.dentista_id;

        montarEstrutura();
        await carregar();
        iniciarAtualizacao();
    }

    /* ---------- estrutura da tela ---------- */

    let areaSemana, areaResumo, areaAgenda, tituloDia, campoData;

    function montarEstrutura() {
        const quem = MODO === "recepcao" ? "Recepção" : nomeDentista(est.perfil.dentista_id);
        tituloDia = el("h1", { class: "pn-dia-titulo" });
        campoData = criarCalendario();

        const filtros = MODO === "recepcao" ? el("div", { class: "pn-filtros", role: "group", "aria-label": "Filtrar por dentista" },
            ...[["todos", "Todos"], ...est.dentistas.map((d) => [d.id, d.curto])].map(([id, nome]) =>
                el("button", { type: "button", class: "pn-filtro" + (est.filtro === id ? " ativo" : ""), "data-filtro": id, onclick: (e) => {
                    est.filtro = id;
                    est.animar = true;
                    document.querySelectorAll(".pn-filtro").forEach((b) => b.classList.toggle("ativo", b.dataset.filtro === id));
                    desenhar();
                } }, nome))) : null;

        const acoes = el("div", { class: "pn-acoes" },
            MODO === "recepcao" ? el("button", { type: "button", class: "pn-botao pn-botao-ouro", onclick: () => janelaNovo() }, ic("fa-solid fa-plus"), "Nova consulta") : null,
            MODO === "recepcao" ? el("button", { type: "button", class: "pn-botao", onclick: janelaBusca }, ic("fa-solid fa-magnifying-glass"), "Buscar paciente") : null,
            el("button", { type: "button", class: "pn-botao", onclick: () => janelaPacientes() }, ic("fa-solid fa-users"), "Pacientes"),
            el("button", { type: "button", class: "pn-botao", onclick: janelaBloqueios }, ic("fa-solid fa-lock"), "Fechar horários"));

        areaSemana = el("nav", { class: "pn-semana", "aria-label": "Dias da semana" });
        areaResumo = el("div", { class: "pn-resumo" });
        areaAgenda = el("div", { class: "pn-agenda" });

        app.replaceChildren(
            el("header", { class: "pn-topo" },
                el("div", { class: "pn-marca" }, el("img", { src: "imagens/logo-imperial.webp", alt: "" }),
                    el("div", null, el("strong", { text: "Centro Odontológico Imperial" }), el("span", { text: MODO === "recepcao" ? "Painel da recepção" : "Painel do dentista" }))),
                el("div", { class: "pn-quem" }, el("span", null, ic("fa-regular fa-user"), " ", quem),
                    el("button", { type: "button", class: "pn-sair", onclick: sair }, ic("fa-solid fa-arrow-right-from-bracket"), "Sair"))),
            el("main", { class: "pn-principal" },
                el("div", { class: "pn-barra" },
                    el("div", { class: "pn-navdia" },
                        el("button", { type: "button", class: "pn-seta", "aria-label": "Dia anterior", onclick: () => irParaDia(somaDias(est.dia, -1)) }, ic("fa-solid fa-chevron-left")),
                        el("button", { type: "button", class: "pn-botao pn-hoje", onclick: () => irParaDia(hoje()) }, "Hoje"),
                        el("button", { type: "button", class: "pn-seta", "aria-label": "Próximo dia", onclick: () => irParaDia(somaDias(est.dia, 1)) }, ic("fa-solid fa-chevron-right")),
                        campoData),
                    acoes),
                // título do dia, filtros e resumo dividem a mesma faixa (antes cada um tinha a sua linha)
                el("div", { class: "pn-cabeca-dia" }, tituloDia, el("div", { class: "pn-linha-filtros" }, filtros, areaResumo)),
                areaSemana,
                areaAgenda));
    }

    function irParaDia(d) {
        est.dia = d;
        est.animar = true;
        if (areaAgenda) areaAgenda.classList.add("trocando");   // a agenda antiga esmaece enquanto a nova carrega
        carregar();
    }

    /* ---------- transição leve quando o conteúdo muda por um clique ---------- */

    const SEM_MOVIMENTO = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    function suavizar(...alvos) {
        if (SEM_MOVIMENTO) return;
        alvos.forEach((a, i) => a && a.animate(
            [{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }],
            { duration: 320, delay: i * 40, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "backwards" }));
    }

    /* ---------- calendário para escolher o dia (no lugar do calendário padrão do navegador) ---------- */

    const MESES_CURTOS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

    function criarCalendario() {
        let mesVisto = new Date(est.dia.getFullYear(), est.dia.getMonth(), 1);
        let contagem = {};          // "AAAA-MM-DD" -> número de consultas no mês visto
        let pedido = 0;

        const textoBotao = el("span", { class: "pn-cal-texto" });
        const botao = el("button", { type: "button", class: "pn-cal-botao", "aria-haspopup": "dialog", "aria-expanded": "false", "aria-label": "Escolher dia no calendário" },
            ic("fa-regular fa-calendar"), textoBotao, ic("fa-solid fa-chevron-down pn-cal-seta"));
        const tituloMes = el("strong", { class: "pn-cal-mes" });
        const grade = el("div", { class: "pn-cal-grade", role: "grid" });
        const caixa = el("div", { class: "pn-cal", role: "dialog", "aria-label": "Calendário", hidden: true },
            el("div", { class: "pn-cal-topo" },
                el("button", { type: "button", class: "pn-cal-nav", "aria-label": "Mês anterior", onclick: () => mudarMes(-1) }, ic("fa-solid fa-chevron-left")),
                tituloMes,
                el("button", { type: "button", class: "pn-cal-nav", "aria-label": "Próximo mês", onclick: () => mudarMes(1) }, ic("fa-solid fa-chevron-right"))),
            el("div", { class: "pn-cal-semana", "aria-hidden": "true" }, ...["S", "T", "Q", "Q", "S", "S", "D"].map((l) => el("span", { text: l }))),
            grade,
            el("div", { class: "pn-cal-rodape" },
                el("button", { type: "button", class: "pn-cal-atalho", onclick: () => escolher(hoje()) }, "Hoje"),
                el("button", { type: "button", class: "pn-cal-atalho", onclick: () => escolher(somaDias(hoje(), 1)) }, "Amanhã"),
                el("span", { class: "pn-cal-legenda" }, el("i", { class: "pn-cal-ponto", "aria-hidden": "true" }), "com consultas")));
        const raiz = el("div", { class: "pn-cal-raiz" }, botao, caixa);

        function escolher(d) { fechar(); irParaDia(d); }
        function mudarMes(n) { mesVisto = new Date(mesVisto.getFullYear(), mesVisto.getMonth() + n, 1); desenharMes(); buscarContagem(); }

        async function buscarContagem() {
            const ini = iso(mesVisto), fim = iso(new Date(mesVisto.getFullYear(), mesVisto.getMonth() + 1, 0));
            const meu = ++pedido;
            let q = db.from("agendamentos").select("data, dentista_id").gte("data", ini).lte("data", fim).neq("status", "cancelado");
            if (MODO === "dentista") q = q.eq("dentista_id", est.perfil.dentista_id);
            const { data, error } = await q;
            if (error || meu !== pedido) return;
            contagem = {};
            data.filter((x) => est.filtro === "todos" || x.dentista_id === est.filtro).forEach((x) => { contagem[x.data] = (contagem[x.data] || 0) + 1; });
            desenharMes();
        }

        function desenharMes() {
            tituloMes.textContent = `${MESES[mesVisto.getMonth()]} ${mesVisto.getFullYear()}`;
            const primeiro = somaDias(mesVisto, -((mesVisto.getDay() + 6) % 7));   // segunda-feira da 1ª semana
            const hj = iso(hoje()), escolhido = iso(est.dia);
            grade.replaceChildren(...Array.from({ length: 42 }, (_, i) => {
                const d = somaDias(primeiro, i), k = iso(d), n = contagem[k] || 0;
                const fora = d.getMonth() !== mesVisto.getMonth();
                const classes = ["pn-cal-dia", fora && "fora", !expediente(d) && "fechado", k === hj && "hoje", k === escolhido && "escolhido", n && "tem"].filter(Boolean).join(" ");
                return el("button", { type: "button", class: classes, "aria-label": `${dataLonga(d)}${n ? `: ${n} consulta${n > 1 ? "s" : ""}` : ""}`, "aria-current": k === escolhido ? "date" : null, onclick: () => escolher(d) },
                    el("span", { text: String(d.getDate()) }),
                    n ? el("small", { text: String(n) }) : null);
            }));
        }

        function abrir() {
            mesVisto = new Date(est.dia.getFullYear(), est.dia.getMonth(), 1);
            caixa.hidden = false; botao.setAttribute("aria-expanded", "true"); raiz.classList.add("aberto");
            desenharMes(); buscarContagem();
            (grade.querySelector(".escolhido") || grade.querySelector(".pn-cal-dia")).focus();
            document.addEventListener("pointerdown", foraDaCaixa, true);
            document.addEventListener("keydown", teclas, true);
        }
        function fechar(devolverFoco) {
            if (caixa.hidden) return;
            caixa.hidden = true; botao.setAttribute("aria-expanded", "false"); raiz.classList.remove("aberto");
            document.removeEventListener("pointerdown", foraDaCaixa, true);
            document.removeEventListener("keydown", teclas, true);
            if (devolverFoco) botao.focus();
        }
        function foraDaCaixa(e) { if (!raiz.contains(e.target)) fechar(); }
        function teclas(e) {
            if (e.key === "Escape") { e.preventDefault(); fechar(true); return; }
            const dias = [...grade.querySelectorAll(".pn-cal-dia")], i = dias.indexOf(document.activeElement);
            const passo = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
            if (i < 0 || !passo) return;
            e.preventDefault();
            const alvo = dias[i + passo];
            if (alvo) alvo.focus(); else { mudarMes(passo > 0 ? 1 : -1); grade.querySelector(".pn-cal-dia:not(.fora)").focus(); }
        }
        botao.addEventListener("click", () => (caixa.hidden ? abrir() : fechar(true)));

        raiz.atualizar = () => {
            textoBotao.textContent = `${dd(est.dia.getDate())} ${MESES_CURTOS[est.dia.getMonth()]} ${est.dia.getFullYear()}`;
            if (!caixa.hidden) desenharMes();
        };
        return raiz;
    }

    /* ---------- dados ---------- */

    async function carregar() {
        const dia = iso(est.dia);
        const inicioSemana = somaDias(est.dia, -((est.dia.getDay() + 6) % 7));   // segunda
        const fimSemana = somaDias(inicioSemana, 6);
        let q = db.from("agendamentos")
            .select("id, dentista_id, tratamento_id, data, horario, paciente_nome, paciente_telefone, status, origem, observacao, criado_em")
            .eq("data", dia).order("horario");
        let qs = db.from("agendamentos").select("data, dentista_id, status").gte("data", iso(inicioSemana)).lte("data", iso(fimSemana)).neq("status", "cancelado");
        if (MODO === "dentista") { q = q.eq("dentista_id", est.perfil.dentista_id); qs = qs.eq("dentista_id", est.perfil.dentista_id); }
        const [a, b, s] = await Promise.all([
            q,
            db.from("bloqueios").select("id, dentista_id, data_inicio, data_fim, hora_inicio, hora_fim, motivo").lte("data_inicio", dia).gte("data_fim", dia),
            qs
        ]);
        if (a.error || b.error || s.error) {
            const e = a.error || b.error || s.error;
            if (areaAgenda) areaAgenda.classList.remove("trocando");
            if (/JWT|token/i.test(e.message || "")) { telaLogin("Sua sessão expirou. Entre de novo."); return; }
            avisar(mensagemErro(e), "erro");
            return;
        }
        est.agenda = a.data;
        est.bloqueios = b.data;
        est.semana = { inicio: inicioSemana, linhas: s.data };
        desenhar();
    }

    /* ---------- desenho ---------- */

    function desenhar() {
        if (!areaAgenda) return;
        const ehHoje = iso(est.dia) === iso(hoje());
        tituloDia.textContent = (ehHoje ? "Hoje · " : "") + dataLonga(est.dia);
        campoData.atualizar();

        // semana
        areaSemana.replaceChildren(...Array.from({ length: 7 }, (_, i) => {
            const d = somaDias(est.semana.inicio, i);
            const n = est.semana.linhas.filter((x) => x.data === iso(d) && (est.filtro === "todos" || x.dentista_id === est.filtro)).length;
            return el("button", { type: "button", class: "pn-semana-dia" + (iso(d) === iso(est.dia) ? " ativo" : "") + (iso(d) === iso(hoje()) ? " hoje" : ""), onclick: () => irParaDia(d), "aria-label": `${dataLonga(d)}: ${n} consultas` },
                el("small", { text: SEMANA[d.getDay()] }), el("strong", { text: d.getDate() }), el("span", { class: "pn-semana-n", text: n ? `${n} consulta${n > 1 ? "s" : ""}` : "—" }));
        }));

        // quais dentistas mostrar
        const colunas = est.filtro === "todos" ? est.dentistas.filter((d) => d.ativo) : est.dentistas.filter((d) => d.id === est.filtro);
        const doDia = est.agenda.filter((a) => colunas.some((c) => c.id === a.dentista_id));

        // resumo
        const conta = (st) => doDia.filter((a) => a.status === st).length;
        const ativos = doDia.filter((a) => a.status !== "cancelado").length;
        const plural = (n, um, varios) => (n === 1 ? um : varios);
        areaResumo.replaceChildren(...[
            el("span", { class: "pn-chip" }, el("b", { text: ativos }), plural(ativos, " consulta", " consultas")),
            conta("marcado") ? el("span", { class: "pn-chip st-marcado" }, el("b", { text: conta("marcado") }), " a confirmar") : null,
            conta("confirmado") ? el("span", { class: "pn-chip st-confirmado" }, el("b", { text: conta("confirmado") }), plural(conta("confirmado"), " confirmada", " confirmadas")) : null,
            conta("atendido") ? el("span", { class: "pn-chip st-atendido" }, el("b", { text: conta("atendido") }), plural(conta("atendido"), " atendida", " atendidas")) : null,
            conta("faltou") ? el("span", { class: "pn-chip st-faltou" }, el("b", { text: conta("faltou") }), plural(conta("faltou"), " falta", " faltas")) : null].filter(Boolean));

        // agenda
        const exp = expediente(est.dia);
        const clinicaFechada = est.bloqueios.find((b) => !b.dentista_id && !b.hora_inicio);
        areaAgenda.className = "pn-agenda" + (colunas.length > 1 ? " duas" : "");
        areaAgenda.replaceChildren(...colunas.map((dent) => {
            const minhas = doDia.filter((a) => a.dentista_id === dent.id);
            const ativas = minhas.filter((a) => a.status !== "cancelado");
            const canceladas = minhas.filter((a) => a.status === "cancelado");
            const bloqDia = est.bloqueios.filter((b) => !b.dentista_id || b.dentista_id === dent.id);
            const fechadoInteiro = bloqDia.find((b) => !b.hora_inicio);

            // horários a mostrar: grade do expediente + qualquer encaixe fora dela
            const mins = new Set();
            if (exp) for (let m = exp.abre; m < exp.fecha; m += 30) mins.add(m);
            ativas.forEach((a) => mins.add(paraMin(a.horario)));
            const linhas = [...mins].sort((x, y) => x - y).map((m) => {
                const h = hhmm(m);
                const aqui = ativas.filter((a) => paraMin(a.horario) === m);
                const almoco = exp && exp.almoco && m >= exp.almoco[0] && m < exp.almoco[1];
                const bloq = bloqDia.find((b) => !b.hora_inicio || (m >= paraMin(b.hora_inicio) && m < paraMin(b.hora_fim)));
                const passou = iso(est.dia) < iso(hoje()) || (iso(est.dia) === iso(hoje()) && m + 30 <= new Date().getHours() * 60 + new Date().getMinutes());
                let conteudo;
                if (aqui.length) conteudo = aqui.map(cartao);
                else if (bloq) conteudo = el("div", { class: "pn-vazio pn-bloqueado" }, ic("fa-solid fa-lock"), " ", bloq.motivo || "Fechado");
                else if (almoco) conteudo = el("div", { class: "pn-vazio pn-almoco" }, "Almoço");
                else if (!passou) conteudo = el("button", { type: "button", class: "pn-vazio pn-livre", onclick: () => janelaNovo({ dentista: dent.id, data: est.dia, horario: h }) }, ic("fa-solid fa-plus"), " Livre");
                else conteudo = el("div", { class: "pn-vazio" }, passou ? "" : "Livre");
                const linha = el("div", { class: "pn-linha" + (passou ? " passou" : "") }, el("span", { class: "pn-hora", text: horaTexto(h) }), el("div", { class: "pn-celula" }, conteudo));
                linha.dataset.min = m;
                return linha;
            });
            // manhã (até o almoço) e tarde lado a lado, para aproveitar a largura e rolar menos
            const CORTE = 780;   // 13h
            const manha = linhas.filter((l) => +l.dataset.min < CORTE), tarde = linhas.filter((l) => +l.dataset.min >= CORTE);
            const blocoHorarios = manha.length && tarde.length
                ? el("div", { class: "pn-linhas pn-periodos" },
                    el("div", { class: "pn-periodo" }, el("h3", { class: "pn-periodo-titulo" }, ic("fa-regular fa-sun"), "Manhã"), manha),
                    el("div", { class: "pn-periodo" }, el("h3", { class: "pn-periodo-titulo" }, ic("fa-solid fa-cloud-sun"), "Tarde"), tarde))
                : el("div", { class: "pn-linhas" }, linhas);

            return el("section", { class: "pn-coluna", "aria-label": `Agenda de ${dent.curto}` },
                el("h2", { class: "pn-coluna-titulo" }, dent.curto, el("small", { text: `${ativas.length} consulta${ativas.length === 1 ? "" : "s"}` })),
                !exp && !ativas.length ? el("p", { class: "pn-fechado", text: "Clínica fechada neste dia." }) :
                fechadoInteiro && !ativas.length ? el("p", { class: "pn-fechado" }, ic("fa-solid fa-lock"), " ", fechadoInteiro.motivo || "Dia fechado") :
                blocoHorarios,
                canceladas.length ? el("details", { class: "pn-canceladas" }, el("summary", { text: `${canceladas.length} cancelada${canceladas.length > 1 ? "s" : ""}` }), canceladas.map(cartao)) : null);
        }));
        if (clinicaFechada && !colunas.length) areaAgenda.append(el("p", { class: "pn-fechado", text: clinicaFechada.motivo || "Clínica fechada" }));
        areaAgenda.classList.remove("trocando");
        if (est.animar) { est.animar = false; suavizar(tituloDia, ...areaAgenda.children); }
    }

    function cartao(a) {
        const st = STATUS[a.status];
        const novo = a.origem === "site" && Date.now() - new Date(a.criado_em).getTime() < 24 * 3600 * 1000;
        // cartão enxuto: só o nome e o serviço. A situação aparece pela cor da faixa da esquerda
        // (e no texto para leitores de tela); telefone, origem e anotação ficam na ficha, ao clicar.
        return el("button", { type: "button", class: `pn-cartao st-${a.status}` + (novo ? " novo-site" : ""), onclick: () => janelaDetalhe(a),
            "aria-label": `${a.paciente_nome}, ${nomeTratamento(a.tratamento_id)}, ${st.nome}`, title: st.nome },
            el("strong", { class: "pn-cartao-nome", text: a.paciente_nome }),
            el("span", { class: "pn-cartao-servico" }, ic("fa-solid fa-tooth"), nomeTratamento(a.tratamento_id)));
    }

    /* ---------- janelas ---------- */

    let focoAntes = null;
    function abrirJanela(titulo, ...conteudo) {
        focoAntes = document.activeElement;
        janela.classList.remove("larga");                 // a tela Pacientes pede a janela larga logo depois de abrir
        janelaTitulo.textContent = titulo;
        janelaCorpo.replaceChildren(...conteudo.filter((c) => c != null && c !== false));
        clearTimeout(saidaJanela);
        janela.hidden = false;
        janela.inert = false;
        void janela.offsetWidth;                         // garante que a janela parte do estado "apagado" antes de aparecer
        janela.classList.add("aberta");
        const primeiro = janelaCorpo.querySelector("input, select, textarea, button");
        (primeiro || janela.querySelector(".pn-janela-fechar")).focus();
    }
    let saidaJanela = null;
    function fecharJanela() {
        if (janela.hidden) return;
        janela.inert = true;                              // enquanto some, o Tab não cai mais nela
        janela.classList.remove("aberta");              // a janela some devagar (ver painel.css) e só depois é escondida
        clearTimeout(saidaJanela);
        saidaJanela = setTimeout(() => { if (!janela.classList.contains("aberta")) janela.hidden = true; }, SEM_MOVIMENTO ? 0 : 400);  // espera o fundo clarear (0,4s)
        if (focoAntes && focoAntes.isConnected) focoAntes.focus();
    }
    janela.querySelector(".pn-janela-fechar").addEventListener("click", fecharJanela);
    janela.addEventListener("click", (e) => { if (e.target === janela) fecharJanela(); });
    document.addEventListener("keydown", (e) => {
        if (janela.hidden) return;
        if (e.key === "Escape") fecharJanela();
        if (e.key === "Tab") {
            const f = [...janela.querySelectorAll("button:not([disabled]), a[href], input:not([disabled]), select, textarea, summary")].filter((x) => x.offsetParent);
            if (!f.length) return;
            if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
            else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
        }
    });

    const campo = (rotulo, controle, dica) => el("label", { class: "pn-campo" }, el("span", { text: rotulo }), controle, dica ? el("small", { text: dica }) : null);

    async function atualizar(id, mudancas, msg) {
        const { error } = await db.from("agendamentos").update(mudancas).eq("id", id);
        if (error) { avisar(mensagemErro(error), "erro"); return false; }
        avisar(msg);
        await carregar();
        return true;
    }

    /* detalhe de uma consulta */
    function janelaDetalhe(a) {
        const d = deIso(a.data);
        const texto = `Olá, ${a.paciente_nome.split(" ")[0]}! Aqui é do Centro Odontológico Imperial. ` +
            `Passando para confirmar sua consulta de ${nomeTratamento(a.tratamento_id)} com ${nomeDentista(a.dentista_id)} ` +
            `na ${dataLonga(d).toLowerCase()}, às ${horaTexto(a.horario)}. Podemos confirmar?`;

        const obs = el("textarea", { rows: "2", maxlength: "300", placeholder: "Ex.: vem com a mãe, remarcou por telefone…" });
        obs.value = a.observacao || "";

        const botaoStatus = (st, rotulo, classe) => el("button", { type: "button", class: `pn-botao ${classe || ""}` + (a.status === st ? " atual" : ""), disabled: a.status === st,
            onclick: async () => { if (await atualizar(a.id, { status: st }, `${a.paciente_nome}: ${STATUS[st].nome.toLowerCase()}.`)) fecharJanela(); } }, ic(STATUS[st].icone), rotulo);

        const cancelada = a.status === "cancelado";
        const acoesStatus = el("div", { class: "pn-grade-botoes" },
            MODO === "recepcao" && !cancelada ? botaoStatus("confirmado", "Confirmar", "st-confirmado") : null,
            !cancelada ? botaoStatus("atendido", "Atendido", "st-atendido") : null,
            !cancelada ? botaoStatus("faltou", "Faltou", "st-faltou") : null,
            cancelada ? botaoStatus("marcado", "Reativar consulta") : null);

        const painelConsulta = el("div", { class: "pn-aba-painel", id: "pn-aba-consulta", role: "tabpanel" },
            el("dl", { class: "pn-ficha" },
                el("dt", { text: "Situação" }), el("dd", null, el("span", { class: `pn-status st-${a.status}` }, ic(STATUS[a.status].icone), STATUS[a.status].nome)),
                el("dt", { text: "Quando" }), el("dd", { text: `${dataLonga(d)} · ${horaTexto(a.horario)}` }),
                el("dt", { text: "Dentista" }), el("dd", { text: nomeDentista(a.dentista_id) }),
                el("dt", { text: "Tratamento" }), el("dd", { text: nomeTratamento(a.tratamento_id) }),
                el("dt", { text: "WhatsApp" }), el("dd", null, el("a", { href: linkWhats(a.paciente_telefone), target: "_blank", rel: "noopener" }, a.paciente_telefone)),
                el("dt", { text: "Marcado" }), el("dd", { text: `${a.origem === "site" ? "Pelo site" : "Pela recepção"} em ${new Date(a.criado_em).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}` })),
            el("a", { class: "pn-botao pn-botao-whats pn-largo", href: linkWhats(a.paciente_telefone, cancelada ? "" : texto), target: "_blank", rel: "noopener" }, ic("fa-brands fa-whatsapp"), cancelada ? "Abrir conversa no WhatsApp" : "Mandar confirmação pelo WhatsApp"),
            el("h3", { class: "pn-sub", text: "Mudar situação" }), acoesStatus,
            el("h3", { class: "pn-sub", text: "Anotação" }), obs,
            el("button", { type: "button", class: "pn-botao", onclick: () => atualizar(a.id, { observacao: obs.value.trim() || null }, "Anotação salva.") }, ic("fa-regular fa-floppy-disk"), "Salvar anotação"),
            MODO === "recepcao" && a.status !== "cancelado" ? el("div", { class: "pn-rodape-janela" },
                el("button", { type: "button", class: "pn-botao", onclick: () => janelaRemarcar(a) }, ic("fa-regular fa-calendar"), "Remarcar"),
                el("button", { type: "button", class: "pn-botao pn-perigo", onclick: async () => {
                    if (!confirm(`Cancelar a consulta de ${a.paciente_nome}? O horário volta a ficar livre.`)) return;
                    if (await atualizar(a.id, { status: "cancelado" }, "Consulta cancelada. O horário ficou livre.")) fecharJanela();
                } }, ic("fa-solid fa-ban"), "Cancelar consulta")) : null);
        abrirJanela(a.paciente_nome, ...abasDaFicha(a, painelConsulta));
    }

    /* ---------- aba "Ficha do paciente": todas as consultas da pessoa (mesmo telefone) ---------- */

    async function buscarHistorico(a) {
        const r = await db.rpc("historico_paciente", { p_agendamento: a.id });
        if (!r.error) return r.data || [];
        // sem a função do banco (SQL 04 ainda não rodado): usa o que a conta já pode ver, pelo mesmo telefone
        const r2 = await db.from("agendamentos").select("id, data, horario, dentista_id, tratamento_id, status, origem, observacao")
            .eq("paciente_telefone", a.paciente_telefone).order("data", { ascending: false });
        if (r2.error) throw r2.error;
        return r2.data || [];
    }

    function abasDaFicha(a, painelConsulta) {
        const contador = el("small", { class: "pn-aba-contador" });
        const painelFicha = el("div", { class: "pn-aba-painel", id: "pn-aba-ficha", role: "tabpanel", hidden: true },
            el("p", { class: "pn-carregando", text: "Carregando a ficha…" }));
        const aba = (rotulo, icone, painel, ativa, extra) => el("button", { type: "button", role: "tab", class: "pn-aba" + (ativa ? " ativa" : ""),
            "aria-selected": ativa ? "true" : "false", "aria-controls": painel.id, onclick: (e) => {
                barra.querySelectorAll(".pn-aba").forEach((b) => { const sim = b === e.currentTarget; b.classList.toggle("ativa", sim); b.setAttribute("aria-selected", sim ? "true" : "false"); });
                painelConsulta.hidden = painel !== painelConsulta; painelFicha.hidden = painel !== painelFicha;
                suavizar(painel);
            } }, ic(icone), rotulo, extra || null);
        const barra = el("div", { class: "pn-abas", role: "tablist", "aria-label": "Informações" },
            aba("Consulta", "fa-regular fa-calendar-check", painelConsulta, true),
            aba("Ficha do paciente", "fa-regular fa-folder-open", painelFicha, false, contador));

        buscarHistorico(a).then((lista) => {
            const chave = (x) => `${x.data} ${x.horario.slice(0, 5)}`;
            const agora = chave(a);
            const antes = lista.filter((x) => x.id !== a.id && chave(x) < agora);
            const depois = lista.filter((x) => x.id !== a.id && chave(x) > agora && x.status !== "cancelado").sort((x, y) => (chave(x) > chave(y) ? 1 : -1));
            const veio = antes.filter((x) => x.status === "atendido");
            const faltas = antes.filter((x) => x.status === "faltou").length;
            const vez = veio.length + 1;
            contador.textContent = veio.length ? `${vez}ª vez` : "1ª vez";
            contador.classList.toggle("primeira", !veio.length);

            const dataCurta = (s) => { const d = deIso(s); return `${dd(d.getDate())}/${dd(d.getMonth() + 1)}/${d.getFullYear()}`; };
            const ultima = veio[0];
            const resumo = el("div", { class: "pn-resumo-ficha" + (veio.length ? "" : " primeira") },
                el("strong", { text: veio.length ? `${vez}ª consulta na clínica` : "Primeira vez na clínica" }),
                el("span", { text: veio.length
                    ? `Já veio ${veio.length} ${veio.length === 1 ? "vez" : "vezes"} · última em ${dataCurta(ultima.data)} com ${nomeDentista(ultima.dentista_id)} (${nomeTratamento(ultima.tratamento_id)})`
                    : antes.length ? "Ainda não compareceu a nenhuma consulta anterior." : "Não há consultas anteriores com este telefone." }),
                faltas ? el("span", { class: "pn-resumo-faltas" }, ic("fa-solid fa-user-xmark"), ` ${faltas} falta${faltas > 1 ? "s" : ""} anterior${faltas > 1 ? "es" : ""}`) : null);

            const anotacoes = antes.filter((x) => x.observacao);
            const item = (x) => el("li", { class: `pn-hist st-${x.status}` },
                el("div", { class: "pn-hist-topo" },
                    el("strong", { text: `${dataCurta(x.data)} · ${horaTexto(x.horario)}` }),
                    el("span", { class: `pn-status st-${x.status}` }, ic(STATUS[x.status].icone), STATUS[x.status].nome)),
                el("span", { class: "pn-hist-info", text: `${nomeTratamento(x.tratamento_id)} · ${nomeDentista(x.dentista_id)}` }),
                x.observacao ? el("span", { class: "pn-hist-obs" }, ic("fa-regular fa-note-sticky"), x.observacao) : null);

            const cadastro = el("div", { class: "pn-cadastro-resumo" }, el("p", { class: "pn-carregando", text: "Carregando cadastro…" }));
            painelFicha.replaceChildren(resumo, cadastro,
                anotacoes.length ? el("h3", { class: "pn-sub", text: "Anotações de consultas anteriores" }) : null,
                anotacoes.length ? el("ul", { class: "pn-hist-anotacoes" }, ...anotacoes.slice(0, 5).map((x) => el("li", null, el("small", { text: dataCurta(x.data) }), x.observacao))) : null,
                depois.length ? el("h3", { class: "pn-sub", text: "Próximas consultas" }) : null,
                depois.length ? el("ul", { class: "pn-hist-lista" }, ...depois.map(item)) : null,
                el("h3", { class: "pn-sub", text: antes.length ? `Consultas anteriores (${antes.length})` : "Consultas anteriores" }),
                antes.length ? el("ul", { class: "pn-hist-lista" }, ...antes.map(item)) : el("p", { class: "pn-vazio-ficha", text: "Nenhuma consulta anterior." }));
            preencherCadastroResumo(cadastro, a);
        }).catch((e) => {
            contador.textContent = "";
            painelFicha.replaceChildren(el("p", { class: "pn-erro", text: mensagemErro(e) }));
        });

        return [barra, painelConsulta, painelFicha];
    }

    /* ---------- cadastro de pacientes (botão "Pacientes") ---------- */

    const chaveTel = (t) => soDigitos(t).slice(-10);
    const dataBR = (s) => { if (!s) return ""; const d = deIso(s); return `${dd(d.getDate())}/${dd(d.getMonth() + 1)}/${d.getFullYear()}`; };
    const idade = (s) => { if (!s) return null; const n = deIso(s), h = new Date(); let i = h.getFullYear() - n.getFullYear(); if (h < new Date(h.getFullYear(), n.getMonth(), n.getDate())) i--; return i; };
    const semCadastro = (e) => e && (e.code === "PGRST202" || e.code === "42P01" || e.code === "PGRST205" || /could not find|does not exist/i.test(e.message || ""));

    async function lerCadastro(chave) {
        const { data, error } = await db.from("pacientes").select("chave, nome, telefone, nascimento, email, saude, medicamentos, observacoes, atualizado_em, atualizado_por").eq("chave", chave).maybeSingle();
        if (error) throw error;
        return data;
    }

    // dentro da aba "Ficha do paciente" da consulta: mostra o que está no cadastro e leva à ficha completa
    async function preencherCadastroResumo(caixa, a) {
        const chave = chaveTel(a.paciente_telefone);
        const abrir = el("button", { type: "button", class: "pn-botao pn-largo", onclick: () => janelaFichaPaciente(chave, { nome: a.paciente_nome, telefone: a.paciente_telefone }, () => janelaDetalhe(a)) },
            ic("fa-regular fa-pen-to-square"), "Abrir e editar a ficha completa");
        try {
            const c = await lerCadastro(chave);
            const linhas = c ? [
                c.nascimento ? ["Nascimento", `${dataBR(c.nascimento)} (${idade(c.nascimento)} anos)`] : null,
                c.saude ? ["Saúde / alergias", c.saude] : null,
                c.medicamentos ? ["Medicamentos", c.medicamentos] : null,
                c.observacoes ? ["Observações", c.observacoes] : null
            ].filter(Boolean) : [];
            caixa.replaceChildren(
                el("h3", { class: "pn-sub", text: "Cadastro do paciente" }),
                linhas.length ? el("dl", { class: "pn-ficha pn-cadastro-dl" }, ...linhas.flatMap(([k, v]) => [el("dt", { text: k }), el("dd", { text: v })]))
                    : el("p", { class: "pn-vazio-ficha", text: c ? "Cadastro sem informações extras ainda." : "Este paciente ainda não tem cadastro preenchido." }),
                abrir);
        } catch (e) {
            caixa.replaceChildren(semCadastro(e) ? el("p", { class: "pn-vazio-ficha", text: "O cadastro de pacientes ainda não foi ligado no banco (SQL 05)." }) : el("p", { class: "pn-erro", text: mensagemErro(e) }));
        }
    }

    function janelaPacientes(buscaInicial = "") {
        const busca = el("input", { type: "search", placeholder: "Buscar por nome ou telefone…", autocomplete: "off", "aria-label": "Buscar paciente" });
        busca.value = buscaInicial;
        const info = el("p", { class: "pn-pac-info" });
        const lista = el("div", { class: "pn-pac-lista" }, el("p", { class: "pn-carregando", text: "Carregando pacientes…" }));
        let pedido = 0, espera = null;

        async function carregarLista() {
            const meu = ++pedido;
            const { data, error } = await db.rpc("lista_pacientes", { p_busca: busca.value.trim() || null });
            if (meu !== pedido) return;
            if (error) {
                lista.replaceChildren(el("p", { class: "pn-erro", text: semCadastro(error) ? "Falta ligar o cadastro de pacientes no banco: rode o arquivo 05-cadastro-pacientes.sql (pasta Banco de dados) no Supabase." : mensagemErro(error) }));
                return;
            }
            info.textContent = data.length ? `${data.length} paciente${data.length > 1 ? "s" : ""}${busca.value.trim() ? " encontrado" + (data.length > 1 ? "s" : "") : ""}` : "";
            lista.replaceChildren(...(data.length ? data.map((p) => el("button", { type: "button", class: "pn-pac", onclick: () => janelaFichaPaciente(p.chave, p, () => janelaPacientes(busca.value)) },
                el("span", { class: "pn-pac-avatar", "aria-hidden": "true", text: p.nome.trim().split(/\s+/).map((x) => x[0]).slice(0, 2).join("").toUpperCase() }),
                el("span", { class: "pn-pac-texto" },
                    el("strong", { text: p.nome }),
                    el("small", null, ic("fa-brands fa-whatsapp"), " ", p.telefone)),
                el("span", { class: "pn-pac-dados" },
                    el("span", { class: "pn-pac-vezes" + (p.atendidas ? "" : " primeira"), text: p.atendidas ? `${p.atendidas} ${p.atendidas > 1 ? "consultas" : "consulta"}` : "Ainda não veio" }),
                    p.proxima ? el("small", null, ic("fa-regular fa-calendar"), ` Próxima: ${dataBR(p.proxima)}`)
                        : p.ultima ? el("small", null, `Última: ${dataBR(p.ultima)}`) : null),
                p.tem_ficha ? el("i", { class: "fa-solid fa-file-medical pn-pac-ficha", title: "Tem cadastro preenchido", "aria-label": "Tem cadastro preenchido" }) : null))
                : [el("p", { class: "pn-vazio-ficha", text: busca.value.trim() ? "Nenhum paciente encontrado com essa busca." : "Nenhum paciente ainda." })]));
        }
        busca.addEventListener("input", () => { clearTimeout(espera); espera = setTimeout(carregarLista, 250); });

        abrirJanela("Pacientes", el("div", { class: "pn-pac-busca" }, ic("fa-solid fa-magnifying-glass"), busca), info, lista);
        janela.classList.add("larga");
        busca.focus();
        carregarLista();
    }

    function janelaFichaPaciente(chave, base, voltar) {
        const voltarBotao = voltar ? el("button", { type: "button", class: "pn-botao pn-voltar", onclick: voltar }, ic("fa-solid fa-arrow-left"), "Voltar") : null;
        const corpo = el("div", { class: "pn-ficha-completa" }, el("p", { class: "pn-carregando", text: "Carregando ficha…" }));
        abrirJanela(base.nome || "Paciente", voltarBotao, corpo);
        janela.classList.add("larga");

        Promise.all([lerCadastro(chave).catch((e) => { if (semCadastro(e)) return { faltaSql: true }; throw e; }), db.rpc("historico_por_chave", { p_chave: chave })]).then(([c, h]) => {
            if (c && c.faltaSql) { corpo.replaceChildren(el("p", { class: "pn-erro", text: "Falta ligar o cadastro de pacientes no banco: rode o arquivo 05-cadastro-pacientes.sql (pasta Banco de dados) no Supabase." })); return; }
            const hist = h.error ? [] : (h.data || []);
            const cad = c || {};
            const campoTexto = (rotulo, valor, attrs) => { const i = el(attrs && attrs.rows ? "textarea" : "input", { ...attrs }); i.value = valor || ""; return [campo(rotulo, i), i]; };
            const [cNome, iNome] = campoTexto("Nome completo", cad.nome || base.nome, { type: "text", maxlength: "80", required: true });
            const [cNasc, iNasc] = campoTexto("Data de nascimento", cad.nascimento, { type: "date" });
            const [cEmail, iEmail] = campoTexto("E-mail", cad.email, { type: "email", maxlength: "120" });
            const [cSaude, iSaude] = campoTexto("Saúde e alergias", cad.saude, { rows: "3", maxlength: "1000", placeholder: "Ex.: alergia a penicilina, hipertenso, diabético, gestante…" });
            const [cMed, iMed] = campoTexto("Medicamentos em uso", cad.medicamentos, { rows: "2", maxlength: "1000", placeholder: "Ex.: losartana 50 mg, AAS…" });
            const [cObs, iObs] = campoTexto("Observações gerais", cad.observacoes, { rows: "4", maxlength: "3000", placeholder: "Ex.: tem medo de agulha, prefere manhã, plano de tratamento…" });
            const telefone = cad.telefone || base.telefone;
            const erro = el("p", { class: "pn-erro", role: "alert" });
            const salvar = el("button", { type: "submit", class: "pn-botao pn-botao-ouro pn-largo" }, ic("fa-regular fa-floppy-disk"), "Salvar ficha");
            const quando = el("p", { class: "pn-pac-info", text: cad.atualizado_em ? `Última alteração: ${new Date(cad.atualizado_em).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}${cad.atualizado_por ? " · " + cad.atualizado_por : ""}` : "Ficha ainda não salva." });
            const form = el("form", { class: "pn-form pn-form-ficha" },
                el("div", { class: "pn-ficha-linha" }, cNome, cNasc),
                el("div", { class: "pn-ficha-linha" },
                    campo("WhatsApp / telefone", el("a", { class: "pn-ficha-tel", href: linkWhats(telefone), target: "_blank", rel: "noopener" }, ic("fa-brands fa-whatsapp"), " ", telefone)),
                    cEmail),
                cSaude, cMed, cObs, erro, salvar, quando);
            form.addEventListener("submit", async (e) => {
                e.preventDefault();
                erro.textContent = "";
                if (iNome.value.trim().length < 2) { erro.textContent = "Digite o nome do paciente."; iNome.focus(); return; }
                salvar.disabled = true;
                const { error } = await db.from("pacientes").upsert({
                    chave, telefone, nome: iNome.value.trim().replace(/\s+/g, " "), nascimento: iNasc.value || null,
                    email: iEmail.value.trim() || null, saude: iSaude.value.trim() || null,
                    medicamentos: iMed.value.trim() || null, observacoes: iObs.value.trim() || null
                }, { onConflict: "chave" });
                salvar.disabled = false;
                if (error) { erro.textContent = mensagemErro(error); return; }
                janelaTitulo.textContent = iNome.value.trim();
                quando.textContent = `Salvo agora · ${new Date().toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}`;
                avisar("Ficha salva.");
            });

            const hj = iso(hoje());
            const veio = hist.filter((x) => x.status === "atendido").length;
            const faltas = hist.filter((x) => x.status === "faltou").length;
            const item = (x) => el("li", { class: `pn-hist st-${x.status}` },
                el("div", { class: "pn-hist-topo" },
                    el("strong", { text: `${dataBR(x.data)} · ${horaTexto(x.horario)}` }),
                    el("span", { class: `pn-status st-${x.status}` }, ic(STATUS[x.status].icone), STATUS[x.status].nome)),
                el("span", { class: "pn-hist-info", text: `${nomeTratamento(x.tratamento_id)} · ${nomeDentista(x.dentista_id)}` }),
                x.observacao ? el("span", { class: "pn-hist-obs" }, ic("fa-regular fa-note-sticky"), x.observacao) : null);
            const futuras = hist.filter((x) => x.data >= hj && x.status !== "cancelado").reverse();
            const passadas = hist.filter((x) => !(x.data >= hj && x.status !== "cancelado"));
            const lado = el("aside", { class: "pn-ficha-historico" },
                el("div", { class: "pn-resumo-ficha" + (veio ? "" : " primeira") },
                    el("strong", { text: veio ? `Veio ${veio} ${veio > 1 ? "vezes" : "vez"}` : "Ainda não veio" }),
                    el("span", { text: `${hist.length} consulta${hist.length === 1 ? "" : "s"} no total` }),
                    faltas ? el("span", { class: "pn-resumo-faltas" }, ic("fa-solid fa-user-xmark"), ` ${faltas} falta${faltas > 1 ? "s" : ""}`) : null),
                futuras.length ? el("h3", { class: "pn-sub", text: "Próximas consultas" }) : null,
                futuras.length ? el("ul", { class: "pn-hist-lista" }, ...futuras.map(item)) : null,
                el("h3", { class: "pn-sub", text: "Histórico de consultas" }),
                passadas.length ? el("ul", { class: "pn-hist-lista" }, ...passadas.map(item)) : el("p", { class: "pn-vazio-ficha", text: "Nenhuma consulta anterior." }),
                MODO === "recepcao" ? el("button", { type: "button", class: "pn-botao pn-largo", onclick: () => janelaNovoComPaciente(iNome.value.trim() || base.nome, telefone) }, ic("fa-solid fa-plus"), "Marcar nova consulta") : null);
            corpo.replaceChildren(form, lado);
        }).catch((e) => corpo.replaceChildren(el("p", { class: "pn-erro", text: mensagemErro(e) })));
    }

    // abre "Nova consulta" já com nome e telefone do paciente
    function janelaNovoComPaciente(nome, telefone) {
        janelaNovo();
        const campos = janelaCorpo.querySelectorAll("input[type=text], input[type=tel]");
        if (campos[0]) campos[0].value = nome || "";
        if (campos[1]) campos[1].value = telefone || "";
    }

    /* horários livres de um dentista num dia (para nova consulta e remarcar) */
    async function horariosLivres(dentista, data, ignorarId) {
        const exp = expediente(data);
        if (!exp) return [];
        const [a, b] = await Promise.all([
            db.from("agendamentos").select("id, horario").eq("dentista_id", dentista).eq("data", iso(data)).neq("status", "cancelado"),
            db.from("bloqueios").select("dentista_id, hora_inicio, hora_fim").lte("data_inicio", iso(data)).gte("data_fim", iso(data))
        ]);
        if (a.error || b.error) throw a.error || b.error;
        const ocupados = new Set(a.data.filter((x) => x.id !== ignorarId).map((x) => x.horario.slice(0, 5)));
        const bloq = b.data.filter((x) => !x.dentista_id || x.dentista_id === dentista);
        const ehHoje = iso(data) === iso(hoje());
        const agora = new Date().getHours() * 60 + new Date().getMinutes();
        const livres = [];
        for (let m = exp.abre; m < exp.fecha; m += 30) {
            if (exp.almoco && m >= exp.almoco[0] && m < exp.almoco[1]) continue;
            if (ehHoje && m <= agora) continue;
            const h = hhmm(m);
            if (ocupados.has(h)) continue;
            if (bloq.some((x) => !x.hora_inicio || (m >= paraMin(x.hora_inicio) && m < paraMin(x.hora_fim)))) continue;
            livres.push(h);
        }
        return livres;
    }

    // seletor de dentista + dia + horário que se atualiza sozinho
    function seletorHorario({ dentistas, dentista, data, horario, ignorarId }) {
        const selDent = el("select", null, ...dentistas.map((id) => el("option", { value: id, text: nomeDentista(id) })));
        if (dentista) selDent.value = dentista;
        const inData = el("input", { type: "date", value: iso(data || hoje()), min: iso(hoje()) });
        const selHora = el("select", { required: true });
        const encaixe = el("input", { type: "time", step: "1800" });
        const dicaHora = el("small");
        async function recarregar(preferir) {
            selHora.replaceChildren(el("option", { value: "", text: "Carregando…" }));
            try {
                const d = deIso(inData.value);
                const livres = await horariosLivres(selDent.value, d, ignorarId);
                selHora.replaceChildren(el("option", { value: "", text: livres.length ? "Escolha o horário" : "Nenhum horário livre" }),
                    ...livres.map((h) => el("option", { value: h, text: horaTexto(h) })));
                if (preferir && livres.includes(preferir)) selHora.value = preferir;
                dicaHora.textContent = expediente(d) ? "" : "A clínica não abre neste dia. Use o encaixe, se precisar.";
            } catch (e) { selHora.replaceChildren(el("option", { value: "", text: "Erro ao carregar" })); }
        }
        selDent.addEventListener("change", () => recarregar(selHora.value));
        inData.addEventListener("change", () => recarregar(selHora.value));
        recarregar(horario);
        return {
            elementos: [
                dentistas.length > 1 ? campo("Dentista", selDent) : null,
                campo("Dia", inData),
                el("label", { class: "pn-campo" }, el("span", { text: "Horário" }), selHora, dicaHora),
                el("details", { class: "pn-encaixe" }, el("summary", { text: "Encaixe fora da grade" }),
                    campo("Horário do encaixe", encaixe, "Use só se precisar marcar fora dos horários livres (ex.: no almoço)."))
            ],
            valor: () => ({ dentista: selDent.value, data: inData.value, horario: encaixe.value || selHora.value }),
            selDent
        };
    }

    /* nova consulta (recepção) */
    function janelaNovo(pre = {}) {
        const selTrat = el("select", { required: true });
        const nome = el("input", { type: "text", maxlength: "80", autocomplete: "off", required: true });
        const tel = el("input", { type: "tel", inputmode: "numeric", placeholder: "(17) 99999-9999", required: true });
        tel.addEventListener("input", () => {
            const d = soDigitos(tel.value).slice(0, 11);
            tel.value = d.length <= 2 ? (d ? `(${d}` : "") : d.length <= 7 ? `(${d.slice(0, 2)}) ${d.slice(2)}` : `(${d.slice(0, 2)}) ${d.slice(2, d.length === 11 ? 7 : 6)}-${d.slice(d.length === 11 ? 7 : 6)}`;
        });
        const obs = el("textarea", { rows: "2", maxlength: "300" });
        const sel = seletorHorario({ dentistas: MODO === "dentista" ? [est.perfil.dentista_id] : est.dentistas.filter((d) => d.ativo).map((d) => d.id), dentista: pre.dentista || (est.filtro !== "todos" ? est.filtro : null), data: pre.data || est.dia, horario: pre.horario });
        const encherTrat = () => {
            const lista = est.tratamentos.filter((t) => t.dentistas.includes(sel.selDent.value));
            const antes = selTrat.value;
            selTrat.replaceChildren(...lista.map((t) => el("option", { value: t.id, text: t.nome })));
            selTrat.value = lista.some((t) => t.id === antes) ? antes : (lista.some((t) => t.id === "avaliacao") ? "avaliacao" : lista[0].id);
        };
        sel.selDent.addEventListener("change", encherTrat);
        encherTrat();
        const erro = el("p", { class: "pn-erro", role: "alert" });
        const salvar = el("button", { type: "submit", class: "pn-botao pn-botao-ouro pn-largo" }, ic("fa-solid fa-check"), "Marcar consulta");
        const form = el("form", { class: "pn-form" }, ...sel.elementos, campo("Tratamento", selTrat),
            campo("Nome do paciente", nome), campo("WhatsApp / telefone", tel), campo("Anotação (opcional)", obs), erro, salvar);
        form.addEventListener("submit", async (e) => {
            e.preventDefault();
            const v = sel.valor();
            erro.textContent = "";
            if (!v.horario) { erro.textContent = "Escolha um horário."; return; }
            if (nome.value.trim().length < 2) { erro.textContent = "Digite o nome do paciente."; nome.focus(); return; }
            if (soDigitos(tel.value).length < 10) { erro.textContent = "Digite o telefone com DDD."; tel.focus(); return; }
            salvar.disabled = true;
            const { error } = await db.from("agendamentos").insert({
                dentista_id: v.dentista, tratamento_id: selTrat.value, data: v.data, horario: v.horario,
                paciente_nome: nome.value.trim().replace(/\s+/g, " "), paciente_telefone: tel.value.trim(),
                observacao: obs.value.trim() || null, status: "confirmado", origem: "recepcao"
            });
            salvar.disabled = false;
            if (error) { erro.textContent = mensagemErro(error); return; }
            fecharJanela();
            avisar("Consulta marcada.");
            est.dia = deIso(v.data);
            carregar();
        });
        abrirJanela("Nova consulta", form);
        if (pre.horario) nome.focus();
    }

    /* remarcar (recepção) */
    function janelaRemarcar(a) {
        const trat = est.tratamentos.find((t) => t.id === a.tratamento_id);
        const sel = seletorHorario({ dentistas: trat ? trat.dentistas : [a.dentista_id], dentista: a.dentista_id, data: deIso(a.data) < hoje() ? hoje() : deIso(a.data), ignorarId: a.id });
        const erro = el("p", { class: "pn-erro", role: "alert" });
        const salvar = el("button", { type: "submit", class: "pn-botao pn-botao-ouro pn-largo" }, ic("fa-regular fa-calendar-check"), "Remarcar");
        const form = el("form", { class: "pn-form" },
            el("p", { class: "pn-texto", text: `Hoje: ${dataLonga(deIso(a.data))} às ${horaTexto(a.horario)} com ${nomeDentista(a.dentista_id)}.` }),
            ...sel.elementos, erro, salvar);
        form.addEventListener("submit", async (e) => {
            e.preventDefault();
            const v = sel.valor();
            if (!v.horario) { erro.textContent = "Escolha o novo horário."; return; }
            salvar.disabled = true;
            const { error } = await db.from("agendamentos").update({ dentista_id: v.dentista, data: v.data, horario: v.horario, status: "marcado" }).eq("id", a.id);
            salvar.disabled = false;
            if (error) { erro.textContent = mensagemErro(error); return; }
            fecharJanela();
            avisar("Consulta remarcada. Avise o paciente pelo WhatsApp.");
            est.dia = deIso(v.data);
            carregar();
        });
        abrirJanela(`Remarcar · ${a.paciente_nome}`, form);
    }

    /* buscar paciente (recepção) */
    function janelaBusca() {
        const busca = el("input", { type: "search", placeholder: "Nome ou telefone", autocomplete: "off" });
        const lista = el("div", { class: "pn-resultados" });
        let espera;
        busca.addEventListener("input", () => {
            clearTimeout(espera);
            espera = setTimeout(async () => {
                const t = busca.value.trim();
                if (t.length < 2) { lista.replaceChildren(); return; }
                const dig = soDigitos(t);
                let q = db.from("agendamentos").select("id, dentista_id, tratamento_id, data, horario, paciente_nome, paciente_telefone, status, origem, observacao, criado_em")
                    .gte("data", iso(somaDias(hoje(), -60))).order("data").order("horario").limit(30);
                q = dig.length >= 4 && dig.length === t.replace(/[\s()-]/g, "").length
                    ? q.ilike("paciente_telefone", `%${dig.slice(-4)}%`)
                    : q.ilike("paciente_nome", `%${t.replace(/[%_,()]/g, "")}%`);
                const { data, error } = await q;
                if (error) { lista.replaceChildren(el("p", { class: "pn-erro", text: mensagemErro(error) })); return; }
                const filtrados = dig.length >= 4 ? data.filter((x) => soDigitos(x.paciente_telefone).includes(dig)) : data;
                lista.replaceChildren(...(filtrados.length ? filtrados.map((x) => el("button", { type: "button", class: `pn-resultado st-${x.status}`, onclick: () => { fecharJanela(); est.dia = deIso(x.data); carregar().then(() => janelaDetalhe(x)); } },
                    el("strong", { text: x.paciente_nome }),
                    el("span", { text: `${dataLonga(deIso(x.data))} · ${horaTexto(x.horario)} · ${nomeDentista(x.dentista_id)}` }),
                    el("span", { class: `pn-status st-${x.status}` }, STATUS[x.status].nome))) : [el("p", { class: "pn-texto", text: "Nenhuma consulta encontrada (últimos 60 dias e futuras)." })]));
            }, 300);
        });
        abrirJanela("Buscar paciente", campo("Paciente", busca), lista);
    }

    /* fechar dias e horários */
    async function janelaBloqueios() {
        const souDentista = MODO === "dentista";
        const selDent = el("select", null,
            souDentista ? null : el("option", { value: "", text: "Clínica inteira" }),
            ...est.dentistas.filter((d) => !souDentista || d.id === est.perfil.dentista_id).map((d) => el("option", { value: d.id, text: d.curto })));
        const ini = el("input", { type: "date", value: iso(est.dia), min: iso(hoje()), required: true });
        const fim = el("input", { type: "date", value: iso(est.dia), min: iso(hoje()), required: true });
        ini.addEventListener("change", () => { if (fim.value < ini.value) fim.value = ini.value; });
        const inteiro = el("input", { type: "checkbox", checked: true });
        const hIni = el("input", { type: "time", step: "1800", value: "08:00" });
        const hFim = el("input", { type: "time", step: "1800", value: "12:00" });
        const horas = el("div", { class: "pn-duas", hidden: true }, campo("Das", hIni), campo("Até", hFim));
        inteiro.addEventListener("change", () => { horas.hidden = inteiro.checked; });
        const motivo = el("input", { type: "text", maxlength: "60", placeholder: "Ex.: Férias, Feriado, Curso" });
        const erro = el("p", { class: "pn-erro", role: "alert" });
        const salvar = el("button", { type: "submit", class: "pn-botao pn-botao-ouro pn-largo" }, ic("fa-solid fa-lock"), "Fechar");
        const lista = el("div", { class: "pn-bloqueios" }, el("p", { class: "pn-texto", text: "Carregando…" }));

        async function carregarLista() {
            let q = db.from("bloqueios").select("id, dentista_id, data_inicio, data_fim, hora_inicio, hora_fim, motivo").gte("data_fim", iso(hoje())).order("data_inicio");
            const { data, error } = await q;
            if (error) { lista.replaceChildren(el("p", { class: "pn-erro", text: mensagemErro(error) })); return; }
            const fmt = (s) => { const d = deIso(s); return `${dd(d.getDate())}/${dd(d.getMonth() + 1)}`; };
            lista.replaceChildren(...(data.length ? data.map((b) => {
                const podeMexer = !souDentista || b.dentista_id === est.perfil.dentista_id;
                return el("div", { class: "pn-bloqueio" },
                    el("div", null,
                        el("strong", { text: `${b.dentista_id ? nomeDentista(b.dentista_id) : "Clínica inteira"} · ${b.motivo || "Fechado"}` }),
                        el("span", { text: `${b.data_inicio === b.data_fim ? fmt(b.data_inicio) : `${fmt(b.data_inicio)} a ${fmt(b.data_fim)}`}${b.hora_inicio ? ` · ${horaTexto(b.hora_inicio)} às ${horaTexto(b.hora_fim)}` : " · dia inteiro"}` })),
                    podeMexer ? el("button", { type: "button", class: "pn-botao pn-perigo pn-pequeno", onclick: async () => {
                        if (!confirm("Reabrir esse período na agenda?")) return;
                        const { error: e } = await db.from("bloqueios").delete().eq("id", b.id);
                        if (e) { avisar(mensagemErro(e), "erro"); return; }
                        avisar("Período reaberto.");
                        carregarLista(); carregar();
                    } }, "Reabrir") : null);
            }) : [el("p", { class: "pn-texto", text: "Nenhum dia ou horário fechado daqui para a frente." })]));
        }

        const form = el("form", { class: "pn-form" },
            campo("Quem", selDent),
            el("div", { class: "pn-duas" }, campo("De", ini), campo("Até", fim)),
            el("label", { class: "pn-check" }, inteiro, el("span", { text: "Dia inteiro" })),
            horas, campo("Motivo", motivo), erro, salvar);
        form.addEventListener("submit", async (e) => {
            e.preventDefault();
            erro.textContent = "";
            if (!inteiro.checked && (!hIni.value || !hFim.value || hFim.value <= hIni.value)) { erro.textContent = "Confira os horários (o fim precisa ser depois do início)."; return; }
            salvar.disabled = true;
            const { error } = await db.from("bloqueios").insert({
                dentista_id: selDent.value || null, data_inicio: ini.value, data_fim: fim.value,
                hora_inicio: inteiro.checked ? null : hIni.value, hora_fim: inteiro.checked ? null : hFim.value,
                motivo: motivo.value.trim() || null
            });
            salvar.disabled = false;
            if (error) { erro.textContent = mensagemErro(error); return; }
            avisar("Fechado. Esse período não aparece mais para os pacientes.");
            motivo.value = "";
            carregarLista(); carregar();
        });
        abrirJanela("Fechar dias e horários",
            el("p", { class: "pn-texto", text: "Os pacientes não conseguem marcar nos períodos fechados. Consultas já marcadas não são canceladas." }),
            form, el("h3", { class: "pn-sub", text: "Fechados daqui para a frente" }), lista);
        carregarLista();
    }

    /* ---------- atualização automática e avisos de novos agendamentos ---------- */

    async function verificarNovos() {
        let q = db.from("agendamentos").select("paciente_nome, data, horario, dentista_id, criado_em")
            .eq("origem", "site").gt("criado_em", est.ultimaVerificacao).order("criado_em");
        if (MODO === "dentista") q = q.eq("dentista_id", est.perfil.dentista_id);
        const { data, error } = await q;
        if (error || !data) return;
        if (data.length) est.ultimaVerificacao = data[data.length - 1].criado_em;
        data.forEach((x) => avisar(`Novo agendamento pelo site: ${x.paciente_nome} · ${dataLonga(deIso(x.data))} às ${horaTexto(x.horario)}${MODO === "recepcao" ? " · " + nomeDentista(x.dentista_id) : ""}`, "novo"));
        if (data.length && document.hidden) document.title = `(${data.length}) Novo agendamento · Imperial`;
    }
    document.addEventListener("visibilitychange", () => { if (!document.hidden) document.title = document.title.replace(/^\(\d+\) Novo agendamento · Imperial$/, MODO === "recepcao" ? "Recepção · Centro Odontológico Imperial" : "Painel do dentista · Centro Odontológico Imperial"); });

    function iniciarAtualizacao() {
        pararAtualizacao();
        est.timer = setInterval(async () => {
            await verificarNovos();
            if (janela.hidden) carregar();
        }, ATUALIZAR_A_CADA);
    }
    function pararAtualizacao() { if (est.timer) clearInterval(est.timer); est.timer = null; }

    db.auth.onAuthStateChange((evento) => { if (evento === "SIGNED_OUT" && est.perfil) { est.perfil = null; telaLogin(); } });

    iniciar();
})();
