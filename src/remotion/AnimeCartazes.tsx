import { useMemo } from 'react'
import { AbsoluteFill, Img } from 'remotion'
import { canaisDe, limita, misturar, pose, quebradas, type ImagemDoAnime } from '@shared/anime'
import { sorteio } from '@shared/estilo-do-motion'
import { caminho, glifo } from '@shared/letra-do-anime'
import { emLetraAlta, emSpray, larguraAlta, temAcentoEmCima } from '@shared/letras-do-cartaz'
import { Folha, Letreiro, Personagem, poligono, porNaTela, Quadro, type Cena, type P, type Posto } from './AnimePecas'

/**
 * (2.25) OS CARTAZES: o lado calmo das cenas de anime, a partir das artes que
 * ele mandou. Aqui nao ha impacto, linha de acao nem tela tremendo: a pagina
 * respira, a letra estica, o personagem pousa. O movimento continua em desenhos
 * (12 por segundo) -- liso demais e que denuncia o computador.
 */

// -------------------------------------------------------------- as pecas

const claridade = (hex: string): number => canaisDe(hex).reduce((s, v, i) => s + v * [0.3, 0.59, 0.11][i]!, 0)

/** A granulacao do papel, por cima de tudo: sem ela a cor chapada parece tela. */
function Papel({ c }: { c: Cena }) {
  return (
    <AbsoluteFill style={{ mixBlendMode: claridade(c.papel) > 0.5 ? 'multiply' : 'screen', opacity: claridade(c.papel) > 0.5 ? 0.13 : 0.07 }}>
      <svg width={c.W} height={c.H}>
        <filter id={`papel-${c.id}`} x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency={0.75 / c.k} numOctaves={2} seed={4} />
          <feColorMatrix type="matrix" values="0.8 0.8 0 0 -0.35  0.8 0.8 0 0 -0.35  0.8 0.8 0 0 -0.35  0 0 0 0 1" />
        </filter>
        <rect width={c.W} height={c.H} filter={`url(#papel-${c.id})`} />
      </svg>
    </AbsoluteFill>
  )
}

/**
 * UMA LINHA NA LETRA ALTA. `largura` = o espaco que ela enche; `altura` = ate
 * onde a haste estica. Cada letra cresce do pe, uma depois da outra.
 */
function Alta({
  c, texto, x, y, largura, altura, cor, desde = 0, cada = 1, ancora = 'inicio', calma = false, espaco = 9, pe = true,
}: {
  c: Cena
  texto: string
  x: number
  y: number
  largura: number
  altura: number
  cor: string
  desde?: number
  cada?: number
  ancora?: 'inicio' | 'meio' | 'fim'
  /** Sem passar do ponto ao esticar. */
  calma?: boolean
  espaco?: number
  /** Cresce do pe para cima (senao, do alto para baixo). */
  pe?: boolean
}) {
  const larg = larguraAlta(texto, espaco)
  const e = largura / larg
  const x0 = ancora === 'meio' ? x - largura / 2 : ancora === 'fim' ? x - largura : x
  const quantas = emLetraAlta(texto, 100, espaco).letras.length
  return (
    <g transform={`translate(${x0.toFixed(1)} ${y.toFixed(1)}) scale(${e.toFixed(5)})`} fill={cor}>
      {Array.from({ length: quantas }, (_, i) => {
        const s = pose(c.d - desde - Math.floor(i * cada), calma ? [0.45, 0.86, 0.97, 1] : [0.18, 0.62, 1.07, 0.985, 1])
        if (s === null) return null
        const h = (altura / e) * s
        // A haste cresce e a espessura nao: cada altura e um desenho novo da letra.
        const l = emLetraAlta(texto, Math.max(44, h), espaco).letras[i]!
        return <path key={i} d={caminho(l.formas as [number, number][][])} transform={`translate(${l.x} ${pe ? altura / e - Math.max(44, h) : 0})`} />
      })}
    </g>
  )
}

/** Um texto pequeno na letra alta, numa linha, com a altura pedida. */
function Miuda({ c, texto, x, y, altura, cor, desde, ancora = 'inicio', espaco = 14, max = Infinity }: { c: Cena; texto: string; x: number; y: number; altura: number; cor: string; desde: number; ancora?: 'inicio' | 'meio' | 'fim'; espaco?: number; max?: number }) {
  const u = pose(c.d - desde, [0.3, 0.72, 0.94, 1])
  if (u === null || !texto.trim()) return null
  // Corpo de 92: a proporcao em que ela se le pequena.
  const { letras, largura } = emLetraAlta(texto, 92, espaco)
  const e = Math.min(altura / 92, max / largura)
  const x0 = ancora === 'meio' ? x - (largura * e) / 2 : ancora === 'fim' ? x - largura * e : x
  const id = `miuda-${c.id}-${Math.round(x)}-${Math.round(y)}`
  return (
    <g transform={`translate(${x0.toFixed(1)} ${y.toFixed(1)}) scale(${e.toFixed(5)})`} fill={cor}>
      <clipPath id={id}>
        <rect x={-10} y={-40} width={(largura + 30) * u} height={170} />
      </clipPath>
      <g clipPath={`url(#${id})`}>
        {letras.map((l, i) => (
          <path key={i} d={caminho(l.formas as [number, number][][])} transform={`translate(${l.x} 0)`} />
        ))}
      </g>
    </g>
  )
}

