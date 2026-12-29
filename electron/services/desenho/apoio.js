/*
 * (2.33) O APOIO DOS DESENHOS: o que todo desenho animado precisa, ja pronto e com
 * tudo saindo do instante `t` (nada de sorteio por quadro: use A.acaso, com semente).
 * Roda dentro da pagina isolada do gravador (gravador.ts), antes do codigo do desenho.
 * Mudou uma funcao? A lista que o Claude le mora em modulos/claude/shared/ferramentas.ts.
 */
window.A = (() => {
  // ------------------------------------------------------------ o ritmo
  const entre = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v))
  const mistura = (a, b, k) => a + (b - a) * k
  /** 0 antes de `a`, 1 depois de `b`, reto no meio. */
  const vai = (t, a, b) => (b <= a ? (t >= a ? 1 : 0) : entre((t - a) / (b - a)))
  const suave = (t, a, b) => { const k = vai(t, a, b); return k * k * (3 - 2 * k) }
  const entra = (k) => entre(k) ** 3
  const sai = (k) => 1 - (1 - entre(k)) ** 3
  const meio = (k) => { k = entre(k); return k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2 }
  /** Passa um pouco do lugar e volta. */
  const mola = (k, quanto = 1.7) => { k = entre(k); return 1 + (quanto + 1) * (k - 1) ** 3 + quanto * (k - 1) ** 2 }
  /** 0 antes de `em`, 1 em cima, e some: a pancada de luz de um momento. */
  const pulso = (t, em, dura = 0.4) => (t < em ? 0 : Math.exp((-(t - em) * 3) / dura))
  /** Numeros sorteados que sao sempre os mesmos: acaso(7) devolve uma funcao. */
  const acaso = (semente = 1) => () => {
    semente = (semente + 0x6d2b79f5) | 0
    let t = Math.imul(semente ^ (semente >>> 15), 1 | semente)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  // ------------------------------------------------------------ a luz
  const brilho = (g, x, y, r, cor, forca = 1) => {
    if (forca <= 0 || r <= 0) return
    const d = g.createRadialGradient(x, y, 0, x, y, r)
    d.addColorStop(0, cor)
    d.addColorStop(1, 'rgba(0,0,0,0)')
    g.save()
    g.globalCompositeOperation = 'lighter'
    g.globalAlpha *= entre(forca)
    g.fillStyle = d
    g.fillRect(x - r, y - r, r * 2, r * 2)
    g.restore()
  }
  const clarao = (g, forca, cor = '#ffffff') => {
    if (forca <= 0) return
    g.save()
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.globalAlpha = entre(forca)
    g.fillStyle = cor
    g.fillRect(0, 0, g.canvas.width, g.canvas.height)
    g.restore()
  }
  /** Quanto a tela treme (px) depois de uma pancada em `em`. */
  const tremor = (t, em, forca = 16) => { const k = pulso(t, em, 0.35) * forca; return { x: Math.sin((t - em) * 90) * k, y: Math.cos((t - em) * 77) * k } }

  // ------------------------------------------------------------ as particulas
  const poeira = (g, t, { n = 80, cor = '#ffffff', semente = 77, sobe = 30, forca = 0.8, tamanho = 2.4 } = {}) => {
    const q = acaso(semente)
    const { width: W, height: H } = g.canvas
    g.save()
    g.globalCompositeOperation = 'lighter'
    g.fillStyle = cor
    for (let i = 0; i < n; i++) {
      const [px, py, r, fase, v, k] = [q() * W, q() * H, 0.4 + q() * tamanho, q() * 6.28, 0.5 + q(), 0.4 + q() * 0.6]
      const a = forca * k * (0.5 + 0.5 * Math.sin(t * 2.4 + fase))
      if (a <= 0.01) continue
      g.globalAlpha = entre(a)
      g.beginPath()
      g.arc(px + Math.sin(t * 0.7 + fase) * 12, (((py - t * sobe * v) % H) + H) % H, r, 0, 7)
      g.fill()
    }
    g.restore()
  }
  /** Fagulhas para todo lado. `t` = segundos desde o estouro (antes dele, nada). */
  const estouro = (g, t, { x, y, cor = '#ffd36b', n = 46, alcance = 520, dura = 1.1, semente = 3, anel = true } = {}) => {
    if (t < 0 || t > dura) return
    const q = acaso(semente)
    const k = sai(t / dura)
    g.save()
    g.globalCompositeOperation = 'lighter'
    g.fillStyle = cor
    for (let i = 0; i < n; i++) {
      const [a, d, r] = [q() * 6.283, (0.35 + 0.65 * q()) * alcance * k, (2 + q() * 4.5) * (1 - k)]
      g.globalAlpha = (1 - k) * 0.95
      g.beginPath()
      g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d + 90 * k * k, Math.max(0.1, r), 0, 7)
      g.fill()
    }
    if (anel) {
      g.globalAlpha = (1 - k) * 0.8
      g.strokeStyle = cor
      g.lineWidth = 14 * (1 - k) + 1
      g.beginPath()
      g.arc(x, y, alcance * (0.3 + 0.7 * k), 0, 7)
      g.stroke()
    }
    g.restore()
  }

  // ------------------------------------------------------------ o traco que se desenha
  /** Um caminho de SVG ("M0 0C..."), com o tamanho e o ponto em cada fracao dele. */
  const traco = (d) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    el.setAttribute('d', d)
    const tamanho = el.getTotalLength()
    return {
      path: new Path2D(d),
      tamanho,
      ponto: (p) => {
        const a = el.getPointAtLength(tamanho * entre(p))
        const b = el.getPointAtLength(Math.min(tamanho, tamanho * entre(p) + 1))
        return { x: a.x, y: a.y, angulo: Math.atan2(b.y - a.y, b.x - a.x) }
      },
    }
  }
  /** Risca o caminho de 0 ate `p`, com brilho em volta e o miolo claro. */
  const riscar = (g, tr, p, { cor = '#ffffff', grossura = 8, luz = 0.8, miolo = '#ffffff' } = {}) => {
    if (p <= 0) return
    g.save()
    g.lineCap = g.lineJoin = 'round'
    if (p < 1) g.setLineDash([tr.tamanho * p, tr.tamanho * 2])
    if (luz > 0) {
      g.save()
      g.globalCompositeOperation = 'lighter'
      g.strokeStyle = g.shadowColor = cor
      for (const [borrao, k] of [[60, 0.5], [22, 0.8]]) {
        g.shadowBlur = borrao * luz
        g.globalAlpha = k * Math.min(1, luz)
        g.lineWidth = grossura * 1.3
        g.stroke(tr.path)
      }
      g.restore()
    }
    g.strokeStyle = cor
    g.lineWidth = grossura
    g.stroke(tr.path)
    if (miolo) {
      g.globalAlpha *= 0.85
      g.strokeStyle = miolo
      g.lineWidth = grossura * 0.36
      g.stroke(tr.path)
    }
    g.restore()
  }

  // ------------------------------------------------------------ a camera com profundidade
  /**
   * Cada camada tem um `z`: 0 anda com a camera, maior fica mais longe (anda menos),
   * negativo vem para perto (anda mais). Desenha das de longe para as de perto; dentro
   * de `desenha`, (0, 0) e o meio da tela.
   */
  const camera = (g, { x = 0, y = 0, zoom = 1, gira = 0 } = {}, camadas) => {
    const { width: W, height: H } = g.canvas
    for (const c of [...camadas].sort((a, b) => (b.z ?? 0) - (a.z ?? 0))) {
      const k = 1 / Math.max(0.15, 1 + (c.z ?? 0))
      g.save()
      g.translate(W / 2, H / 2)
      g.rotate(gira * k)
      const e = Math.max(0.01, 1 + (zoom - 1) * k)
      g.scale(e, e)
      g.translate(-x * k, -y * k)
      c.desenha(g)
      g.restore()
    }
  }

  // ------------------------------------------------------------ as imagens e a malha
  /** A imagem enchendo a tela toda (ou a caixa), com o foco de 0 a 1. */
  const cobrir = (g, img, { x = 0, y = 0, w = g.canvas.width, h = g.canvas.height, focoX = 0.5, focoY = 0.5, zoom = 1 } = {}) => {
    const e = Math.max(w / img.width, h / img.height) * zoom
    g.save()
    g.beginPath()
    g.rect(x, y, w, h)
    g.clip()
    g.imageSmoothingQuality = 'high'
    g.drawImage(img, x + (w - img.width * e) * focoX, y + (h - img.height * e) * focoY, img.width * e, img.height * e)
    g.restore()
  }
  /**
   * A MALHA: a imagem numa grade que se dobra. `dobra(u, v)` recebe o ponto da imagem
   * (0 a 1) e devolve quanto ele anda, em px da tela: {x, y}. E o "rig leve": cabelo e
   * capa ao vento, o peito respirando, uma piscada (as dobras prontas vem logo abaixo).
   */
  const malha = (g, img, { x, y, w, h, colunas = 14, linhas = 14, dobra }) => {
    const p = []
    for (let j = 0; j <= linhas; j++)
      for (let i = 0; i <= colunas; i++) {
        const [u, v] = [i / colunas, j / linhas]
        const d = dobra(u, v)
        p.push([u * img.width, v * img.height, x + u * w + d.x, y + v * h + d.y])
      }
    g.save()
    g.imageSmoothingQuality = 'high'
    for (let j = 0; j < linhas; j++)
      for (let i = 0; i < colunas; i++) {
        const a = p[j * (colunas + 1) + i], b = p[j * (colunas + 1) + i + 1], c = p[(j + 1) * (colunas + 1) + i], d = p[(j + 1) * (colunas + 1) + i + 1]
        triangulo(g, img, a, b, c)
        triangulo(g, img, d, c, b)
      }
    g.restore()
  }
  function triangulo(g, img, a, b, c) {
    const det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
    if (!det) return
    const m = (k) => [((b[k] - a[k]) * (c[1] - a[1]) - (c[k] - a[k]) * (b[1] - a[1])) / det, ((c[k] - a[k]) * (b[0] - a[0]) - (b[k] - a[k]) * (c[0] - a[0])) / det]
    const [mx, my] = [m(2), m(3)]
    // Um triz maior que ele: sem isto apareceria a emenda entre dois triangulos.
    const fora = (q, r, s) => {
      const [l1, l2] = [Math.hypot(r[2] - q[2], r[3] - q[3]) || 1, Math.hypot(s[2] - q[2], s[3] - q[3]) || 1]
      const [ax, ay, bx, by] = [(r[2] - q[2]) / l1, (r[3] - q[3]) / l1, (s[2] - q[2]) / l2, (s[3] - q[3]) / l2]
      const k = 1.1 / Math.max(0.25, Math.abs(ax * by - ay * bx))
      return [q[2] - (ax + bx) * k, q[3] - (ay + by) * k]
    }
    g.save()
    g.beginPath()
    g.moveTo(...fora(a, b, c))
    g.lineTo(...fora(b, a, c))
    g.lineTo(...fora(c, a, b))
    g.closePath()
    g.clip()
    g.transform(mx[0], my[0], mx[1], my[1], a[2] - mx[0] * a[0] - mx[1] * a[1], a[3] - my[0] * a[0] - my[1] * a[1])
    // So o pedaco da imagem que este triangulo usa.
    const [x0, y0] = [Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])) - 2), Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])) - 2)]
    const [x1, y1] = [Math.min(img.width, Math.ceil(Math.max(a[0], b[0], c[0])) + 2), Math.min(img.height, Math.ceil(Math.max(a[1], b[1], c[1])) + 2)]
    if (x1 > x0 && y1 > y0) g.drawImage(img, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0)
    g.restore()
  }
  /** Cabelo, capa, roupa: preso de um lado (`prende`), e a ponta solta balanca. `forca` em px. */
  const vento = (t, { forca = 18, prende = 'cima', ondas = 1.2, ritmo = 1, desde = 0 } = {}) => (u, v) => {
    const longe = { cima: v, baixo: 1 - v, esquerda: u, direita: 1 - u }[prende]
    const k = entre((longe - desde) / (1 - desde)) ** 1.5 * forca
    const f = t * 3.2 * ritmo - longe * ondas * 6.283
    const deLado = prende === 'esquerda' || prende === 'direita'
    const [a, b] = [Math.sin(f) * k + Math.sin(f * 1.7 + 1) * k * 0.3, Math.cos(f * 0.9) * k * 0.25]
    return deLado ? { x: b, y: a } : { x: a, y: b }
  }
  /** O peito sobe e abre um pouco em volta de (cx, cy), e o que esta em cima acompanha. */
  const respira = (t, { forca = 7, cx = 0.5, cy = 0.75, raio = 0.45, ritmo = 1 } = {}) => (u, v) => {
    const s = 0.5 - 0.5 * Math.cos(t * 1.9 * ritmo)
    const perto = Math.exp(-(((u - cx) / raio) ** 2 + ((v - cy) / raio) ** 2))
    const acima = v < cy ? 1 : perto
    return { x: (u - cx) * 2 * perto * forca * s, y: -forca * 0.7 * s * acima * (v < 0.98 ? 1 : 0) }
  }
  /** Piscada: fecha os olhos (caixas em fracao da imagem) em cada instante de `em`. `altura` = a altura da imagem na tela (px). */
  const pisca = (t, { olhos, em = [], dura = 0.2, altura }) => {
    const k = Math.max(0, ...em.map((q) => { const d = Math.abs(t - q) / (dura / 2); return d >= 1 ? 0 : 1 - d * d }))
    return (u, v) => {
      if (k <= 0) return { x: 0, y: 0 }
      for (const o of olhos) {
        const dentro = entre(1.6 - Math.abs((u - (o.x + o.w / 2)) / (o.w / 2)) * 1.2)
        if (dentro <= 0 || v < o.y - o.h || v > o.y + o.h) continue
        // A palpebra de cima desce ate a de baixo; a pele acima estica para cobrir.
        const alvo = v < o.y ? (v - (o.y - o.h)) / o.h : 1 - (v - o.y) / o.h
        return { x: 0, y: alvo * o.h * 0.92 * altura * k * dentro }
      }
      return { x: 0, y: 0 }
    }
  }
  const juntas = (...dobras) => (u, v) => dobras.reduce((s, f) => { const d = f(u, v); return { x: s.x + d.x, y: s.y + d.y } }, { x: 0, y: 0 })

  return { entre, mistura, vai, suave, entra, sai, meio, mola, pulso, acaso, brilho, clarao, tremor, poeira, estouro, traco, riscar, camera, cobrir, malha, vento, respira, pisca, juntas }
})()
