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

    // todos os botões de agendar levam para o WhatsApp da clínica
    const linkWhats = (texto) => `https://wa.me/${telefoneWhats}?text=${encodeURIComponent(texto)}`;
    document.getElementById("agendar-link").href = linkWhats(mensagemAgendamento);
    document.querySelectorAll("[data-whats-agendar]").forEach((a) => { a.href = linkWhats(mensagemAgendamento); });
    // o mapa do Google só carrega quando a pessoa clica em "Ver mapa"
    const mapaIframe = document.getElementById("localizacao-mapa-iframe");
    document.getElementById("mapa-mostrar").addEventListener("click", () => {
        mapaIframe.src = `https://www.google.com/maps?q=${enderecoCodificado}&output=embed`;
        mapaIframe.hidden = false;
        document.getElementById("mapa-capa").hidden = true;
        mapaIframe.focus();
    });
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
        janela.inert = false;
        document.body.style.overflow = "hidden";
        requestAnimationFrame(() => janela.classList.add("aberta"));
        janela.querySelector(".janela-fechar").focus();
    }

    function fecharJanela() {
        if (!janelaAtual) return;
        const janela = janelaAtual;
        janelaAtual = null;
        janela.classList.remove("aberta");
        janela.inert = true;              // enquanto some, o Tab não cai mais nela
        document.body.style.overflow = "";
        fechamento = setTimeout(() => {
            janela.hidden = true;
            if (janela.id === "foto-modal") janela.querySelector("img").src = "";
        }, reduzido ? 0 : 400);          // espera o fundo escuro clarear (0,4s)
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

    const registrosProfissionais = {
        "Dr. Luciano Pedrin": "Cirurgião-dentista · Especialista em Prótese Dentária · CRO-SP 53216",
        "Dra. Sandra Cristina": "Cirurgiã-dentista · Especialista em Endodontia · CRO-SP 49856"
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
                // Código de Ética Odontológica, art. 43: nome, profissão, qualificação e número do CRO
                const registro = document.createElement("small");
                registro.className = "profissional-mini-cro";
                registro.textContent = registrosProfissionais[nome] || "";
                const textos = document.createElement("span");
                textos.className = "profissional-mini-texto";
                textos.append(rotulo, registro);
                cartao.append(foto, textos);
                return cartao;
            }));
            botao.setAttribute("aria-expanded", "true");
            tratamentoAberto = botao.dataset.treatment;
            abrirJanela(modalTratamento, botao);
        });
    });

    let tratamentoAberto = null;
    // "Agendar pelo WhatsApp" na janela do tratamento: a mensagem já diz qual tratamento
    document.getElementById("tratamento-modal-agendar").addEventListener("click", () => {
        const t = tratamentos[tratamentoAberto];
        const texto = t
            ? `Olá! Vim pelo site do Centro Odontológico Imperial e gostaria de agendar uma avaliação sobre ${t.nome}. Poderiam me informar os horários disponíveis?`
            : mensagemAgendamento;
        window.open(linkWhats(texto), "_blank", "noopener");
    });

    /* ---------- ampliar fotos (resultados e ambientes) ---------- */

    const modalFoto = document.getElementById("foto-modal");
    const quadro = modalFoto.querySelector(".foto-quadro");
    const fotoAmpliada = quadro.querySelector("img");
    const creditoFoto = modalFoto.querySelector(".foto-credito");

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
            // Resolução CFO-196/2019, art. 4º: toda imagem de caso clínico mostra o nome e o CRO do profissional
            const credito = acionador.closest("[data-credito]")?.dataset.credito || "";
            creditoFoto.textContent = credito;
            creditoFoto.hidden = !credito;
            abrirJanela(modalFoto, acionador);
        });
    });

    /* ---------- botão flutuante do WhatsApp ---------- */

    new IntersectionObserver(([e]) => {
        whats.classList.toggle("visivel", !e.isIntersecting);
    }, { threshold: 0.15 }).observe(abertura);

    /* ---------- ANTES E DEPOIS: barra para comparar ----------
       A página rola normalmente. Em cada caso, a pessoa arrasta a barra
       (mouse, dedo ou setas do teclado) ou clica/toca num ponto da foto.
       Na vertical, o dedo continua rolando a página. */

    document.querySelectorAll(".ad-comparar").forEach((caixa) => {
        const controle = caixa.querySelector(".ad-controle");
        const mover = (pct) => {
            const v = limitar(pct, 0, 100);
            caixa.style.setProperty("--pos", v.toFixed(2) + "%");
            controle.value = Math.round(v);
            caixa.classList.toggle("ad-so-antes", v > 97);
            caixa.classList.toggle("ad-so-depois", v < 3);
        };
        const pelaPosicao = (x) => {
            const r = caixa.getBoundingClientRect();
            mover(((x - r.left) / r.width) * 100);
        };
        controle.addEventListener("input", () => mover(Number(controle.value)));

        let arrastando = null;
        caixa.addEventListener("pointerdown", (e) => {
            if (e.button !== undefined && e.button !== 0) return;
            arrastando = { id: e.pointerId, x: e.clientX, y: e.clientY, decidido: e.pointerType === "mouse" };
            caixa.classList.add("ad-ativo");
            if (arrastando.decidido) { e.preventDefault(); caixa.setPointerCapture(e.pointerId); pelaPosicao(e.clientX); }
        });
        caixa.addEventListener("pointermove", (e) => {
            if (!arrastando || e.pointerId !== arrastando.id) return;
            if (!arrastando.decidido) {
                const dx = Math.abs(e.clientX - arrastando.x), dy = Math.abs(e.clientY - arrastando.y);
                if (dx < 6 && dy < 6) return;
                if (dy > dx) { arrastando = null; caixa.classList.remove("ad-ativo"); return; }   // gesto vertical: é rolagem
                arrastando.decidido = true;
                caixa.setPointerCapture(e.pointerId);
            }
            pelaPosicao(e.clientX);
        });
        const soltar = (e) => {
            if (!arrastando || e.pointerId !== arrastando.id) return;
            if (!arrastando.decidido && e.type === "pointerup") pelaPosicao(e.clientX);   // toque rápido: pula para o ponto
            arrastando = null;
            caixa.classList.remove("ad-ativo");
        };
        caixa.addEventListener("pointerup", soltar);
        caixa.addEventListener("pointercancel", soltar);
    });

    // dica: a barra balança uma vez quando o caso aparece (some ao tocar)
    if (!reduzido && "IntersectionObserver" in window) {
        const verDica = new IntersectionObserver((entradas) => {
            entradas.forEach((e) => {
                if (!e.isIntersecting) return;
                verDica.unobserve(e.target);
                const caixa = e.target;
                caixa.classList.add("ad-dica");
                const tirar = () => caixa.classList.remove("ad-dica");
                caixa.addEventListener("animationend", tirar, { once: true });
                caixa.addEventListener("pointerdown", tirar, { once: true });
            });
        }, { threshold: 0.6 });
        document.querySelectorAll(".ad-comparar").forEach((c) => verDica.observe(c));
    }    /* ---------- laço de rolagem ---------- */

    let agendado = false;
    function aoRolar() {
        if (agendado) return;
        agendado = true;
        requestAnimationFrame(() => { agendado = false; topo.classList.toggle("solido", window.scrollY > 40); });
    }
    window.addEventListener("scroll", aoRolar, { passive: true });

    /* animações da abertura só rodam enquanto ela aparece na tela */
    const secaoAbertura = document.querySelector(".abertura");
    if (secaoAbertura && "IntersectionObserver" in window) {
        new IntersectionObserver(([e]) => secaoAbertura.classList.toggle("pausada", !e.isIntersecting))
            .observe(secaoAbertura);
    }
    aoRolar();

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