/**
 * O LETREIRO JAPONES: katakana na letra do Dangai; com kanji, na letra japonesa
 * do Windows (a unica que tem todos). `altura` = o corpo de cada letra.
 */
function Japones({ c, texto, x, y, altura, cor, desde, ancora = 'inicio', emPe = false, vazado = 0 }: { c: Cena; texto: string; x: number; y: number; altura: number; cor: string; desde: number; ancora?: 'inicio' | 'meio' | 'fim'; emPe?: boolean; vazado?: number }) {
  const letras = [...texto.replace(/\s+/g, '')]
  if (letras.length === 0) return null
  if (letras.every((l) => glifo(l)) && vazado === 0) {
    return <Letreiro c={c} texto={texto} x={x} y={y} altura={altura} cor={cor} ancora={ancora} emPe={emPe} desde={desde} cada={1} entrada="aparece" reto />
  }
  if (letras.every((l) => glifo(l))) {
    return <Letreiro c={c} texto={texto} x={x} y={y} altura={altura} cor={c.papel} corDoContorno={cor} contorno={vazado} ancora={ancora} emPe={emPe} desde={desde} cada={1} entrada="aparece" reto />
  }
  if (!c.fonteJp) return null
  const passo = altura * 1.04
  const total = passo * letras.length
  const x0 = emPe ? x - (ancora === 'fim' ? altura : ancora === 'meio' ? altura / 2 : 0) : ancora === 'meio' ? x - total / 2 : ancora === 'fim' ? x - total : x
  return (
    <g fontFamily={`"${c.fonteJp}"`} fontWeight={700} fontSize={altura} fill={vazado ? c.papel : cor} stroke={cor} strokeWidth={vazado ? altura * vazado : altura * 0.035} strokeLinejoin="miter" paintOrder="stroke">
      {letras.map((l, i) => {
        if (c.d < desde + i) return null
        return (
          <text key={i} x={emPe ? x0 : x0 + i * passo} y={y + altura * 0.88 + (emPe ? i * passo : 0)}>
            {l}
          </text>
        )
      })}
    </g>
  )
}

/** O nome em japones que o cartaz mostra grande: o kanji, ou o katakana. Sem letra com kanji no PC, so o katakana. */
const oKanji = (c: Cena): string => (c.fonteJp || [...c.kanji].every((l) => glifo(l)) ? c.kanji : '')
const oJapones = (c: Cena): string => oKanji(c) || c.jp

/** A placa cobrindo um retangulo, e o personagem no lugar exato dele em cima dela. */
function assentar(img: ImagemDoAnime, a: { x: number; y: number; w: number; h: number }, zoom: number, mira: { x: number; y: number }): { ix: number; iy: number; iw: number; ih: number; p: Posto } {
  const e = Math.max(a.w / img.largura, a.h / img.altura) * zoom
  const iw = img.largura * e
  const ih = img.altura * e
  const ix = limita(a.x + a.w * mira.x - img.rosto.x * iw, a.x + a.w - iw, a.x)
  const iy = limita(a.y + a.h * mira.y - img.rosto.y * ih, a.y + a.h - ih, a.y)
  return { ix, iy, iw, ih, p: { x: ix + img.caixa.x * iw, y: iy + img.caixa.y * ih, w: img.caixa.w * iw, h: img.caixa.h * ih, espelho: false, some: false } }
}

/** Ate onde (%) a testa cortada pode se dissolver sem chegar nos olhos. */
function testa(img: ImagemDoAnime): number {
  const rosto = (img.rosto.y - img.caixa.y - (img.tamanhoDoRosto * 0.34 * img.largura) / img.altura) / img.caixa.h
  return limita(rosto * 100, 9, 38)
}

/** Quantas vezes ampliar a placa para o rosto ocupar `fracao` da largura de um quadro. */
function perto(c: Cena, img: ImagemDoAnime, quadro: { w: number; h: number }, fracao: number): number {
  const base = Math.max(quadro.w / img.largura, quadro.h / img.altura) * img.largura
  return limita((quadro.w * fracao * c.aproximar) / (img.tamanhoDoRosto * base), 1, 4.2)
}

/** A placa inteira num lugar, com um filtro do navegador. */
const Placa = ({ img, ix, iy, iw, ih, filtro }: { img: ImagemDoAnime; ix: number; iy: number; iw: number; ih: number; filtro?: string }): React.ReactNode => (
  <Img src={img.placa} style={{ position: 'absolute', left: ix, top: iy, width: iw, height: ih, maxWidth: 'none', filter: filtro }} />
)

// ------------------------------------------------------------- as cenas

