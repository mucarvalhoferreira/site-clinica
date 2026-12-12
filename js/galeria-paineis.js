/* =========================================================
   GALERIA "TODOS OS CASOS": molduras modernas
   As fotos são montagens prontas, com faixas brancas separando
   cada etapa do tratamento. Aqui o site encontra essas faixas,
   recorta cada etapa e remonta a montagem em painéis com cantos
   arredondados e espaçamento igual. A foto original continua na
   página (escondida) e é ela que abre ao clicar para ampliar.
   As posições de cada etapa ficam gravadas no HTML (data-paineis em cada
   foto), então funciona até abrindo o site direto pelo arquivo.
   FOTO NOVA: sem data-paineis, o script tenta descobrir as etapas sozinho
   (só funciona com o site num servidor). Para gravar as posições, abra o
   site no servidor e rode no console:
   GaleriaPaineis.analisar(imagem) e copie o resultado para data-paineis.
   ========================================================= */
(function () {
    "use strict";

    const AMOSTRA = 720;          // tamanho da cópia pequena usada para achar as faixas
    const LIMITE_FAIXA = 0.86;    // fração de pixels brancos para uma linha contar como faixa
    const MIN_PAINEL = 0.12;      // painel menor que isso (da largura/altura) não é separado
    const MAX_LADO = 900;         // tamanho máximo de cada painel recortado

    function branco(d, i) {
        const r = d[i], g = d[i + 1], b = d[i + 2];
        return r > 212 && g > 212 && b > 212 && Math.max(r, g, b) - Math.min(r, g, b) < 26;
    }

    function analisar(img) {
        const escala = AMOSTRA / Math.max(img.naturalWidth, img.naturalHeight);
        const W = Math.max(1, Math.round(img.naturalWidth * escala));
        const H = Math.max(1, Math.round(img.naturalHeight * escala));
        const c = document.createElement("canvas");
        c.width = W; c.height = H;
        const g = c.getContext("2d", { willReadFrequently: true });
        g.drawImage(img, 0, 0, W, H);
        const d = g.getImageData(0, 0, W, H).data; // lança erro se a imagem não puder ser lida

        const linhaBranca = (y, x0, x1) => {
            let n = 0;
            for (let x = x0; x < x1; x++) if (branco(d, (y * W + x) * 4)) n++;
            return n / Math.max(1, x1 - x0);
        };
        const colunaBranca = (x, y0, y1) => {
            let n = 0;
            for (let y = y0; y < y1; y++) if (branco(d, (y * W + x) * 4)) n++;
            return n / Math.max(1, y1 - y0);
        };

        // tira as bordas brancas em volta de um retângulo
        const aparar = (r) => {
            let { x0, y0, x1, y1 } = r;
            while (y0 < y1 - 1 && linhaBranca(y0, x0, x1) >= LIMITE_FAIXA) y0++;
            while (y1 - 1 > y0 && linhaBranca(y1 - 1, x0, x1) >= LIMITE_FAIXA) y1--;
            while (x0 < x1 - 1 && colunaBranca(x0, y0, y1) >= LIMITE_FAIXA) x0++;
            while (x1 - 1 > x0 && colunaBranca(x1 - 1, y0, y1) >= LIMITE_FAIXA) x1--;
            return { x0, y0, x1, y1 };
        };

        // procura uma faixa branca que atravesse o retângulo inteiro
        const acharFaixa = (r, horizontal) => {
            const ini = horizontal ? r.y0 : r.x0, fim = horizontal ? r.y1 : r.x1;
            const tam = fim - ini, margem = Math.ceil(tam * MIN_PAINEL);
            let a = -1;
            for (let p = ini + margem; p < fim - margem; p++) {
                const f = horizontal ? linhaBranca(p, r.x0, r.x1) : colunaBranca(p, r.y0, r.y1);
                if (f >= LIMITE_FAIXA) { if (a < 0) a = p; }
                else if (a >= 0) return [a, p];
            }
            return acharLinhaFina(r, horizontal, ini + margem, fim - margem);
        };

        // algumas montagens usam só uma linha fininha e acinzentada: procura uma linha
        // clara bem estreita, com a foto (bem menos clara) dos dois lados
        const claro = (i) => {
            const r = d[i], g = d[i + 1], b = d[i + 2];
            return (r + g + b) / 3 > 172 && Math.max(r, g, b) - Math.min(r, g, b) < 48;
        };
        const fracClara = (p, horizontal, r) => {
            let n = 0, t = 0;
            if (horizontal) { for (let x = r.x0; x < r.x1; x++, t++) if (claro((p * W + x) * 4)) n++; }
            else { for (let y = r.y0; y < r.y1; y++, t++) if (claro((y * W + p) * 4)) n++; }
            return n / Math.max(1, t);
        };
        const acharLinhaFina = (r, horizontal, de, ate) => {
            const f = [];
            for (let p = de; p < ate; p++) f[p] = fracClara(p, horizontal, r);
            let melhor = null;
            for (let p = de + 6; p < ate - 6; p++) {
                if (f[p] < 0.8) continue;
                let b = p; while (b + 1 < ate && f[b + 1] >= 0.8 && b - p < 5) b++;
                if (b - p >= 5) { p = b; continue; }          // grossa demais: é foto clara, não linha
                const fora = Math.max(f[p - 5], f[b + 5]);
                if (fora < 0.45 && (!melhor || f[p] - fora > melhor.dif)) melhor = { a: p, b: b + 1, dif: f[p] - fora };
                p = b;
            }
            return melhor ? [Math.max(de, melhor.a - 1), Math.min(ate, melhor.b + 1)] : null;
        };

        // e outras têm as duas fotos encostadas, sem linha nenhuma: procura a "emenda",
        // uma linha inteira onde a imagem muda de repente em relação à vizinha
        const diferenca = (p, horizontal, r) => {
            let s = 0, t = 0;
            if (horizontal) {
                for (let x = r.x0; x < r.x1; x++, t++) {
                    const i = (p * W + x) * 4, j = ((p - 1) * W + x) * 4;
                    s += Math.abs(d[i] - d[j]) + Math.abs(d[i + 1] - d[j + 1]) + Math.abs(d[i + 2] - d[j + 2]);
                }
            } else {
                for (let y = r.y0; y < r.y1; y++, t++) {
                    const i = (y * W + p) * 4, j = (y * W + p - 1) * 4;
                    s += Math.abs(d[i] - d[j]) + Math.abs(d[i + 1] - d[j + 1]) + Math.abs(d[i + 2] - d[j + 2]);
                }
            }
            return s / Math.max(1, t) / 3;
        };
        const acharEmenda = (r, horizontal) => {
            const ini = horizontal ? r.y0 : r.x0, fim = horizontal ? r.y1 : r.x1;
            const de = ini + Math.ceil((fim - ini) * 0.3), ate = fim - Math.ceil((fim - ini) * 0.3);
            const D = [];
            for (let p = de - 6; p < ate + 6; p++) D[p] = diferenca(p, horizontal, r);
            let melhor = null;
            for (let p = de; p < ate; p++) {
                // a emenda pode ficar "borrada" em 2 linhas
                const salto = D[p] + Math.max(D[p - 1], D[p + 1]);
                let antes = 0, depois = 0;
                for (let k = 3; k <= 5; k++) { antes += D[p - k]; depois += D[p + k]; }
                const calmo = Math.min(antes, depois) / 3;   // pelo menos um dos lados é liso
                const f = salto / (calmo + 1);
                if (salto >= 24 && f >= 5 && (!melhor || f > melhor.f)) melhor = { p, f };
            }
            return melhor ? [melhor.p, melhor.p] : null;
        };

        const dividir = (r, nivel) => {
            r = aparar(r);
            if (nivel < 5) {
                for (const modo of ["faixa-h", "faixa-v", "emenda-h", "emenda-v"]) {
                    const horizontal = modo.endsWith("-h");
                    // a emenda só é procurada na montagem inteira (evita cortar dentro de uma foto)
                    const f = modo.startsWith("emenda") ? (nivel === 0 ? acharEmenda(r, horizontal) : null) : acharFaixa(r, horizontal);
                    if (!f) continue;
                    const [a, b] = f;
                    const r1 = horizontal ? { ...r, y1: a } : { ...r, x1: a };
                    const r2 = horizontal ? { ...r, y0: b } : { ...r, x0: b };
                    const filhos = [dividir(r1, nivel + 1), dividir(r2, nivel + 1)];
                    // junta divisões na mesma direção (ex.: 3 painéis em coluna)
                    const lista = [];
                    filhos.forEach((fi) => {
                        if (fi.tipo === (horizontal ? "coluna" : "linha")) lista.push(...fi.filhos);
                        else lista.push(fi);
                    });
                    return { tipo: horizontal ? "coluna" : "linha", filhos: lista, r };
                }
            }
            return { tipo: "painel", r };
        };

        const arvore = dividir({ x0: 0, y0: 0, x1: W, y1: H }, 0);
        return { arvore, fator: img.naturalWidth / W };
    }

    function recortar(img, r, fator) {
        const sx = r.x0 * fator, sy = r.y0 * fator;
        const sw = (r.x1 - r.x0) * fator, sh = (r.y1 - r.y0) * fator;
        const k = Math.min(1, MAX_LADO / Math.max(sw, sh));
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(sw * k)); c.height = Math.max(1, Math.round(sh * k));
        c.getContext("2d").drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
        return c.toDataURL("image/jpeg", 0.88);
    }

    function montar(no, img, fator) {
        if (no.tipo === "painel") {
            const p = document.createElement("span");
            p.className = "gp-painel";
            const foto = document.createElement("img");
            foto.alt = ""; foto.decoding = "async";
            foto.src = recortar(img, no.r, fator);
            p.appendChild(foto);
            return p;
        }
        const caixa = document.createElement("span");
        caixa.className = "gp-" + no.tipo;
        no.filhos.forEach((f) => {
            const el = montar(f, img, fator);
            // cada parte ocupa o espaço proporcional ao tamanho que tinha na montagem
            const tam = no.tipo === "coluna" ? f.r.y1 - f.r.y0 : f.r.x1 - f.r.x0;
            el.style.flexGrow = String(tam);
            caixa.appendChild(el);
        });
        return caixa;
    }

    /* ---- montagem a partir das posições já gravadas no HTML (data-paineis) ----
       Funciona em qualquer jeito de abrir o site, inclusive direto pelo arquivo,
       porque não precisa ler os pixels da foto: cada painel mostra o mesmo
       arquivo da foto, posicionado para aparecer só a sua etapa. */
    const FOLGA = 0.004; // corta uma beiradinha de cada etapa (evita fiapo da foto vizinha)

    const ajustes = new Set();
    function encaixar(p) {
        const w = p.clientWidth, h = p.clientHeight, img = p.firstChild;
        if (!w || !h || !img.naturalWidth) return;
        const [x0, y0, x1, y1] = p._r;
        const cw = (x1 - x0) * img.naturalWidth, ch = (y1 - y0) * img.naturalHeight;
        const s = Math.max(w / cw, h / ch); // preenche o painel sem distorcer
        img.style.width = img.naturalWidth * s + "px";
        img.style.height = img.naturalHeight * s + "px";
        img.style.left = -(x0 * img.naturalWidth * s) + (w - cw * s) / 2 + "px";
        img.style.top = -(y0 * img.naturalHeight * s) + (h - ch * s) / 2 + "px";
    }
    const observador = "ResizeObserver" in window ? new ResizeObserver((es) => es.forEach((e) => encaixar(e.target))) : null;
    window.addEventListener("resize", () => ajustes.forEach(encaixar));

    function montarSalvo(no, src) {
        if (no.t === "p") {
            const p = document.createElement("span");
            p.className = "gp-painel gp-salvo";
            const [a, b, c, d] = no.r;
            p._r = [Math.min(1, a + FOLGA), Math.min(1, b + FOLGA), Math.max(0, c - FOLGA), Math.max(0, d - FOLGA)];
            const foto = document.createElement("img");
            foto.alt = ""; foto.decoding = "async";
            foto.loading = "lazy";
            foto.addEventListener("load", () => encaixar(p));
            foto.src = src;
            p.appendChild(foto);
            ajustes.add(p);
            if (observador) observador.observe(p);
            return p;
        }
        const caixa = document.createElement("span");
        caixa.className = no.t === "c" ? "gp-coluna" : "gp-linha";
        no.f.forEach((f) => {
            const el = montarSalvo(f, src);
            el.style.flexGrow = String(1000 * (no.t === "c" ? f.r[3] - f.r[1] : f.r[2] - f.r[0])); // x1000: soma abaixo de 1 não preencheria o espaço
            caixa.appendChild(el);
        });
        return caixa;
    }

    function preparar(botao) {
        const img = botao.querySelector("img");
        if (!img || botao.dataset.gpFeito) return;

        // 1) posições gravadas: monta na hora, sem esperar nem ler a foto
        if (img.dataset.paineis) {
            try {
                const arvore = JSON.parse(img.dataset.paineis);
                botao.dataset.gpFeito = "1";
                const camada = document.createElement("span");
                camada.className = "gp-paineis";
                camada.setAttribute("aria-hidden", "true");
                camada.appendChild(montarSalvo(arvore, img.getAttribute("src")));
                botao.appendChild(camada);
                botao.classList.add("gp-pronto");
                return;
            } catch (e) { /* posições com defeito: tenta descobrir sozinho abaixo */ }
        }

        // 2) foto nova sem posições gravadas: descobre as etapas lendo a foto
        const fazer = () => {
            if (botao.dataset.gpFeito || !img.naturalWidth) return;
            botao.dataset.gpFeito = "1";
            try {
                const { arvore, fator } = analisar(img);
                const camada = document.createElement("span");
                camada.className = "gp-paineis";
                camada.setAttribute("aria-hidden", "true");
                camada.appendChild(montar(arvore, img, fator));
                botao.appendChild(camada);
                botao.classList.add("gp-pronto");
            } catch (e) {
                /* sem permissão para ler a imagem: fica a foto original */
            }
        };
        if (img.complete) fazer();
        else img.addEventListener("load", fazer, { once: true });
    }

    // usado para recalcular as posições quando entrar uma foto nova (ver comentário no topo)
    window.GaleriaPaineis = { analisar };

    function iniciar() {
        document.querySelectorAll(".galeria-foto").forEach(preparar);
        // fotos escondidas (Ver mais) carregam depois: prepara quando aparecerem
        new MutationObserver((mudancas) => {
            mudancas.forEach((m) => { if (m.target.classList && m.target.classList.contains("galeria-foto")) preparar(m.target); });
        }).observe(document.querySelector(".galeria") || document.body, { attributes: true, attributeFilter: ["hidden"], subtree: true });
    }

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar);
    else iniciar();
})();
