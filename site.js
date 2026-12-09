/* Centro Odontológico Imperial — comportamento da página
   (o motor sites-incriveis.js cuida das revelações, cenas fixas, trilho e fundo;
   aqui ficam o menu, as janelas e o movimento-assinatura "a luz do refletor") */
(() => {
    "use strict";

    const reduzido = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const limitar = (v, a, b) => Math.min(Math.max(v, a), b);

    const telefoneWhats = "5517997663379";
    const mensagemAgendamento = "Olá! Vim pelo site do Centro Odontológico Imperial e gostaria de agendar uma avaliação odontológica. Poderiam me informar como funciona o atendimento e quais horários estão disponíveis?";
    const enderecoClinica = "Centro Odontológico Imperial, Rua Imperial, 210, Bairro Imperial, São José do Rio Preto, SP, Brasil";
    const enderecoCodificado = encodeURIComponent(enderecoClinica);

    document.getElementById("agendar-link").href = `https://wa.me/${telefoneWhats}?text=${encodeURIComponent(mensagemAgendamento)}`;
    document.getElementById("localizacao-mapa-iframe").src = `https://www.google.com/maps?q=${enderecoCodificado}&output=embed`;
    document.getElementById("localizacao-direcoes").href = `https://www.google.com/maps/dir/?api=1&destination=${enderecoCodificado}`;

    /* ---------- topo: fica sólido ao rolar; menu do celular ---------- */

    const topo = document.getElementById("topo");
    const menuBotao = topo.querySelector(".menu-botao");
    const whats = document.getElementById("whats-flutuante");
    const abertura = document.getElementById("inicio");

    function fecharMenu() {
        topo.classList.remove("menu-aberto");
        menuBotao.setAttribute("aria-expanded", "false");
        menuBotao.setAttribute("aria-label", "Abrir menu");
        document.body.style.overflow = "";
    }
    menuBotao.addEventListener("click", () => {
        const abrir = menuBotao.getAttribute("aria-expanded") !== "true";
        topo.classList.toggle("menu-aberto", abrir);
        menuBotao.setAttribute("aria-expanded", String(abrir));
        menuBotao.setAttribute("aria-label", abrir ? "Fechar menu" : "Abrir menu");
        document.body.style.overflow = abrir ? "hidden" : "";
    });
    topo.querySelectorAll(".menu a").forEach((link) => link.addEventListener("click", fecharMenu));

    // link ativo no menu conforme a seção na tela
    const linksMenu = [...topo.querySelectorAll(".menu a")];
    const secoesMenu = linksMenu.map((a) => document.querySelector(a.hash)).filter(Boolean);
    const observadorMenu = new IntersectionObserver((entradas) => {
        entradas.forEach((e) => {
            if (!e.isIntersecting) return;
            linksMenu.forEach((a) => a.classList.toggle("ativo", a.hash === "#" + e.target.id));
        });
    }, { rootMargin: "-45% 0px -50% 0px" });
    secoesMenu.forEach((s) => observadorMenu.observe(s));

    /* ---------- biografias ---------- */

    document.querySelectorAll(".perfil-bio-botao").forEach((botao) => {
        const bio = document.getElementById(botao.getAttribute("aria-controls"));
        botao.addEventListener("click", () => {
            const abrir = botao.getAttribute("aria-expanded") !== "true";
            botao.setAttribute("aria-expanded", String(abrir));
            bio.hidden = !abrir;
            botao.textContent = abrir ? "Fechar biografia" : "Ver biografia";
        });
    });

    /* ---------- galeria: ver mais ---------- */

    document.querySelectorAll(".ver-mais").forEach((botao) => {
        const galeria = document.getElementById(botao.getAttribute("aria-controls"));
        const extras = galeria.querySelectorAll("[data-resultado-extra]");
        botao.addEventListener("click", () => {
            const expandir = botao.getAttribute("aria-expanded") === "false";
            extras.forEach((foto) => { foto.hidden = !expandir; });
            botao.setAttribute("aria-expanded", String(expandir));
            botao.textContent = expandir ? "Ver menos" : "Ver mais";
        });
    });

    /* ---------- janelas (modais) com foco preso ---------- */

    let janelaAtual = null;
    let acionadorAnterior = null;
    let fechamento;

    function abrirJanela(janela, acionador) {
        clearTimeout(fechamento);
        janelaAtual = janela;
        acionadorAnterior = acionador;
        janela.hidden = false;
        document.body.style.overflow = "hidden";
        requestAnimationFrame(() => janela.classList.add("aberta"));
        janela.querySelector(".janela-fechar").focus();
    }

    function fecharJanela() {
        if (!janelaAtual) return;
        const janela = janelaAtual;
        janelaAtual = null;
        janela.classList.remove("aberta");
        document.body.style.overflow = "";
        fechamento = setTimeout(() => {
            janela.hidden = true;
            if (janela.id === "foto-modal") janela.querySelector("img").src = "";
        }, reduzido ? 0 : 250);
        if (acionadorAnterior) {
            acionadorAnterior.removeAttribute("aria-expanded");
            acionadorAnterior.focus();
        }
    }

    window.imperialJanela = { abrir: abrirJanela, fechar: fecharJanela };

    document.querySelectorAll(".janela").forEach((janela) => {
        janela.querySelector(".janela-fechar").addEventListener("click", fecharJanela);
        janela.addEventListener("click", (e) => { if (e.target === janela) fecharJanela(); });
    });

    document.addEventListener("keydown", (e) => {
        if (!janelaAtual) {
            if (e.key === "Escape" && topo.classList.contains("menu-aberto")) fecharMenu();
            return;
        }
        if (e.key === "Escape") { fecharJanela(); return; }
        if (e.key !== "Tab") return;
        const focaveis = [...janelaAtual.querySelectorAll("button:not([disabled]), a[href], input:not([disabled])")].filter((x) => !x.closest("[hidden]"));
        const primeiro = focaveis[0];
        const ultimo = focaveis[focaveis.length - 1];
        if (e.shiftKey && (document.activeElement === primeiro || document.activeElement === janelaAtual)) {
            e.preventDefault(); ultimo.focus();
        } else if (!e.shiftKey && document.activeElement === ultimo) {
            e.preventDefault(); primeiro.focus();
        }
    });

    /* ---------- tratamentos ---------- */

    const tratamentos = {
        reabilitacao: { nome: "Reabilitação Oral", icone: "fa-solid fa-tooth", descricao: "Reúne procedimentos que podem recuperar a função e a aparência do sorriso. As opções são definidas após avaliação odontológica.", profissionais: ["Dr. Luciano Pedrin"] },
        lentes: { nome: "Lentes Dentais", icone: "fa-solid fa-glasses", descricao: "Lâminas finas aplicadas à superfície dos dentes para modificar aspectos como forma, cor ou proporção, quando indicadas após avaliação.", profissionais: ["Dr. Luciano Pedrin"] },
        proteses: { nome: "Próteses", icone: "fa-solid fa-teeth-open", descricao: "Dispositivos utilizados para substituir dentes ausentes ou restaurar estruturas dentárias comprometidas. A indicação depende de avaliação profissional.", profissionais: ["Dr. Luciano Pedrin"] },
        implantes: { nome: "Implantes", icone: "fa-solid fa-screwdriver-wrench", descricao: "Estruturas inseridas no osso para apoiar uma prótese dentária. A indicação depende das condições de saúde bucal e de avaliação profissional.", profissionais: ["Dr. Luciano Pedrin"] },
        clareamento: { nome: "Clareamento Dental", icone: "fa-solid fa-wand-magic-sparkles", descricao: "Procedimento odontológico que busca clarear a tonalidade dos dentes. A técnica e a indicação são definidas após avaliação.", profissionais: ["Dr. Luciano Pedrin"] },
        restauracoes: { nome: "Restaurações", icone: "fa-solid fa-fill-drip", descricao: "Tratamentos que reconstituem partes do dente afetadas por cáries, fraturas ou desgaste, conforme diagnóstico odontológico.", profissionais: ["Dr. Luciano Pedrin", "Dra. Sandra Cristina"] },
        endodontia: { nome: "Endodontia", icone: "fa-solid fa-heart-pulse", descricao: "Área da odontologia que trata a parte interna do dente, incluindo a polpa e os canais radiculares.", profissionais: ["Dra. Sandra Cristina"] },
        profilaxia: { nome: "Profilaxia", icone: "fa-solid fa-shield-halved", descricao: "Limpeza profissional para remover placa bacteriana, tártaro e manchas superficiais, como parte dos cuidados preventivos.", profissionais: ["Dr. Luciano Pedrin"] },
        ortodontia: { nome: "Ortodontia", icone: "fa-solid fa-tooth", descricao: "A ortodontia é a área da odontologia dedicada ao diagnóstico, à prevenção e ao tratamento de alterações no posicionamento dos dentes e na relação entre as arcadas dentárias, contribuindo para a função e a estética do sorriso.", profissionais: ["Dra. Sandra Cristina"] }
    };
    const fotosProfissionais = {
        "Dr. Luciano Pedrin": "imagens/luciano.webp",
        "Dra. Sandra Cristina": "imagens/Sandra.webp"
    };

    const modalTratamento = document.getElementById("tratamento-modal");
    const tTitulo = document.getElementById("tratamento-modal-titulo");
    const tDescricao = document.getElementById("tratamento-modal-descricao");
    const tIcone = document.getElementById("tratamento-modal-icone");
    const tLista = document.getElementById("tratamento-modal-profissionais-lista");
    const tListaTitulo = document.getElementById("tratamento-modal-profissionais-titulo");

    document.querySelectorAll(".tratamento").forEach((botao) => {
        botao.addEventListener("click", () => {
            const t = tratamentos[botao.dataset.treatment];
            if (!t) return;
            tTitulo.textContent = t.nome;
            tDescricao.textContent = t.descricao;
            tIcone.className = t.icone;
            tListaTitulo.textContent = t.profissionais.length > 1 ? "Profissionais responsáveis" : "Profissional responsável";
            tLista.replaceChildren(...t.profissionais.map((nome) => {
                const cartao = document.createElement("div");
                cartao.className = "profissional-mini";
                const foto = document.createElement("img");
                foto.src = fotosProfissionais[nome];
                foto.alt = `Fotografia de ${nome}`;
                const rotulo = document.createElement("span");
                rotulo.textContent = nome;
                cartao.append(foto, rotulo);
                return cartao;
            }));
            botao.setAttribute("aria-expanded", "true");
            tratamentoAberto = botao.dataset.treatment;
            abrirJanela(modalTratamento, botao);
        });
    });

    let tratamentoAberto = null;
    document.getElementById("tratamento-modal-agendar").addEventListener("click", () => {
        const origem = acionadorAnterior;
        fecharJanela();
        clearTimeout(fechamento);
        modalTratamento.hidden = true;
        if (window.imperialAgenda) window.imperialAgenda.abrir(origem, tratamentoAberto);
    });

    /* ---------- ampliar fotos (resultados e ambientes) ---------- */

    const modalFoto = document.getElementById("foto-modal");
    const quadro = modalFoto.querySelector(".foto-quadro");
    const fotoAmpliada = quadro.querySelector("img");

    document.querySelectorAll(".abre-foto").forEach((acionador) => {
        acionador.addEventListener("click", (e) => {
            if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
            e.preventDefault();
            const foto = acionador.querySelector("img");
            fotoAmpliada.src = foto.src;
            fotoAmpliada.alt = foto.alt;
            // fotos do ambiente são capturas de tela com faixas pretas: recorta só a foto
            const altura = Number(foto.dataset.alturaFoto);
            quadro.classList.toggle("recorte", altura > 0);
            if (altura > 0) quadro.style.setProperty("--prop", `738 / ${altura}`);
            abrirJanela(modalFoto, acionador);
        });
    });

    /* ---------- botão flutuante do WhatsApp ---------- */

    new IntersectionObserver(([e]) => {
        whats.classList.toggle("visivel", !e.isIntersecting);
    }, { threshold: 0.15 }).observe(abertura);

    /* ---------- MOVIMENTO-ASSINATURA: a luz do refletor ----------
       Na cena fixa do antes e depois, o "depois" acende dentro de um círculo
       de luz que cresce a partir do sorriso, como o refletor da cadeira.
       Cada caso ocupa 1/3 da rolagem da cena:
       0–18% mostra o antes · 18–78% a luz cresce · 78–100% o depois respira. */

    const pico = document.getElementById("resultados");
    const casos = [...pico.querySelectorAll(".caso")];
    const barras = [...pico.querySelectorAll(".pico-barras i")];
    const contador = document.getElementById("pico-atual");
    const autor = document.getElementById("pico-autor");
    let indiceAtual = -1;

    const suavizar = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

    const molduras = casos.map((caso) => caso.querySelector(".caso-moldura"));
    let diagonais = null;      // medidas guardadas: só medem de novo quando a janela muda de tamanho
    let progAnterior = -1;

    function atualizarPico() {
        const ret = pico.getBoundingClientRect();
        const percurso = pico.offsetHeight - window.innerHeight;
        if (percurso <= 0) return;
        const prog = limitar(-ret.top / percurso, 0, 1);
        if (prog === progAnterior) return;   // fora da seção (ou parado): nada muda, nada a redesenhar
        progAnterior = prog;
        if (!diagonais) diagonais = molduras.map((m) => Math.hypot(m.clientWidth, m.clientHeight));
        const n = casos.length;
        const posicao = Math.min(prog * n, n - 0.0001);
        const indice = Math.floor(posicao);

        casos.forEach((caso, i) => {
            const local = limitar(prog * n - i, 0, 1);
            const luz = suavizar(limitar((local - 0.18) / 0.6, 0, 1));
            const moldura = molduras[i];
            const diagonal = diagonais[i];
            moldura.style.setProperty("--raio-luz", (luz * diagonal * 0.64).toFixed(1) + "px");
            moldura.style.setProperty("--anel", luz > 0.001 && luz < 0.999 ? "1" : "0");
            caso.classList.toggle("revelado", luz > 0.45);
            if (barras[i]) barras[i].style.setProperty("--enche", local.toFixed(3));
        });

        if (indice !== indiceAtual) {
            indiceAtual = indice;
            casos.forEach((caso, i) => caso.classList.toggle("ativo", i === indice));
            contador.textContent = String(indice + 1).padStart(2, "0");
            autor.textContent = casos[indice].dataset.autor;
        }
    }

    /* ---------- laço de rolagem ---------- */

    let agendado = false;
    function aoRolar() {
        topo.classList.toggle("solido", window.scrollY > 40);
        if (reduzido) return;
        if (!agendado) {
            agendado = true;
            requestAnimationFrame(() => { agendado = false; atualizarPico(); });
        }
    }
    window.addEventListener("scroll", aoRolar, { passive: true });
    window.addEventListener("resize", () => { diagonais = null; progAnterior = -1; aoRolar(); });

    /* animações da abertura só rodam enquanto ela aparece na tela */
    const secaoAbertura = document.querySelector(".abertura");
    if (secaoAbertura && "IntersectionObserver" in window) {
        new IntersectionObserver(([e]) => secaoAbertura.classList.toggle("pausada", !e.isIntersecting))
            .observe(secaoAbertura);
    }
    aoRolar();
    if (!reduzido) atualizarPico();

    /* ---------- palavras: separa em letras/palavras para animar ---------- */

    function separar(el, classe, porLetra) {
        let i = 0;
        const andar = (no) => {
            [...no.childNodes].forEach((filho) => {
                if (filho.nodeType === 1) { andar(filho); return; }
                if (filho.nodeType !== 3 || !filho.textContent.trim()) return;
                const frag = document.createDocumentFragment();
                filho.textContent.split(/(\s+)/).forEach((parte) => {
                    if (!parte) return;
                    if (/^\s+$/.test(parte)) { frag.appendChild(document.createTextNode(" ")); return; }
                    if (porLetra) {
                        [...parte].forEach((c) => {
                            const s = document.createElement("span");
                            s.className = classe; s.textContent = c; s.style.setProperty("--i", i++);
                            frag.appendChild(s);
                        });
                    } else if (classe === "pw") {
                        const w = document.createElement("span"); w.className = "pw";
                        const s = document.createElement("span"); s.textContent = parte; s.style.setProperty("--i", i++);
                        w.appendChild(s); frag.appendChild(w);
                    } else {
                        const s = document.createElement("span");
                        s.className = classe; s.textContent = parte; s.style.setProperty("--i", i++);
                        frag.appendChild(s);
                    }
                });
                filho.replaceWith(frag);
            });
        };
        if (!el.getAttribute("aria-label")) el.setAttribute("aria-label", el.textContent.trim().replace(/\s+/g, " "));
        andar(el);
    }

    /* ---------- abertura animada: o logo se forma e abre o site ---------- */

    const raiz = document.documentElement;
    separar(document.getElementById("abertura-titulo"), "l", true);

    if (raiz.classList.contains("js-intro")) {
        const intro = document.getElementById("intro");
        separar(intro.querySelector(".in-nome"), "l", true);
        let saindo = false;
        const abrirSite = () => {
            if (saindo) return;
            saindo = true;
            raiz.classList.add("intro-saindo");
            setTimeout(() => raiz.classList.add("site-aberto"), 450);
            setTimeout(() => { intro.remove(); raiz.classList.remove("intro-saindo"); }, 1250);
        };
        setTimeout(abrirSite, 3300);
        intro.addEventListener("click", abrirSite);           // clicar pula a abertura
        document.addEventListener("keydown", abrirSite, { once: true });
    }

    /* ---------- mais movimento: títulos, rótulos e frases ao entrar na tela ---------- */

    if (!reduzido) {
        const titulos = document.querySelectorAll(".titulo-secao, .fecho-titulo");
        const rotulos = [...document.querySelectorAll(".rotulo")].filter((r) => !r.closest(".abertura, .pico"));
        const frases = document.querySelectorAll(".sobre-destaque, .sobre-assinatura");
        // o efeito próprio substitui o "subir" do motor nesses elementos
        [...titulos, ...rotulos, ...frases].forEach((el) => { el.removeAttribute("data-fx"); el.removeAttribute("data-fx-atraso"); });
        titulos.forEach((t) => { separar(t, "pw", false); t.classList.add("mov-titulo"); });
        rotulos.forEach((r) => r.classList.add("mov-rotulo"));
        frases.forEach((f) => { separar(f, "pf", false); f.classList.add("mov-frase"); });

        const observarPalavras = new IntersectionObserver((entradas) => {
            entradas.forEach((e) => {
                if (!e.isIntersecting) return;
                e.target.classList.add("visto");
                observarPalavras.unobserve(e.target);
            });
        }, { threshold: 0.25, rootMargin: "0px 0px -8% 0px" });
        [...titulos, ...rotulos, ...frases].forEach((el) => observarPalavras.observe(el));
    }
})();