/** O POSTER: a letra atravessa a pagina, o personagem na frente dela, e tudo mergulha na cor. */
export function Cartaz({ c }: { c: Cena }) {
  const { W, H, k } = c
  const img = c.a
  const fundo = claridade(c.tinta) < claridade(c.papel) ? c.tinta : c.papel
  const deitado = c.deitado
  const linhas = deitado ? [c.titulo] : quebradas(c.titulo, 11, 2)
  const x = deitado ? W * 0.07 : W * 0.1
  const larg = deitado ? W * 0.86 : W * 0.8
  const topo = H * (deitado ? 0.1 : 0.07) + (temAcentoEmCima(c.titulo) ? 60 * k : 0)
  const alto = H * (deitado ? 0.62 : 0.5)
  const entre = 26 * k
  const cada = (alto - entre * (linhas.length - 1)) / linhas.length
  const jp = oJapones(c)
  const p = img?.recorte ? porNaTela(c, img, deitado ? { x: W * 0.2, y: H * 0.16, w: W * 0.6, h: H * 0.86 } : { x: 0, y: H * 0.3, w: W, h: H * 0.7 }, 1, false, 0.62) : null
  const pe = p && img?.toca.b ? p.y + p.h : Infinity
  // A faixa que interrompe a letra, com o japones dentro: so com uma linha de titulo.
  const faixa = jp && linhas.length === 1 && !deitado ? { y: topo + alto * (p?.some ? 0.13 : 0.2), h: Math.min(alto * 0.15, (larg * 0.62) / Math.max(1, [...jp].length)) + 34 * k } : null
  const abre = pose(c.d - 7, [0.3, 0.8, 1]) ?? 0
  return (
    <AbsoluteFill style={{ background: `linear-gradient(${c.papel} ${deitado ? 8 : 24}%, ${misturar(c.cor, c.papel, 0.25)} 56%, ${misturar(c.cor, fundo, 0.55)} 78%, ${fundo} 97%)` }}>
      <Papel c={c} />
      <Folha c={c}>
        <clipPath id={`faixa-${c.id}`}>
          {faixa ? <path d={`M0 -200H${W}V${faixa.y + (faixa.h / 2) * (1 - abre)}H0ZM0 ${faixa.y + faixa.h / 2 + (faixa.h / 2) * abre}H${W}V${H + 200}H0Z`} /> : <path d={`M0 -200H${W}V${H + 200}H0Z`} />}
        </clipPath>
        <g clipPath={`url(#faixa-${c.id})`}>
          {linhas.map((l, i) => (
            <Alta key={i} c={c} texto={l} x={x} y={topo + i * (cada + entre)} largura={larg} altura={cada} cor={c.cor} desde={1 + i * 2} cada={0.7} />
          ))}
        </g>
        {faixa && <Japones c={c} texto={jp} x={W / 2} y={faixa.y + 17 * k} altura={faixa.h - 34 * k} cor={c.cor} desde={9} ancora="meio" vazado={0.1} />}
      </Folha>
      {img && !p && (
        // Sem recorte: a cena sobe de baixo, banhada na cor, e some na letra.
        <AbsoluteFill style={{ maskImage: `linear-gradient(transparent ${deitado ? 24 : 34}%, #000 ${deitado ? 56 : 60}%)`, WebkitMaskImage: `linear-gradient(transparent ${deitado ? 24 : 34}%, #000 ${deitado ? 56 : 60}%)`, opacity: pose(c.d - 3, [0.4, 0.8, 1]) ?? 0 }}>
          <Quadro c={c} img={img} forma={[[0, H * (deitado ? 0.1 : 0.34)], [W, H * (deitado ? 0.1 : 0.34)], [W, H], [0, H]]} filtro="banho" zoom={1.05 + c.d * 0.0015} />
        </AbsoluteFill>
      )}
      {p && img && (
        // Quem foi cortado embaixo e nao chega ao pe da pagina some antes de mostrar o corte.
        <AbsoluteFill style={pe < H ? { maskImage: `linear-gradient(#000 ${((pe / H) * 100 - 18).toFixed(1)}%, transparent ${((pe / H) * 100 - 1).toFixed(1)}%)`, WebkitMaskImage: `linear-gradient(#000 ${((pe / H) * 100 - 18).toFixed(1)}%, transparent ${((pe / H) * 100 - 1).toFixed(1)}%)` } : undefined}>
          <Personagem c={c} img={img} p={p} desde={3} de={[0, H * 0.07]} contorno={null} filtro="banho" calmo vida={0.5} some={testa(img)} />
        </AbsoluteFill>
      )}
      <AbsoluteFill style={{ background: `linear-gradient(transparent 60%, ${fundo}cc 84%, ${fundo} 98%)` }} />
      {!faixa && jp && (
        <Folha c={c}>
          <Japones c={c} texto={jp} x={x} y={H * (deitado ? 0.8 : 0.6)} altura={Math.min((deitado ? 100 : 120) * k, (W * (deitado ? 0.2 : 0.5)) / [...jp].length)} cor={misturar(c.cor, '#ffffff', 0.34)} desde={9} />
        </Folha>
      )}
      {c.apoio && <FraseAMao c={c} texto={c.apoio} cor={misturar(c.cor, '#ffffff', 0.34)} desde={11} />}
      <Folha c={c}>
        {c.extra && (
          <g transform={`rotate(-90 ${W * (deitado ? 0.05 : 0.065)} ${topo + alto * 0.5})`}>
            <Miuda c={c} texto={c.extra} x={W * (deitado ? 0.05 : 0.065)} y={topo + alto * 0.5 - 18 * k} altura={34 * k} cor={c.cor} desde={10} ancora="meio" espaco={22} max={alto * 0.9} />
          </g>
        )}
      </Folha>
    </AbsoluteFill>
  )
}

