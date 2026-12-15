/* =========================================================
   IMPLANTE 3D QUE ACOMPANHA A PÁGINA
   Um implante dentário (coroa de porcelana, pilar e implante de titânio)
   desenhado pelo próprio site com three.js. Ele aparece nos lugares
   marcados com data-implante e muda de estado conforme a pessoa rola:

     data-implante="peca"    cena "peça por peça": monta, abre, destaca
                             cada parte e no fim vira vidro (planejamento)
     data-implante="montado" implante inteiro girando devagar
     data-implante="vidro"   implante em vidro com contorno dourado
     data-implante="dente"   um dente inteiro (coroa e duas raízes) em vidro dourado

   O desenho é feito numa única tela fixa, só dentro do espaço reservado
   de cada marcação (nunca por cima de textos). Sem WebGL, sem internet
   para baixar o three.js ou com pouca bateria, fica o desenho de reserva
   em linha dourada que já está dentro de cada marcação.
   ========================================================= */
(function () {
    "use strict";

    const ancoras = [...document.querySelectorAll("[data-implante]")];
    if (!ancoras.length) return;

    const SEM_MOVIMENTO = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const limitar = (v, a, b) => Math.min(b, Math.max(a, v));
    const suave = (x) => x * x * (3 - 2 * x);

    /* ---------- cena "peça por peça": as etapas trocam sozinhas com o tempo ----------
       A página rola normalmente. Enquanto a cena está na tela, cada etapa fica
       alguns segundos e passa para a próxima (coroa, pilar, implante, planejamento)
       e depois recomeça. Pausa com o mouse sobre o texto, para dar tempo de ler. */
    const cena = document.querySelector(".peca");
    const passos = cena ? [...cena.querySelectorAll("[data-passo]")] : [];
    const pontos = cena ? [...cena.querySelectorAll(".peca-ponto")] : [];
    const TEMPO_PASSO = [4200, 3800, 3800, 3800, 4600];   // milissegundos em cada etapa
    let passoAtual = 0, relogio = null, naTela = false, pausado = false;

    function mostrarPasso(passo) {
        passoAtual = passo;
        passos.forEach((el, i) => el.classList.toggle("ativo", i === passo));
        pontos.forEach((el, i) => el.classList.toggle("ativo", i === passo));
        cena.dataset.passo = String(passo);
        window.dispatchEvent(new Event("implante:acordar"));
    }
    function agendar() {
        clearTimeout(relogio);
        if (!naTela || pausado || document.hidden) return;
        relogio = setTimeout(() => {
            mostrarPasso((passoAtual + 1) % passos.length);
            agendar();
        }, TEMPO_PASSO[passoAtual] || 4000);
    }
    if (cena && passos.length) {
        mostrarPasso(0);
        // os pontinhos levam direto a cada etapa
        pontos.forEach((ponto, i) => ponto.addEventListener("click", () => { mostrarPasso(i); agendar(); }));
        const texto = cena.querySelector(".peca-texto");
        if (texto) {
            texto.addEventListener("mouseenter", () => { pausado = true; agendar(); });
            texto.addEventListener("mouseleave", () => { pausado = false; agendar(); });
            texto.addEventListener("focusin", () => { pausado = true; agendar(); });
            texto.addEventListener("focusout", () => { pausado = false; agendar(); });
        }
        new IntersectionObserver(([e]) => { naTela = e.isIntersecting; agendar(); }, { threshold: 0.35 }).observe(cena);
        document.addEventListener("visibilitychange", agendar);
    }
    // "ver tratamento" abre a mesma janela dos cartões de tratamentos
    document.querySelectorAll("[data-abre-tratamento]").forEach((b) => b.addEventListener("click", () => {
        const alvo = document.querySelector(`.tratamento[data-treatment="${b.dataset.abreTratamento}"]`);
        if (alvo) alvo.click();
    }));

    /* ---------- o modelo 3D ---------- */
    function iniciar3D() {
        const THREE = window.THREE;
        if (!THREE) return;

        let renderer;
        try {
            renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
        } catch (e) { return; }
        if (!renderer.getContext()) return;

        const tela = renderer.domElement;
        tela.className = "implante-tela";
        tela.setAttribute("aria-hidden", "true");
        document.body.appendChild(tela);
        renderer.setClearColor(0x000000, 0);
        renderer.outputEncoding = THREE.sRGBEncoding;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.05;
        renderer.setScissorTest(true);

        const cena3d = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(26, 1, 1, 20000);

        // reflexos: um "estúdio" simples com painéis de luz, transformado em mapa de ambiente
        const estudio = new THREE.Scene();
        estudio.background = new THREE.Color(0x2a3442);
        const painel = (cor, x, y, z, w, h, ry) => {
            const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: cor, side: THREE.DoubleSide }));
            m.position.set(x, y, z); m.rotation.y = ry || 0; m.lookAt(0, 0, 0);
            estudio.add(m);
        };
        painel(0xffffff, 0, 6, 4, 10, 3);
        painel(0xfff3d6, -7, 2, 2, 4, 8);
        painel(0xdbe8ff, 7, 1, -2, 4, 8);
        painel(0x9fb3cc, 0, -6, 0, 12, 4);
        const pmrem = new THREE.PMREMGenerator(renderer);
        cena3d.environment = pmrem.fromScene(estudio, 0.03).texture;

        cena3d.add(new THREE.HemisphereLight(0xffffff, 0x6d7c90, 0.55));
        const luzChave = new THREE.DirectionalLight(0xffffff, 1.6);
        luzChave.position.set(3, 5, 6);
        cena3d.add(luzChave);
        const luzContorno = new THREE.DirectionalLight(0xffe2a8, 0.9);
        luzContorno.position.set(-5, 2, -4);
        cena3d.add(luzContorno);

        /* --- materiais --- */
        const porcelana = new THREE.MeshPhysicalMaterial({ color: 0xf7f3ec, roughness: 0.3, metalness: 0, clearcoat: 0.9, clearcoatRoughness: 0.12, transparent: true });
        const titanio = new THREE.MeshPhysicalMaterial({ color: 0xc4c9d1, roughness: 0.32, metalness: 1, transparent: true });
        const titanio2 = titanio.clone();
        const ouro = new THREE.MeshPhysicalMaterial({ color: 0xd9ab4a, roughness: 0.22, metalness: 1, transparent: true });
        const originais = new Map();
        [porcelana, titanio, titanio2, ouro].forEach((m) => originais.set(m, {
            color: m.color.clone(), roughness: m.roughness, metalness: m.metalness,
        }));
        const corVidro = new THREE.Color(0xeaf2ff);

        /* --- peças --- */
        // perfis escritos de cima para baixo: invertidos para as faces ficarem viradas para fora
        const lathe = (pts, seg) => new THREE.LatheGeometry(pts.slice().reverse().map(([x, y]) => new THREE.Vector2(x, y)), seg || 72);

        // coroa: perfil girado + cúspides no topo
        const perfilCoroa = [[0, 1.07], [0.14, 1.09], [0.32, 1.13], [0.48, 1.1], [0.59, 1.0], [0.65, 0.86], [0.67, 0.66],
            [0.64, 0.46], [0.56, 0.3], [0.45, 0.17], [0.36, 0.09], [0.31, 0.03], [0.29, 0], [0.18, 0], [0, 0]];
        const gCoroa = lathe(perfilCoroa, 96);
        const pos = gCoroa.attributes.position, v = new THREE.Vector3();
        for (let i = 0; i < pos.count; i++) {
            v.fromBufferAttribute(pos, i);
            const r = Math.hypot(v.x, v.z), ang = Math.atan2(v.z, v.x);
            if (v.y > 0.88) v.y += Math.cos(ang * 4) * 0.065 * limitar((v.y - 0.88) / 0.25, 0, 1);
            if (v.y > 0.95 && r < 0.22) v.y -= 0.05 * (1 - r / 0.22);       // sulco central
            pos.setXYZ(i, v.x, v.y, v.z);
        }
        gCoroa.computeVertexNormals();
        const coroa = new THREE.Group();
        coroa.add(new THREE.Mesh(gCoroa, porcelana));
        const BASE_COROA = 0.2;

        // pilar (conexão entre a coroa e o implante)
        const perfilPilar = [[0, 0.62], [0.16, 0.62], [0.2, 0.58], [0.23, 0.22], [0.27, 0.1], [0.3, 0.05], [0.3, -0.02], [0.26, -0.06], [0, -0.06]];
        const pilar = new THREE.Group();
        pilar.add(new THREE.Mesh(lathe(perfilPilar, 6 * 8), titanio));
        const sextavado = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.16, 6), titanio);
        sextavado.position.y = -0.14;
        pilar.add(sextavado);

        // implante (raiz de titânio com rosca) + anel dourado
        const raioCorpo = (y) => (y > -0.3 ? 0.3 : y > -1.2 ? 0.29 - (-(y + 0.3)) * (0.07 / 0.9) : 0.22 - (-(y + 1.2)) * 0.25);
        const perfilImplante = [[0, -0.08], [0.3, -0.08], [0.31, -0.16], [0.29, -0.3], [0.22, -1.2], [0.16, -1.45], [0.09, -1.57], [0, -1.6]];
        const implante = new THREE.Group();
        implante.add(new THREE.Mesh(lathe(perfilImplante, 72), titanio2));
        const voltas = 9, yIni = -0.32, yFim = -1.42;
        const helice = new THREE.Curve();
        helice.getPoint = function (t) {
            const y = yIni + (yFim - yIni) * t, a = t * voltas * Math.PI * 2;
            const r = raioCorpo(y) + 0.012;
            return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
        };
        implante.add(new THREE.Mesh(new THREE.TubeGeometry(helice, 720, 0.034, 8, false), titanio2));
        const anel = new THREE.Mesh(new THREE.TorusGeometry(0.305, 0.022, 12, 72), ouro);
        anel.rotation.x = Math.PI / 2; anel.position.y = -0.1;
        implante.add(anel);

        // contornos dourados (modo "vidro"/planejamento): meridianos e anéis de cada peça
        const linhaOuro = new THREE.LineBasicMaterial({ color: 0xe6bd5c, transparent: true, opacity: 0 });
        function contorno(perfil, meridianos, aneis) {
            const pts = [];
            for (let k = 0; k < meridianos; k++) {
                const a = (k / meridianos) * Math.PI * 2;
                for (let i = 0; i < perfil.length - 1; i++) {
                    const [x1, y1] = perfil[i], [x2, y2] = perfil[i + 1];
                    pts.push(new THREE.Vector3(Math.cos(a) * x1, y1, Math.sin(a) * x1), new THREE.Vector3(Math.cos(a) * x2, y2, Math.sin(a) * x2));
                }
            }
            aneis.forEach((i) => {
                const [x, y] = perfil[i];
                for (let k = 0; k < 64; k++) {
                    const a1 = (k / 64) * Math.PI * 2, a2 = ((k + 1) / 64) * Math.PI * 2;
                    pts.push(new THREE.Vector3(Math.cos(a1) * x, y, Math.sin(a1) * x), new THREE.Vector3(Math.cos(a2) * x, y, Math.sin(a2) * x));
                }
            });
            return new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), linhaOuro);
        }
        coroa.add(contorno(perfilCoroa, 12, [2, 5, 6, 9]));
        pilar.add(contorno(perfilPilar, 8, [3, 5]));
        implante.add(contorno(perfilImplante, 10, [1, 3, 4, 5]));

        const modelo = new THREE.Group();
        modelo.add(coroa, pilar, implante);

        // dente inteiro (data-implante="dente"): a mesma coroa com duas raízes
        const perfilRaiz = [[0, 0.28], [0.26, 0.28], [0.27, 0.05], [0.25, -0.4], [0.2, -0.85], [0.12, -1.18], [0.05, -1.3], [0, -1.31]];
        const dente = new THREE.Group();
        dente.add(new THREE.Mesh(gCoroa, porcelana));
        dente.add(contorno(perfilCoroa, 12, [2, 5, 6, 9]));
        [-1, 1].forEach((lado) => {
            const raiz = new THREE.Group();
            raiz.add(new THREE.Mesh(lathe(perfilRaiz, 48), porcelana));
            raiz.add(contorno(perfilRaiz, 8, [2, 3, 4]));
            raiz.position.x = 0.17 * lado;
            raiz.rotation.z = 0.1 * lado;
            dente.add(raiz);
        });
        dente.position.y = 0.09;
        dente.visible = false;

        const corpo = new THREE.Group();      // inclinação e giro
        corpo.add(modelo, dente);
        cena3d.add(corpo);

        /* --- estado animado (vai suavemente até o alvo) --- */
        const est = { abre: 0, vidro: 0, foco: [1, 1, 1], opacidade: 0, giro: 0 };
        const alvo = { abre: 0, vidro: 0, foco: [1, 1, 1] };
        let mouseX = 0, mouseY = 0;
        window.addEventListener("pointermove", (e) => {
            mouseX = (e.clientX / window.innerWidth) * 2 - 1;
            mouseY = (e.clientY / window.innerHeight) * 2 - 1;
        }, { passive: true });

        function definirAlvo(ancora) {
            const tipo = ancora.dataset.implante;
            alvo.abre = 0; alvo.vidro = 0; alvo.foco = [1, 1, 1];
            if (tipo === "vidro" || tipo === "dente") alvo.vidro = 1;
            if (tipo === "peca") {
                const passo = Number(cena && cena.dataset.passo) || 0;
                if (passo >= 1 && passo <= 3) {
                    alvo.abre = 1;
                    alvo.foco = [0.16, 0.16, 0.16];
                    alvo.foco[passo - 1] = 1;
                }
                if (passo >= 4) alvo.vidro = 1;
            }
        }

        function aplicarMateriais() {
            const g = est.vidro;
            [[porcelana, 0], [titanio, 1], [sextavado.material, 1], [titanio2, 2], [ouro, 2]].forEach(([m, peca]) => {
                const o = originais.get(m);
                if (!o) return;
                m.color.copy(o.color).lerp(corVidro, g * 0.85);
                m.metalness = o.metalness * (1 - g);
                m.roughness = o.roughness + (0.06 - o.roughness) * g;
                m.opacity = est.foco[peca] * (1 - g * 0.8);
                m.depthWrite = m.opacity > 0.6;
            });
            linhaOuro.opacity = g * 0.85;
        }

        /* --- tamanho da tela e câmera (1 unidade = 1 pixel no plano do modelo) --- */
        let W = 0, H = 0;
        function medir() {
            W = window.innerWidth; H = window.innerHeight;
            renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, W < 700 ? 1.75 : 2));
            renderer.setSize(W, H, false);
            camera.aspect = W / H;
            const d = (H / 2) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
            camera.position.set(W / 2, -H / 2, d);
            camera.near = d / 10; camera.far = d * 10;
            camera.lookAt(W / 2, -H / 2, 0);
            camera.updateProjectionMatrix();
        }
        medir();
        window.addEventListener("resize", () => { medir(); acordar(); });

        /* --- qual marcação está na tela --- */
        let ativa = null;
        function escolherAncora() {
            let melhor = null, area = 0;
            ancoras.forEach((a) => {
                const r = a.getBoundingClientRect();
                const vis = Math.max(0, Math.min(r.bottom, H) - Math.max(r.top, 0)) * Math.max(0, Math.min(r.right, W) - Math.max(r.left, 0));
                if (vis > area && r.width > 20 && r.height > 20) { area = vis; melhor = a; }
            });
            return melhor;
        }

        let anterior = 0, rodando = false;
        function quadro(agora) {
            const dt = Math.min(0.05, (agora - (anterior || agora)) / 1000);
            anterior = agora;

            const a = escolherAncora();
            if (a !== ativa) {
                if (a && ativa) est.opacidade = 0;            // troca de lugar: some e reaparece
                ativa = a || ativa;
            }
            const alvoOp = a ? 1 : 0;
            est.opacidade += (alvoOp - est.opacidade) * Math.min(1, dt * 6);

            if (!a && est.opacidade < 0.01) {
                renderer.setScissor(0, 0, W, H);
                renderer.clear();
                tela.style.opacity = "0";
                rodando = false; anterior = 0;
                return;
            }
            definirAlvo(ativa);
            const k = Math.min(1, dt * 4.5);
            est.abre += (alvo.abre - est.abre) * k;
            est.vidro += (alvo.vidro - est.vidro) * k;
            for (let i = 0; i < 3; i++) est.foco[i] += (alvo.foco[i] - est.foco[i]) * k;
            aplicarMateriais();

            // peças se afastando
            const e = suave(limitar(est.abre, 0, 1));
            coroa.position.y = BASE_COROA + 0.78 * e;
            coroa.rotation.z = -0.12 * e;
            pilar.position.y = 0.3 * e;
            implante.position.y = -0.48 * e;
            modelo.position.y = 0.18 - 0.08 * e;

            // giro e inclinação
            if (!SEM_MOVIMENTO) est.giro += dt * (0.35 + 0.25 * e);
            corpo.rotation.y = est.giro + mouseX * 0.25;
            corpo.rotation.x = 0.16 + mouseY * 0.08;
            corpo.rotation.z = -0.06;

            // posição e tamanho: centro do espaço reservado
            const r = ativa.getBoundingClientRect();
            const ehDente = ativa.dataset.implante === "dente";
            modelo.visible = !ehDente;
            dente.visible = ehDente;
            const altura = ehDente ? 2.75 : 3.35 + 1.3 * e;
            const escala = Math.min((r.height * 0.88) / altura, (r.width * 0.88) / 1.8);
            corpo.position.set(r.left + r.width / 2, -(r.top + r.height / 2), 0);
            corpo.scale.setScalar(escala);

            tela.style.opacity = String(est.opacidade);
            const x0 = Math.max(0, r.left), y0 = Math.max(0, r.top);
            const x1 = Math.min(W, r.right), y1 = Math.min(H, r.bottom);
            renderer.setScissor(0, 0, W, H);
            renderer.clear();
            if (x1 > x0 && y1 > y0) {
                renderer.setScissor(x0, H - y1, x1 - x0, y1 - y0);
                renderer.render(cena3d, camera);
            }
            requestAnimationFrame(quadro);
        }
        function acordar() {
            if (rodando) return;
            rodando = true;
            requestAnimationFrame(quadro);
        }
        window.addEventListener("scroll", acordar, { passive: true });
        window.addEventListener("implante:acordar", acordar);
        document.addEventListener("visibilitychange", () => { if (!document.hidden) acordar(); });
        renderer.autoClear = false;
        document.documentElement.classList.add("implante-3d");
        acordar();
    }

    // o three.js vem antes deste arquivo (defer); se não carregou, fica o desenho de reserva
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar3D);
    else iniciar3D();
})();
