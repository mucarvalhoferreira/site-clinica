/* Centro Odontológico Imperial — agenda online
   O paciente escolhe tratamento → dentista → dia → horário → nome e WhatsApp.

   Enquanto o Supabase não estiver ligado (SUPABASE_URL vazio), a agenda funciona
   em "modo WhatsApp": mostra todos os horários do expediente e, no fim, abre o
   WhatsApp da clínica com o pedido preenchido para a recepção confirmar.
   Quando o banco estiver pronto, cole o endereço e a chave pública abaixo. */
(() => {
    "use strict";

    const SUPABASE_URL = "https://rwoswmtnbtjvqjdtagbt.supabase.co";
    const SUPABASE_KEY = "sb_publishable_PgW3hbQrTPzkc3fiMgyWFA_ahoUH7ZO";   // chave pública (pode ficar no site)
    const TELEFONE_WHATS = "5517997663379";
    const DIAS_A_FRENTE = 30;  // o banco aceita de hoje até 30 dias

    const online = Boolean(SUPABASE_URL && SUPABASE_KEY);

    /* ---------- dados da clínica (iguais ao banco: supabase/01-agenda.sql) ---------- */

    const DENTISTAS = {
        // Código de Ética Odontológica, art. 43: áreas de atuação precedidas da qualificação e com o número do CRO
        sandra: { nome: "Dra. Sandra Cristina", foto: "imagens/Sandra.webp", areas: "Clínica geral · CRO-SP 49856" },
        luciano: { nome: "Dr. Luciano Pedrin", foto: "imagens/luciano.webp", areas: "Especialista em Prótese Dentária · CRO-SP 53216" }
    };

    const TRATAMENTOS = [
        { id: "avaliacao", nome: "Avaliação", detalhe: "Primeira consulta ou não sei qual tratamento", icone: "fa-solid fa-stethoscope", dentistas: ["sandra", "luciano"] },
        { id: "restauracoes", nome: "Restaurações", icone: "fa-solid fa-fill-drip", dentistas: ["sandra", "luciano"] },
        { id: "profilaxia", nome: "Profilaxia (limpeza)", icone: "fa-solid fa-shield-halved", dentistas: ["luciano"] },
        { id: "clareamento", nome: "Clareamento Dental", icone: "fa-solid fa-wand-magic-sparkles", dentistas: ["luciano"] },
        { id: "lentes", nome: "Lentes Dentais", icone: "fa-solid fa-gem", dentistas: ["luciano"] },
        { id: "implantes", nome: "Implantes", icone: "fa-solid fa-screwdriver-wrench", dentistas: ["luciano"] },
        { id: "proteses", nome: "Próteses", icone: "fa-solid fa-teeth-open", dentistas: ["luciano"] },
        { id: "reabilitacao", nome: "Reabilitação Oral", icone: "fa-solid fa-tooth", dentistas: ["luciano"] },
        { id: "endodontia", nome: "Endodontia (canal)", icone: "fa-solid fa-heart-pulse", dentistas: ["sandra"] },
        { id: "ortodontia", nome: "Ortodontia (aparelho)", icone: "fa-solid fa-teeth", dentistas: ["sandra"] }
    ];

    // expediente: [abre, fecha, almoço início, almoço fim] em minutos; vazio = fechado
    function expediente(data) {
        const d = data.getDay();
        if (d >= 1 && d <= 4) return [480, 1140, 720, 780];   // seg–qui 8h–19h, almoço 12h–13h
        if (d === 5) return [480, 1020, 720, 780];             // sex 8h–17h, almoço 12h–13h
        if (d === 6) return [480, 720, null, null];            // sáb 8h–12h
        return null;                                           // domingo
    }

    /* ---------- utilidades ---------- */

    const SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
    const SEMANA_LONGA = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
    const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
    const MESES_LONGOS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

    const doisDigitos = (n) => String(n).padStart(2, "0");
    const hhmm = (min) => `${doisDigitos(Math.floor(min / 60))}:${doisDigitos(min % 60)}`;
    const paraMin = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
    const isoData = (d) => `${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}-${doisDigitos(d.getDate())}`;
    const dataLonga = (d) => `${SEMANA_LONGA[d.getDay()]}, ${d.getDate()} de ${MESES_LONGOS[d.getMonth()]}`;
    const horaTexto = (t) => t.replace(/^0/, "").replace(":00", "h").replace(":30", "h30");

    function el(tag, classe, texto) {
        const e = document.createElement(tag);
        if (classe) e.className = classe;
        if (texto != null) e.textContent = texto;
        return e;
    }
    function icone(classe) { const i = el("i", classe); i.setAttribute("aria-hidden", "true"); return i; }

    function soDigitos(v) { return v.replace(/\D/g, ""); }
    function mascaraTelefone(v) {
        const d = soDigitos(v).slice(0, 11);
        if (d.length <= 2) return d.length ? `(${d}` : "";
        if (d.length <= 7) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
        return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
    }
    function telefoneValido(v) {
        const d = soDigitos(v);
        return d.length === 11 && d[2] === "9" && !/^(\d)\1+$/.test(d.slice(3)) && Number(d.slice(0, 2)) >= 11;
    }
    function nomeValido(v) {
        const partes = v.trim().split(/\s+/).filter((p) => /[A-Za-zÀ-ÿ]/.test(p));
        if (partes.length < 2 || !/^[A-Za-zÀ-ÖØ-öø-ÿ'’. -]+$/.test(v.trim())) return false;
        const ultimo = partes[partes.length - 1].toLowerCase();
        return partes[0].length >= 2 && ultimo.length >= 2 && !["da", "de", "do", "das", "dos", "e"].includes(ultimo);
    }

    /* ---------- conversa com o banco ---------- */

    async function chamar(caminho, corpo, extras = {}) {
        const resp = await fetch(`${SUPABASE_URL}/rest/v1/${caminho}`, {
            method: "POST",
            headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json", ...extras },
            body: JSON.stringify(corpo)
        });
        const texto = await resp.text();
        const dados = texto ? JSON.parse(texto) : null;
        if (!resp.ok) { const erro = new Error((dados && dados.message) || "erro"); erro.codigo = dados && dados.code; throw erro; }
        return dados;
    }

    // { sandra: Set("09:00", ...), luciano: Set(...) } com tudo que está ocupado ou bloqueado
    async function ocupadosNoDia(data, dentistas) {
        const livre = Object.fromEntries(dentistas.map((d) => [d, new Set()]));
        if (!online) return livre;
        const r = await chamar("rpc/agenda_do_dia", { p_data: isoData(data), p_dentista: dentistas.length === 1 ? dentistas[0] : null });
        (r.ocupados || []).forEach(([d, h]) => { if (livre[d]) livre[d].add(h); });
        const exp = expediente(data);
        (r.bloqueios || []).forEach((b) => {
            const alvo = b.dentista_id ? [b.dentista_id] : dentistas;
            const ini = b.hora_inicio ? paraMin(b.hora_inicio) : 0;
            const fim = b.hora_fim ? paraMin(b.hora_fim) : 24 * 60;
            alvo.forEach((d) => {
                if (!livre[d] || !exp) return;
                for (let m = exp[0]; m < exp[1]; m += 30) if (m >= ini && m < fim) livre[d].add(hhmm(m));
            });
        });
        return livre;
    }

    /* ---------- estado e montagem da janela ---------- */

    const janela = document.getElementById("agenda-modal");
    if (!janela) return;
    const corpo = janela.querySelector(".agenda-corpo");
    const passosLista = [...janela.querySelectorAll(".agenda-passos li")];
    const btVoltar = janela.querySelector(".agenda-voltar");
    const titulo = document.getElementById("agenda-titulo");

    let escolha = {};
    let passo = 1;
    let pedido = 0;            // ignora respostas atrasadas do banco

    /* ---------- transição suave entre os passos ----------
       1. a opção clicada acende; 2. o conteúdo atual desliza e some;
       3. a janela muda de altura aos poucos; 4. o próximo passo entra deslizando. */
    const painel = janela.querySelector(".agenda-painel");
    const suave = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const SAIDA_MS = 150;                 // o passo sai em 0,15s (estilos.css, fim)
    let trocando = null;
    let ultimoClique = null;

    corpo.addEventListener("click", (e) => {
        ultimoClique = e.target.closest(".agenda-opcao, .agenda-dentista, .agenda-dia, .agenda-hora");
    }, true);

    // muda o conteúdo e faz a altura da janela acompanhar sem pular
    function animarAltura(mudar) {
        if (!suave || janela.hidden) { mudar(); return; }
        const antes = painel.offsetHeight;
        painel.style.height = "";
        mudar();
        const depois = painel.offsetHeight;
        if (Math.abs(depois - antes) < 2) return;
        painel.style.height = antes + "px";
        void painel.offsetHeight;
        painel.style.height = depois + "px";
        clearTimeout(painel.fimAltura);
        painel.fimAltura = setTimeout(() => { painel.style.height = ""; }, 480);
    }

    function irPara(n, imediato) {
        const voltando = n < passo;
        passo = n;
        passosLista.forEach((li, i) => {
            li.classList.toggle("feito", i + 1 < n);
            li.classList.toggle("atual", i + 1 === n);
            if (i + 1 === n) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
        });
        btVoltar.hidden = n === 1 || n === 6;

        const desenhar = () => {
            animarAltura(() => {
                janela.classList.toggle("agenda-fim", n === 6);
                corpo.replaceChildren();
                [null, passoTratamento, passoDentista, passoDia, passoHorario, passoDados, passoPronto][n]();
                corpo.scrollTop = 0;
            });
            const foco = corpo.querySelector("h4");
            if (foco) { foco.tabIndex = -1; foco.focus({ preventScroll: true }); }
        };

        clearTimeout(trocando);
        if (imediato || !suave) {
            corpo.classList.remove("saindo", "entrando", "voltando");
            painel.style.height = "";
            desenhar();
            return;
        }
        if (ultimoClique && corpo.contains(ultimoClique)) ultimoClique.classList.add("marcado");
        ultimoClique = null;
        corpo.classList.toggle("voltando", voltando);
        corpo.classList.remove("entrando");
        corpo.classList.add("saindo");
        trocando = setTimeout(() => {
            corpo.classList.remove("saindo");
            corpo.classList.add("entrando");
            desenhar();
            void corpo.offsetHeight;
            corpo.classList.remove("entrando");
        }, SAIDA_MS);
    }

    function cabecalho(texto, apoio) {
        const h = el("h4", "agenda-pergunta", texto);
        corpo.append(h);
        if (apoio) corpo.append(el("p", "agenda-apoio", apoio));
    }

    function resumo() {
        const r = el("div", "agenda-resumo");
        const itens = [];
        if (escolha.tratamento) itens.push(["fa-solid fa-tooth", escolha.tratamento.nome]);
        if (escolha.dentista !== undefined) itens.push(["fa-solid fa-user-doctor", escolha.dentista ? DENTISTAS[escolha.dentista].nome : "Sem preferência"]);
        if (escolha.dia) itens.push(["fa-regular fa-calendar", `${SEMANA[escolha.dia.getDay()]}, ${escolha.dia.getDate()} ${MESES[escolha.dia.getMonth()]}`]);
        if (escolha.horario) itens.push(["fa-regular fa-clock", horaTexto(escolha.horario)]);
        itens.forEach(([ic, t]) => { const s = el("span"); s.append(icone(ic), document.createTextNode(t)); r.append(s); });
        if (itens.length) corpo.append(r);
    }

    /* 1. tratamento */
    function passoTratamento() {
        cabecalho("Qual tratamento você procura?", "Se não tiver certeza, escolha Avaliação.");
        const grade = el("div", "agenda-opcoes agenda-tratamentos");
        TRATAMENTOS.forEach((t) => {
            const b = el("button", "agenda-opcao");
            b.type = "button";
            if (escolha.tratamento && escolha.tratamento.id === t.id) b.classList.add("marcado");
            const ic = el("span", "agenda-opcao-icone"); ic.append(icone(t.icone));
            const txt = el("span", "agenda-opcao-texto");
            txt.append(el("strong", null, t.nome));
            txt.append(el("small", null, t.detalhe || t.dentistas.map((d) => DENTISTAS[d].nome).join(" ou ")));
            b.append(ic, txt);
            b.addEventListener("click", () => {
                if (!escolha.tratamento || escolha.tratamento.id !== t.id) escolha = { tratamento: t };
                irPara(2);
            });
            grade.append(b);
        });
        corpo.append(grade);
    }

    /* 2. dentista */
    function passoDentista() {
        resumo();
        const varios = escolha.tratamento.dentistas.length > 1;
        cabecalho(varios ? "Com qual dentista?" : "Quem vai atender você", varios ? null : `${escolha.tratamento.nome} é feito por este profissional.`);
        const grade = el("div", "agenda-opcoes agenda-dentistas");
        const opcoes = [...escolha.tratamento.dentistas];
        if (varios) opcoes.push(null);
        opcoes.forEach((id) => {
            const b = el("button", "agenda-dentista");
            b.type = "button";
            if (escolha.dentista === id) b.classList.add("marcado");
            if (id) {
                const foto = el("img"); foto.src = DENTISTAS[id].foto; foto.alt = ""; foto.loading = "lazy";
                b.append(foto);
                const txt = el("span", "agenda-opcao-texto");
                txt.append(el("strong", null, DENTISTAS[id].nome), el("small", null, DENTISTAS[id].areas));
                b.append(txt);
            } else {
                const ic = el("span", "agenda-dentista-qualquer"); ic.append(icone("fa-solid fa-user-group"));
                const txt = el("span", "agenda-opcao-texto");
                txt.append(el("strong", null, "Sem preferência"), el("small", null, "Mostra os horários dos dois"));
                b.append(ic, txt);
            }
            b.addEventListener("click", () => {
                if (escolha.dentista !== id) { delete escolha.dia; delete escolha.horario; }
                escolha.dentista = id;
                irPara(3);
            });
            grade.append(b);
        });
        corpo.append(grade);
    }

    /* 3. dia */
    function passoDia() {
        resumo();
        cabecalho("Escolha o dia", "Atendemos de segunda a sábado.");
        const lista = el("div", "agenda-dias");
        const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
        const agoraMin = new Date().getHours() * 60 + new Date().getMinutes();
        let mesAtual = -1;
        for (let i = 0; i <= DIAS_A_FRENTE; i++) {
            const d = new Date(hoje); d.setDate(hoje.getDate() + i);
            const exp = expediente(d);
            if (!exp) continue;
            if (i === 0 && agoraMin + 30 >= exp[1] - 30) continue;   // hoje já não dá
            if (d.getMonth() !== mesAtual) {
                mesAtual = d.getMonth();
                lista.append(el("p", "agenda-mes", MESES_LONGOS[mesAtual]));
            }
            const b = el("button", "agenda-dia");
            b.type = "button";
            b.setAttribute("aria-label", dataLonga(d));
            if (escolha.dia && isoData(escolha.dia) === isoData(d)) b.classList.add("marcado");
            b.append(el("small", null, i === 0 ? "Hoje" : i === 1 ? "Amanhã" : SEMANA[d.getDay()]), el("strong", null, d.getDate()));
            b.addEventListener("click", () => { escolha.dia = d; delete escolha.horario; irPara(4); });
            lista.append(b);
        }
        corpo.append(lista);
    }

    /* 4. horário */
    async function passoHorario() {
        resumo();
        cabecalho("Escolha o horário", dataLonga(escolha.dia));
        const area = el("div", "agenda-horarios");
        area.append(el("p", "agenda-carregando", "Procurando horários livres…"));
        corpo.append(area);

        const meu = ++pedido;
        const candidatos = escolha.dentista ? [escolha.dentista] : escolha.tratamento.dentistas;
        let ocupados;
        try {
            ocupados = await ocupadosNoDia(escolha.dia, candidatos);
        } catch (e) {
            if (meu !== pedido) return;
            area.replaceChildren(el("p", "agenda-erro", "Não conseguimos ver os horários agora. Confira sua internet e tente de novo."));
            const tentar = el("button", "botao botao-linha-escura", "Tentar de novo");
            tentar.type = "button";
            tentar.addEventListener("click", () => irPara(4));
            area.append(tentar);
            return;
        }
        if (meu !== pedido) return;

        const exp = expediente(escolha.dia);
        const ehHoje = isoData(escolha.dia) === isoData(new Date());
        const agoraMin = new Date().getHours() * 60 + new Date().getMinutes();
        const grupos = { "Manhã": [], "Tarde": [], "Noite": [] };
        escolha.livresPor = {};
        for (let m = exp[0]; m + 30 <= exp[1]; m += 30) {
            if (exp[2] !== null && m >= exp[2] && m < exp[3]) continue;
            if (ehHoje && m <= agoraMin + 30) continue;
            const h = hhmm(m);
            const livres = candidatos.filter((d) => !ocupados[d].has(h));
            if (!livres.length) continue;
            escolha.livresPor[h] = livres;
            grupos[m < 720 ? "Manhã" : m < 1080 ? "Tarde" : "Noite"].push(h);
        }

        animarAltura(() => {
        area.replaceChildren();
        area.classList.add("chegou");
        let algum = false;
        Object.entries(grupos).forEach(([nome, horas]) => {
            if (!horas.length) return;
            algum = true;
            area.append(el("p", "agenda-periodo", nome));
            const g = el("div", "agenda-grade-horas");
            horas.forEach((h) => {
                const b = el("button", "agenda-hora", horaTexto(h));
                b.type = "button";
                if (escolha.horario === h) b.classList.add("marcado");
                b.addEventListener("click", () => { escolha.horario = h; irPara(5); });
                g.append(b);
            });
            area.append(g);
        });
        if (!algum) {
            area.append(el("p", "agenda-vazio", "Não há horários livres neste dia. Escolha outro dia."));
            const outro = el("button", "botao botao-linha-escura", "Ver outros dias");
            outro.type = "button";
            outro.addEventListener("click", () => irPara(3));
            area.append(outro);
        }
        });
    }

    /* 5. dados do paciente */
    function passoDados() {
        resumo();
        cabecalho("Seus dados", "Para a clínica confirmar sua consulta.");
        const form = el("form", "agenda-form");
        form.noValidate = true;

        const campo = (id, rotulo, attrs) => {
            const c = el("div", "agenda-campo");
            const l = el("label", null, rotulo); l.htmlFor = id;
            const i = el("input"); i.id = id; Object.assign(i, attrs);
            const aviso = el("p", "agenda-campo-erro"); aviso.id = id + "-erro";
            i.setAttribute("aria-describedby", aviso.id);
            c.append(l, i, aviso);
            form.append(c);
            return [i, aviso];
        };
        const [nome, avisoNome] = campo("agenda-nome", "Nome e sobrenome", { type: "text", autocomplete: "name", maxLength: 80, value: escolha.nome || "" });
        const [tel, avisoTel] = campo("agenda-tel", "WhatsApp (com DDD)", { type: "tel", autocomplete: "tel-national", inputMode: "numeric", placeholder: "(17) 99999-9999", value: escolha.telefone || "" });
        tel.addEventListener("input", () => { tel.value = mascaraTelefone(tel.value); });

        const erroGeral = el("p", "agenda-erro"); erroGeral.setAttribute("role", "alert");
        const enviar = el("button", "botao botao-ouro agenda-confirmar");
        enviar.type = "submit";
        enviar.append(icone(online ? "fa-solid fa-check" : "fa-brands fa-whatsapp"), document.createTextNode(online ? "Confirmar agendamento" : "Enviar pedido pelo WhatsApp"));
        form.append(erroGeral, enviar);
        form.append(el("p", "agenda-privacidade", "Usamos seu nome e WhatsApp somente para confirmar e lembrar sua consulta."));
        if (!online) form.append(el("p", "agenda-privacidade", "A recepção vai responder confirmando o horário."));

        form.addEventListener("submit", async (e) => {
            e.preventDefault();
            erroGeral.textContent = "";
            const okNome = nomeValido(nome.value);
            const okTel = telefoneValido(tel.value);
            avisoNome.textContent = okNome ? "" : "Digite seu nome e sobrenome.";
            avisoTel.textContent = okTel ? "" : "Digite um celular com DDD, por exemplo (17) 99999-9999.";
            nome.setAttribute("aria-invalid", String(!okNome));
            tel.setAttribute("aria-invalid", String(!okTel));
            if (!okNome) { nome.focus(); return; }
            if (!okTel) { tel.focus(); return; }
            escolha.nome = nome.value.trim().replace(/\s+/g, " ");
            escolha.telefone = tel.value;

            if (!online) { abrirWhatsApp(); irPara(6); return; }

            enviar.disabled = true;
            enviar.classList.add("enviando");
            try {
                await marcar();
                irPara(6);
            } catch (err) {
                const m = err.message || "";
                if (/IMP:jafeito/.test(m)) { irPara(6); return; }
                enviar.disabled = false;
                enviar.classList.remove("enviando");
                if (err.codigo === "23505" || /IMP:indisponivel/.test(m)) {
                    erroGeral.textContent = "Esse horário acabou de ser ocupado. Escolha outro, por favor.";
                    const outro = el("button", "botao botao-linha-escura", "Escolher outro horário");
                    outro.type = "button";
                    outro.addEventListener("click", () => { delete escolha.horario; irPara(4); });
                    erroGeral.append(document.createElement("br"), outro);
                } else {
                    erroGeral.textContent =
                        /IMP:nome/.test(m) ? "Confira seu nome e sobrenome e tente de novo." :
                        /IMP:telefone/.test(m) ? "Confira o número do WhatsApp (com DDD) e tente de novo." :
                        /IMP:limite/.test(m) ? "Este telefone já tem 3 consultas marcadas. Para marcar mais, fale com a clínica." :
                        /IMP:ocupado/.test(m) ? "Muita gente agendando agora. Espere alguns minutos e tente de novo." :
                        "Não conseguimos concluir agora. Confira sua internet e tente de novo.";
                }
            }
        });
        corpo.append(form);
        (escolha.nome ? tel : nome).focus({ preventScroll: true });
    }

    // sem preferência: tenta o primeiro dentista livre; se alguém pegou antes, tenta o outro
    async function marcar() {
        const fila = escolha.dentista ? [escolha.dentista] : (escolha.livresPor[escolha.horario] || escolha.tratamento.dentistas);
        let ultimoErro;
        for (const d of fila) {
            try {
                await chamar("agendamentos", {
                    dentista_id: d, tratamento_id: escolha.tratamento.id,
                    data: isoData(escolha.dia), horario: escolha.horario,
                    paciente_nome: escolha.nome, paciente_telefone: escolha.telefone, origem: "site"
                }, { Prefer: "return=minimal" });
                escolha.dentistaFinal = d;
                return;
            } catch (err) {
                ultimoErro = err;
                if (!(err.codigo === "23505" || /IMP:indisponivel/.test(err.message || ""))) throw err;
            }
        }
        throw ultimoErro;
    }

    function abrirWhatsApp() {
        const dentista = escolha.dentista ? DENTISTAS[escolha.dentista].nome : "sem preferência de dentista";
        const texto = `Olá! Gostaria de agendar uma consulta pelo site.\n\n` +
            `Tratamento: ${escolha.tratamento.nome}\nDentista: ${dentista}\n` +
            `Dia: ${dataLonga(escolha.dia)}\nHorário: ${horaTexto(escolha.horario)}\n\nNome: ${escolha.nome}\nWhatsApp: ${escolha.telefone}`;
        window.open(`https://wa.me/${TELEFONE_WHATS}?text=${encodeURIComponent(texto)}`, "_blank", "noopener");
    }

    /* 6. pronto */
    function passoPronto() {
        const selo = el("div", "agenda-selo"); selo.append(icone(online ? "fa-solid fa-check" : "fa-brands fa-whatsapp"));
        corpo.append(selo);
        cabecalho(online ? "Consulta agendada!" : "Pedido enviado!",
            online ? `Te esperamos, ${escolha.nome.split(" ")[0]}.` : "Termine o envio na conversa do WhatsApp que abrimos. A recepção vai confirmar o seu horário.");
        const dentistaId = escolha.dentistaFinal || escolha.dentista;
        const ficha = el("dl", "agenda-ficha");
        [
            ["Tratamento", escolha.tratamento.nome],
            ["Dentista", dentistaId ? DENTISTAS[dentistaId].nome : "Sem preferência"],
            ["Dia", dataLonga(escolha.dia)],
            ["Horário", horaTexto(escolha.horario)],
            ["Endereço", "Rua Imperial, 210 · Bairro Imperial"]
        ].forEach(([k, v]) => { ficha.append(el("dt", null, k), el("dd", null, v)); });
        corpo.append(ficha);
        if (online) corpo.append(el("p", "agenda-apoio", "Se precisar remarcar ou cancelar, fale com a clínica pelo (17) 3234-3379."));
        const fechar = el("button", "botao botao-ouro agenda-confirmar", "Fechar");
        fechar.type = "button";
        fechar.addEventListener("click", () => window.imperialJanela.fechar());
        corpo.append(fechar);
        escolha.concluido = true;
    }

    /* ---------- abrir ---------- */

    btVoltar.addEventListener("click", () => { if (passo > 1) irPara(passo - 1); });

    function abrirAgenda(acionador, tratamentoId) {
        if (escolha.concluido || !escolha.tratamento) escolha = {};
        const t = tratamentoId && TRATAMENTOS.find((x) => x.id === tratamentoId);
        if (t) escolha = { tratamento: t };
        titulo.textContent = "Agende sua consulta";
        window.imperialJanela.abrir(janela, acionador);
        irPara(escolha.tratamento ? (escolha.horario ? 5 : escolha.dia ? 4 : escolha.dentista !== undefined ? 3 : 2) : 1, true);
    }
    window.imperialAgenda = { abrir: abrirAgenda };

    document.querySelectorAll("[data-abre-agenda]").forEach((a) => {
        a.addEventListener("click", (e) => {
            if (e.ctrlKey || e.metaKey || e.shiftKey) return;
            e.preventDefault();
            abrirAgenda(a, a.dataset.abreAgenda || null);
        });
    });
})();