/** Uma frase escrita a mao, em onda, que cresce no meio: como num caderno. */
function FraseAMao({ c, texto, cor, desde }: { c: Cena; texto: string; cor: string; desde: number }) {
  const { W, H, k } = c
  const linhas = quebradas(texto, c.deitado ? 30 : 15, 3)
  const corpo = Math.min((c.deitado ? 74 : 108) * k, (H * 0.2) / linhas.length)
  const base = H * 0.965 - linhas.length * corpo * 1.35
  const r = sorteio(c.semente, 51)
  let n = 0
  return (
    <Folha c={c}>
      <g fill="none" stroke={cor} strokeWidth={11} strokeLinecap="round" strokeLinejoin="round">
        {linhas.map((l, i) => {
          const { letras, largura } = emSpray(l, 15)
          const e = Math.min(corpo / 100, (W * 0.84) / largura)
          return letras.map((q, j) => {
            const meio = (q.x + q.largura / 2) / largura - 0.5
            const gira = meio * 26 + (r() - 0.5) * 9
            const cresce = 1.22 - Math.abs(meio) * 0.6 + r() * 0.14
            const onda = -Math.cos(meio * Math.PI) * 46 + (r() - 0.5) * 10
            const d = c.d - desde - Math.floor(n++ / 2)
            if (d < 0) return null
            return (
              <g key={`${i}-${j}`} transform={`translate(${(W / 2 + (q.x - largura / 2) * e).toFixed(1)} ${(base + i * corpo * 1.35).toFixed(1)}) scale(${e.toFixed(4)}) translate(${q.largura / 2} ${(60 + onda).toFixed(1)}) rotate(${gira.toFixed(1)}) scale(1 ${cresce.toFixed(3)}) translate(${-q.largura / 2} -60)`}>
                {q.riscos.map((x, m) => (
                  <path key={m} d={x} />
                ))}
              </g>
            )
          })
        })}
      </g>
    </Folha>
  )
}

/** O PERFIL: pagina escura, nome gigante que se apaga, o personagem em preto e branco e tres retratos. */
export function Perfil({ c }: { c: Cena }) {
  const { W, H, k } = c
  const img = c.a
  const outra = c.b ?? c.a
  const deitado = c.deitado
  const x = W * (deitado ? 0.04 : 0.055)
  const larg = deitado ? W * 0.55 : W * 0.89
  const topo = H * (deitado ? 0.16 : 0.12) + (temAcentoEmCima(c.titulo) ? 40 * k : 0)
  const alto = H * (deitado ? 0.76 : 0.5)
  const p = img?.recorte ? porNaTela(c, img, deitado ? { x: W * 0.03, y: H * (img.toca.c ? 0.28 : 0.05), w: W * 0.57, h: H * (img.toca.c ? 0.74 : 0.97) } : { x: 0, y: H * (img.toca.c ? 0.22 : 0.055), w: W, h: H * (img.toca.c ? 0.455 : 0.62) }, 1, false, 0.62) : null
  const jp = oJapones(c)
  const linhas = quebradas(c.apoio, deitado ? 30 : 26, 3)
  const yTexto = deitado ? H * 0.2 : H * 0.655
  const altoJp = Math.min((deitado ? 170 : 190) * k, (W * (deitado ? 0.28 : linhas.length ? 0.4 : 0.8)) / Math.max(1, [...jp].length))
  const xLado = deitado ? W * 0.64 : x
  const xTexto = deitado || !jp ? xLado : x + altoJp * 1.04 * [...jp].length + 54 * k
  // Os tres retratos: o rosto de perto, a outra cena, e o plano aberto.
  const lado = deitado ? W * 0.096 : W * 0.262
  const vao = deitado ? (W * 0.32 - lado * 3) / 2 : (larg - lado * 3) / 2
  const yRet = deitado ? H * 0.7 : H * 0.795
  const retratos = img && outra ? [
    { img, zoom: Math.max(1.35, perto(c, img, { w: lado, h: lado }, 0.62)), foco: img.rosto },
    { img: outra, zoom: c.b ? perto(c, outra, { w: lado, h: lado }, 0.5) : Math.max(2.2, perto(c, outra, { w: lado, h: lado }, 1.7)), foco: c.b ? outra.rosto : { x: outra.rosto.x, y: outra.rosto.y - outra.tamanhoDoRosto * 0.14 } },
    { img, zoom: 1, foco: img.rosto },
  ] : []
  const some = `linear-gradient(#000 ${deitado ? 60 : 50}%, transparent ${deitado ? 100 : 69}%)`
  return (
    <AbsoluteFill style={{ backgroundColor: c.papel }}>
      {!p && img && (
        // Sem recorte: a cena apagada no fundo, e o nome por cima dela.
        <AbsoluteFill style={{ maskImage: some, WebkitMaskImage: some, opacity: pose(c.d - 2, [0.25, 0.45, 0.6]) ?? 0, mixBlendMode: claridade(c.papel) > 0.5 ? 'multiply' : 'screen' }}>
          <Quadro c={c} img={img} forma={deitado ? [[x, topo], [x + larg, topo], [x + larg, H], [x, H]] : [[0, 0], [W, 0], [W, H * 0.69], [0, H * 0.69]]} filtro="pb" zoom={1.03 + c.d * 0.0015} />
        </AbsoluteFill>
      )}
      <Folha c={c}>
        <defs>
          <linearGradient id={`nome-${c.id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0.1" stopColor={c.tinta} />
            <stop offset="1" stopColor={c.tinta} stopOpacity="0" />
          </linearGradient>
          <mask id={`mnome-${c.id}`}>
            <rect x={0} y={topo - 80 * k} width={W} height={alto + 80 * k} fill={`url(#nomeb-${c.id})`} />
          </mask>
          <linearGradient id={`nomeb-${c.id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0.25" stopColor="#fff" />
            <stop offset="1" stopColor="#000" />
          </linearGradient>
        </defs>
        <g mask={`url(#mnome-${c.id})`}>
          <Alta c={c} texto={c.titulo} x={x} y={topo} largura={larg} altura={alto} cor={c.tinta} desde={0} cada={0.6} pe={false} calma />
        </g>
      </Folha>
      {p && img && (
        <AbsoluteFill style={{ maskImage: some, WebkitMaskImage: some }}>
          <Personagem c={c} img={img} p={p} desde={2} de={[0, H * 0.05]} contorno={null} filtro="pb" calmo vida={0.6} some={testa(img)} />
        </AbsoluteFill>
      )}
      {retratos.map((r, i) => {
        const s = pose(c.d - 10 - i * 2, [0.5, 0.94, 1])
        if (s === null) return null
        const rx = xLado + i * (lado + vao)
        const b = 9 * k
        const meio = lado / 2
        const q: P[] = [[rx + b, yRet + b], [rx + lado - b, yRet + b], [rx + lado - b, yRet + lado - b], [rx + b, yRet + lado - b]]
        return (
          <AbsoluteFill key={i} style={{ clipPath: `inset(${yRet + meio - meio * s}px ${W - rx - lado}px ${H - yRet - meio - meio * s}px ${rx}px)` }}>
            <div style={{ position: 'absolute', left: rx, top: yRet, width: lado, height: lado, backgroundColor: c.tinta }} />
            <Quadro c={c} img={r.img} forma={q} foco={r.foco} zoom={r.zoom * (1 + c.d * 0.0015)} filtro="pb" />
          </AbsoluteFill>
        )
      })}
      <Papel c={c} />
      <Folha c={c}>
        {c.extra && <Miuda c={c} texto={c.extra} x={x} y={topo - (deitado ? 62 : 74) * k - (temAcentoEmCima(c.titulo) ? 40 * k : 0)} altura={(deitado ? 32 : 42) * k} cor={c.tinta} desde={5} max={larg} />}
        {jp && <Japones c={c} texto={jp} x={xLado} y={yTexto} altura={altoJp} cor={c.tinta} desde={7} />}
        {linhas.map((l, i) => (
          <Miuda key={i} c={c} texto={l} x={xTexto} y={deitado ? yTexto + (jp ? altoJp + 50 * k : 0) + i * 56 * k : yTexto + (jp ? Math.max(0, altoJp - linhas.length * 60 * k) / 2 : 0) + i * 62 * k} altura={(deitado ? 32 : 37) * k} cor={c.tinta} desde={9 + i} max={deitado ? W * 0.32 : W * 0.945 - xTexto} />
        ))}
      </Folha>
    </AbsoluteFill>
  )
}

/** Uma linha de spray: as letras sao pintadas na ordem da mao, com respingo e escorrido. */
function Spray({ c, texto, largura, altura, cor, desde, grosso = 20, seco = false }: { c: Cena; texto: string; largura: number; altura: number; cor: string; desde: number; grosso?: number; seco?: boolean }) {
  const { letras, largura: l } = useMemo(() => emSpray(texto, 9), [texto])
  const e = Math.min(largura / (l + 40), altura / 130)
  const total = letras.reduce((s, q) => s + q.riscos.length, 0)
  // A mao corre: no maximo uns dez desenhos para a palavra toda.
  const passo = Math.min(1, 10 / Math.max(1, total))
  let n = 0
  const r = sorteio(c.semente + texto.length, 61)
  return (
    <g filter={`url(#${seco ? 'giz' : 'lata'}-${c.id})`}>
      <g transform={`scale(${e.toFixed(4)}) translate(${(-l / 2).toFixed(1)} 0)`} fill="none" stroke={cor} strokeWidth={grosso} strokeLinecap="round" strokeLinejoin="round">
        {letras.map((q, i) => {
          const gira = (r() - 0.5) * 13
          const cresce = 1 + r() * 0.26
          const sobe = (r() - 0.5) * 18
          const pinga = r()
          const comeco = n
          return (
            <g key={i} transform={`translate(${q.x + q.largura / 2} ${(64 + sobe).toFixed(1)}) rotate(${gira.toFixed(1)}) skewX(-6) scale(1.1 ${cresce.toFixed(3)}) translate(${-q.largura / 2} -50)`}>
              {q.riscos.map((d, m) => {
                const u = limita((c.d - desde - n++ * passo + 1) / 1.6, 0, 1)
                return u <= 0 ? null : <path key={m} d={d} pathLength={1} strokeDasharray="1 2" strokeDashoffset={1 - u} />
              })}
              {!seco && pinga > 0.55 && c.d > desde + comeco * passo + 3 && (
                <path d={`M${q.largura * (0.2 + pinga * 0.4)} 96V${(96 + limita((c.d - desde - comeco * passo - 3) * 7, 0, 18 + pinga * 34)).toFixed(0)}`} strokeWidth={5.5} />
              )}
            </g>
          )
        })}
      </g>
    </g>
  )
}

/** O MURO: a cena continua sendo a cena, e o nome e pintado nela -- atras do personagem. */
export function Muro({ c }: { c: Cena }) {
  const { W, H, k } = c
  const img = c.a
  if (!img) return <AbsoluteFill style={{ backgroundColor: c.tinta }} />
  const a = assentar(img, { x: 0, y: 0, w: W, h: H }, c.deitado ? 1.02 : 1.04, { x: 0.5, y: 0.45 })
  const cabeca = a.p.y + (26 / img.altura) * a.ih
  const temGente = Boolean(img.recorte)
  // Cabeca encostada no alto da tela: atras dela nao sobra parede, e o nome vai para a frente, no peito.
  const naFrente = !temGente || cabeca < H * 0.07
  const linhas = c.deitado ? [c.titulo] : quebradas(c.titulo, 9, 2)
  const alto = (c.deitado ? 0.34 : 0.17) * H * (linhas.length > 1 ? 0.82 : 1)
  const larg = W * (c.deitado ? 0.8 : 0.94)
  const bloco = alto * linhas.length
  const y = naFrente ? H * (c.deitado ? 0.6 : 0.74) - bloco * 0.3 : limita(cabeca - bloco * 0.66, H * (c.deitado ? 0.09 : 0.05), H * 0.4)
  // De corpo inteiro, a frase e pintada no chao, atras dos pes. Cortado embaixo, ele a taparia toda.
  const noChao = !naFrente && !img.toca.b
  const jp = oJapones(c)
  const nome = (
    <Folha c={c} estilo={naFrente ? { filter: `drop-shadow(0 0 ${16 * k}px rgba(0,0,0,.45))` } : undefined}>
      {linhas.map((l, i) => (
        <g key={i} transform={`translate(${W / 2} ${y + i * alto * 0.94}) rotate(${-3 + i * 2})`}>
          <Spray c={c} texto={l} largura={larg} altura={alto} cor={c.cor} desde={2 + i * 5} />
        </g>
      ))}
    </Folha>
  )
  const anda = 1 + c.d * 0.0011
  const raiz = `${(img.rosto.x * 100).toFixed(0)}% ${(img.rosto.y * 100).toFixed(0)}%`
  return (
    <AbsoluteFill style={{ backgroundColor: c.tinta }}>
      <svg width={0} height={0} style={{ position: 'absolute' }} aria-hidden>
        {/* A lata: a beirada treme um pouco e solta gotas em volta. */}
        <filter id={`lata-${c.id}`} x="-8%" y="-20%" width="116%" height="150%" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency={0.03 / k} numOctaves={2} seed={c.semente % 90} result="onda" />
          <feDisplacementMap in="SourceGraphic" in2="onda" scale={9 * k} result="tinta" />
          <feGaussianBlur in="tinta" stdDeviation={13 * k} result="nevoa" />
          <feTurbulence type="turbulence" baseFrequency={0.085 / k} numOctaves={1} seed={(c.semente % 90) + 7} result="grao" />
          <feColorMatrix in="grao" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  5 0 0 0 -1.15" result="gotas" />
          <feComposite in="nevoa" in2="gotas" operator="in" result="resp" />
          <feComponentTransfer in="resp" result="respingo">
            <feFuncA type="linear" slope="9" intercept="-1.5" />
          </feComponentTransfer>
          <feMerge>
            <feMergeNode in="respingo" />
            <feMergeNode in="tinta" />
          </feMerge>
        </filter>
        {/* O giz no chao: a tinta gasta, com o asfalto aparecendo. */}
        <filter id={`giz-${c.id}`} x="-8%" y="-20%" width="116%" height="150%" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency={0.22 / k} numOctaves={3} seed={(c.semente % 90) + 3} result="grao" />
          <feColorMatrix in="grao" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 7 0 0 -2.5" result="gasto" />
          <feComposite in="SourceGraphic" in2="gasto" operator="in" />
        </filter>
      </svg>
      <AbsoluteFill style={{ transform: `scale(${anda})`, transformOrigin: raiz }}>
        <Placa img={img} {...a} filtro={temGente ? 'saturate(0.72) brightness(0.8) contrast(1.06)' : 'brightness(0.88)'} />
        {!naFrente && nome}
        {c.apoio && noChao && (
          <AbsoluteFill style={{ perspective: 900 * k, perspectiveOrigin: '50% 40%' }}>
            <AbsoluteFill style={{ transform: 'rotateX(38deg)', transformOrigin: '50% 92%' }}>
              <Folha c={c}>
                <g transform={`translate(${W / 2} ${H * (c.deitado ? 0.7 : 0.79)}) rotate(-2)`}>
                  <Spray c={c} texto={c.apoio} largura={W * 0.94} altura={H * (c.deitado ? 0.2 : 0.13)} cor="#f2efe8" desde={11} grosso={19} seco />
                </g>
              </Folha>
            </AbsoluteFill>
          </AbsoluteFill>
        )}
      </AbsoluteFill>
      {temGente && (
        // No lugar exato dele na cena: ninguem percebe que saiu do fundo ate o nome passar por tras.
        <AbsoluteFill style={{ transform: `scale(${1 + c.d * 0.0019})`, transformOrigin: raiz }}>
          <Personagem c={{ ...c, d: 9 }} img={img} p={a.p} contorno={misturar(c.tinta, '#000000', 0.5)} fino calmo vida={0} />
        </AbsoluteFill>
      )}
      {naFrente && nome}
      <Folha c={c}>
        {c.apoio && !noChao && (
          <g transform={`translate(${W / 2} ${naFrente ? y + bloco * 1.1 : H * 0.8}) rotate(-2)`} style={{ filter: `drop-shadow(0 0 ${3 * k}px ${c.tinta}) drop-shadow(0 0 ${9 * k}px ${c.tinta})` }}>
            <Spray c={c} texto={c.apoio} largura={W * 0.7} altura={H * 0.075} cor="#f7f4ec" desde={11} grosso={15} />
          </g>
        )}
        {jp && (
          <g style={{ filter: `drop-shadow(0 0 ${6 * k}px ${c.tinta})` }}>
            <Japones c={c} texto={jp} x={W * 0.94} y={naFrente ? H * 0.05 : limita(y + bloco * 1.02, H * 0.1, H * 0.6)} altura={Math.min(62 * k, (W * 0.4) / [...jp].length)} cor="#ffffff" desde={9} ancora="fim" />
          </g>
        )}
      </Folha>
    </AbsoluteFill>
  )
}

/** O OLHAR: quase so pagina em branco. Uma palavra, uma fresta com os olhos, e o japones. */
export function Olhar({ c }: { c: Cena }) {
  const { W, H, k } = c
  const img = c.a
  const larg = W * (c.deitado ? 0.5 : 0.77)
  const x = (W - larg) / 2
  const linhas = quebradas(c.titulo, c.deitado ? 20 : 12, 3)
  const altoT = H * (c.deitado ? 0.2 : 0.108) * (linhas.length > 2 ? 0.62 : linhas.length > 1 ? 0.78 : 1)
  const altoF = H * (c.deitado ? 0.25 : 0.145)
  const vao = 24 * k
  // Palavra comum: o kanji dela vai na caixinha. Nome com kanji escolhido: o nome na caixa e o kanji grande.
  const jp = c.jp || oKanji(c)
  const kanji = c.jp ? oKanji(c) : ''
  const baixo = kanji || c.apoio ? H * (c.deitado ? 0.17 : 0.1) : 0
  const total = linhas.length * (altoT + vao) + altoF + baixo
  const y0 = (H - total) / 2 + (temAcentoEmCima(c.titulo) ? 18 * k : 0)
  const yF = y0 + linhas.length * (altoT + vao)
  // Rosto perto da beirada da cena: chega mais perto, ate ele caber no meio da fresta.
  const zoom = img ? Math.max(perto(c, img, { w: larg, h: altoF }, 0.74), Math.min(3, 0.46 / Math.max(0.1, Math.min(img.rosto.x, 1 - img.rosto.x)))) : 1
  // A fresta abre como uma palpebra, pisca uma vez e fica.
  const abre = pose(c.d - 4, [0.06, 0.3, 0.75, 1, 1, 1, 1, 1, 1, 0.12, 0.7, 1]) ?? 0
  const q: P[] = [[x, yF], [x + larg, yF], [x + larg, yF + altoF], [x, yF + altoF]]
  const altoC = Math.min(62 * k, (H * 0.2) / Math.max(1, [...jp].length))
  const caixa = { w: altoC * 1.9, h: [...jp].length * altoC * 1.09 + 58 * k, x: x + 14 * k, y: yF + altoF * 0.56 }
  const papelC = pose(c.d - 9, [0.35, 0.8, 1]) ?? 0
  const depois = jp ? caixa.x + caixa.w + 46 * k : x
  return (
    <AbsoluteFill style={{ backgroundColor: c.papel }}>
      <Folha c={c}>
        {linhas.map((l, i) => {
          // A linha curta nao estica ate a ponta: fica do tamanho das outras letras.
          const maior = Math.max(...linhas.map((z) => larguraAlta(z)))
          const w = Math.min(larg, linhas.length > 1 ? (larg * larguraAlta(l)) / maior : larguraAlta(l) * (altoT / 72))
          return <Alta key={i} c={c} texto={l} x={x} y={y0 + i * (altoT + vao)} largura={w} altura={altoT} cor={c.tinta} desde={i * 2} cada={0.5} calma />
        })}
      </Folha>
      {img && abre > 0 && (
        <AbsoluteFill style={{ clipPath: `inset(${yF + (altoF / 2) * (1 - abre) - 6 * k}px ${W - x - larg - 6 * k}px ${H - yF - altoF + (altoF / 2) * (1 - abre) - 6 * k}px ${x - 6 * k}px)` }}>
          <Quadro c={c} img={img} forma={q} foco={{ x: img.rosto.x, y: img.rosto.y - (img.tamanhoDoRosto * 0.09 * img.largura) / img.altura }} zoom={zoom * (1 + c.d * 0.0016)} reticula borda={8 * k} />
        </AbsoluteFill>
      )}
      <Folha c={c}>
        {jp && papelC > 0 && (
          <>
            <path d={`M${caixa.x} ${caixa.y}h${caixa.w}v${caixa.h * papelC}h${-caixa.w}Z`} fill={c.papel} stroke={c.tinta} strokeWidth={3.5 * k} />
            <Japones c={c} texto={jp} x={caixa.x + caixa.w / 2 - altoC / 2} y={caixa.y + 29 * k} altura={altoC} cor={c.tinta} desde={11} emPe />
          </>
        )}
        {kanji && <Japones c={c} texto={kanji} x={depois} y={yF + altoF + 38 * k} altura={Math.min(baixo * 0.92, (x + larg - depois) / [...kanji].length / 1.04)} cor={c.tinta} desde={12} />}
        {c.apoio && <Miuda c={c} texto={c.apoio} x={depois} y={yF + altoF + 38 * k + (kanji ? baixo + 10 * k : 14 * k)} altura={36 * k} cor={c.tinta} desde={14} max={x + larg - depois} />}
      </Folha>
      <Papel c={c} />
    </AbsoluteFill>
  )
}

/** O RETRATO: uma foto na pagina vazia, e o personagem maior que a moldura. */
export function Retrato({ c }: { c: Cena }) {
  const { W, H, k } = c
  const img = c.a
  const m = c.deitado ? { x: W * 0.12, y: H * 0.2, w: W * 0.36, h: H * 0.62 } : { x: W * 0.14, y: H * 0.235, w: W * 0.66, h: H * 0.42 }
  const sai = Boolean(img?.recorte && !img.toca.c)
  // A cabeca passa da moldura: a cena cresce ate sobrar chao embaixo quando ela sobe.
  const passa = m.h * 0.15
  const base = img ? Math.max(m.w / img.largura, m.h / img.altura) * img.altura : 1
  const topo = img ? img.caixa.y + 26 / img.altura : 0
  const zoom = img ? Math.max(Math.min(1.9 * c.aproximar, perto(c, img, m, 0.34)), sai ? (m.h + passa) / (1 - topo) / base : 1) : 1
  const a = img ? assentar(img, m, zoom, { x: 0.5, y: 0.4 }) : null
  const desce = a && sai ? m.y - passa - (a.iy + topo * a.ih) : 0
  const p = a && { ...a.p, y: a.p.y + desce }
  const abre = pose(c.d - 1, [0.12, 0.5, 0.9, 1]) ?? 0
  const salta = pose(c.d - 5, [0, 0.6, 1]) ?? 0
  const jp = oJapones(c)
  const xT = c.deitado ? W * 0.56 : m.x
  const yT = c.deitado ? H * 0.46 : m.y + m.h + 66 * k
  const linhas = quebradas(c.titulo, c.deitado ? 18 : 16, 2)
  const altoT = (c.deitado ? 118 : 104) * k * (linhas.length > 1 ? 0.8 : 1)
  const largT = c.deitado ? W * 0.36 : W * 0.72
  const altoJp = Math.min(78 * k, (m.h * 0.9) / Math.max(1, [...jp].length))
  const anda = 1 + c.d * 0.0012
  const janela: P[] = [[m.x, m.y + m.h * (1 - abre)], [m.x + m.w, m.y + m.h * (1 - abre)], [m.x + m.w, m.y + m.h], [m.x, m.y + m.h]]
  // Por cima da moldura so a cabeca: dos lados e embaixo ele continua preso nela.
  const fora: P[] = [[m.x, -50], [m.x + m.w, -50], [m.x + m.w, m.y + m.h], [m.x, m.y + m.h]]
  const raiz = `${m.x + m.w / 2}px ${m.y + m.h / 2}px`
  return (
    <AbsoluteFill style={{ backgroundColor: c.papel }}>
      <Folha c={c}>
        {/* A tinta fora do registro, atras da foto. */}
        <rect x={m.x - 26 * k} y={m.y + 26 * k + m.h * (1 - abre)} width={m.w} height={m.h * abre} fill={c.cor} />
      </Folha>
      {a && img && (
        <AbsoluteFill style={{ clipPath: poligono(janela), backgroundColor: c.tinta }}>
          <AbsoluteFill style={{ transform: `scale(${anda})`, transformOrigin: raiz }}>
            <Placa img={img} ix={a.ix} iy={a.iy + desce} iw={a.iw} ih={a.ih} filtro="saturate(1.08) contrast(1.04)" />
          </AbsoluteFill>
        </AbsoluteFill>
      )}
      {p && img && sai && salta > 0 && (
        <AbsoluteFill style={{ clipPath: poligono(fora) }}>
          <AbsoluteFill style={{ transform: `scale(${anda * (1 + salta * 0.015)})`, transformOrigin: raiz }}>
            <Personagem c={{ ...c, d: 9 }} img={img} p={p} contorno={null} calmo vida={0} />
          </AbsoluteFill>
        </AbsoluteFill>
      )}
      <Folha c={c}>
        {linhas.map((l, i) => (
          <Alta key={i} c={c} texto={l} x={xT} y={yT + i * (altoT + 20 * k)} largura={Math.min(largT, larguraAlta(l, 12) * (altoT / 84))} altura={altoT} cor={c.tinta} desde={6 + i * 2} cada={0.5} calma espaco={12} />
        ))}
        <rect x={xT} y={yT + linhas.length * (altoT + 20 * k) + 14 * k} width={64 * k * (pose(c.d - 9, [0.4, 0.85, 1]) ?? 0)} height={7 * k} fill={c.cor} />
        {c.apoio && quebradas(c.apoio, c.deitado ? 34 : 30, 2).map((l, i) => <Miuda key={i} c={c} texto={l} x={xT} y={yT + linhas.length * (altoT + 20 * k) + 50 * k + i * 54 * k} altura={33 * k} cor={c.tinta} desde={10 + i} max={largT} />)}
        {jp && <Japones c={c} texto={jp} x={m.x + m.w + 34 * k} y={m.y} altura={altoJp} cor={c.tinta} desde={8} emPe />}
      </Folha>
      <Papel c={c} />
    </AbsoluteFill>
  )
}
