import { useId, useMemo } from 'react'
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion'
import { VIDEO_FPS } from '@shared/contract'
import { misturar, quebradas } from '@shared/anime'
import { abertura, assentar, atravessar, cenaDoClean, CONTA_DO_DADO, contando, emBloco, empurrao, margensDoClean, passoDe, SAI_DO_CLEAN, type ModeloClean } from '@shared/clean'
import { caminho } from '@shared/letra-do-anime'
import { emLetraAlta, larguraAlta, type Forma } from '@shared/letras-do-cartaz'
import { palavrasDoMotion, type MotionDoClipe } from '@shared/motion'
import { circuloDePincel } from '@shared/pincel'
import { Tinta } from './Pincel'

/**
 * (2.26) OS CLEAN, desenhados (a conta toda em shared/clean.ts). Sao duas
 * metades que andam juntas: `AtrasDoClean` mexe na CENA (embrulha a pilha de
 * baixo, como a camada de ajuste), e `PecaClean` desenha o que aparece na
 * pagina que ela deixou.
 */

export type Clean = MotionDoClipe & { modelo: ModeloClean }
const clara = (m: MotionDoClipe): boolean => m.pagina !== 'escura'
const coresDaPagina = (m: MotionDoClipe): { papel: string; tinta: string } =>
  clara(m) ? { papel: m.cor, tinta: m.corDoFundo } : { papel: m.corDoFundo, tinta: m.cor }
const ladoDe = (m: MotionDoClipe): 'esquerda' | 'direita' => (m.composicao === 'direita' ? 'direita' : 'esquerda')
const limita = (v: number): number => Math.min(1, Math.max(0, v))

/** A cena, com a janela e a camera do clean. As caixas sao sempre as mesmas: o <video> de dentro nunca e remontado. */
export function AtrasDoClean({ motion, from, duracao, x, y, children }: { motion: Clean; from: number; duracao: number; x: number; y: number; children: React.ReactNode }) {
  const frame = useCurrentFrame() - from
  const { width: W, height: H } = useVideoConfig()
  const dentro = frame >= 0 && frame < duracao
  const c = dentro ? cenaDoClean(motion, frame / VIDEO_FPS, duracao / VIDEO_FPS, W > H, x, y) : null
  const j = c ? { x: c.x * W, y: c.y * H, w: c.w * W, h: c.h * H } : { x: 0, y: 0, w: W, h: H }
  return (
    <AbsoluteFill style={{ backgroundColor: c ? coresDaPagina(motion).papel : undefined, overflow: 'hidden' }}>
      <div style={{ position: 'absolute', left: j.x, top: j.y, width: j.w, height: j.h, overflow: 'hidden' }}>
        <div
          style={{
            position: 'absolute',
            left: -j.x,
            top: -j.y,
            width: W,
            height: H,
            transform: c ? `translate(${(c.dx * W).toFixed(2)}px, ${(c.dy * H).toFixed(2)}px) scale(${c.escala.toFixed(5)})` : undefined,
            transformOrigin: c ? `${(c.cx * 100).toFixed(3)}% ${(c.cy * 100).toFixed(3)}%` : undefined,
          }}
        >
          {children}
        </div>
      </div>
    </AbsoluteFill>
  )
}

interface Tela {
  m: Clean
  t: number
  total: number
  W: number
  H: number
  k: number
  deitado: boolean
  papel: string
  tinta: string
  /** A tinta mais fraca, para a segunda linha. */
  fraca: string
  cor: string
  id: string
}

/** O que aparece na pagina, do tamanho do quadro. `x` e `y` = o lugar do clipe, em % do centro. */
export function PecaClean({ motion: m, duracao, x, y }: { motion: Clean; duracao: number; x: number; y: number }) {
  const frame = useCurrentFrame()
  const { width: W, height: H } = useVideoConfig()
  const id = `clean-${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const { papel, tinta } = coresDaPagina(m)
  const c: Tela = { m, t: frame / VIDEO_FPS, total: duracao / VIDEO_FPS, W, H, k: Math.min(W, H) / 1080, deitado: W > H, papel, tinta, fraca: misturar(tinta, papel, 0.25), cor: m.corDeDestaque, id }
  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
        {m.modelo === 'nome' && <Nome c={c} />}
        {m.modelo === 'palavra' && <Janela c={c} />}
        {m.modelo === 'fonte' && <Lombada c={c} />}
        {m.modelo === 'passo' && <Passo c={c} />}
        {m.modelo === 'dado' && <Dado c={c} />}
        {m.modelo === 'apontar' && <Apontar c={c} x={W * (0.5 + x / 100)} y={H * (0.5 + y / 100)} />}
      </svg>
    </AbsoluteFill>
  )
}

// ------------------------------------------------------------------- a letra

const desenho = (f: readonly Forma[]): string => caminho(f as [number, number][][])
/** Uma linha inteira num desenho so, com `h` de altura. */
const linhaToda = (texto: string, h: number): string =>
  desenho(emLetraAlta(texto, h).letras.flatMap((l) => l.formas.map((f) => f.map(([a, b]) => [a + l.x, b] as const) as Forma)))

/** As letras de um texto com *destaque*: o texto limpo, e qual letra sai na cor. */
function letrasDe(texto: string): { limpo: string; marcada: boolean[] } {
  const ps = palavrasDoMotion(texto).flat()
  const letras = ps.flatMap((p, i) => [...(i > 0 ? [{ c: ' ', marcada: false }] : []), ...[...p.texto].map((c) => ({ c, marcada: p.destaque }))])
  const tem = letras.filter((l) => l.c === ' ' || emLetraAlta(l.c, 100).letras.length > 0)
  return { limpo: tem.map((l) => l.c).join(''), marcada: tem.map((l) => l.marcada) }
}

/**
 * UMA LINHA QUE CRESCE DO PE. A haste estica e a espessura nao muda: cada
 * quadro e um desenho novo da letra. `cresce(i)` = quanto da altura a letra i
 * ja tem. O pe fica em `y`.
 */
function Cresce({
  texto, x, y, escala, altura, cor, destaque, cresce, marcada,
}: {
  texto: string
  x: number
  y: number
  escala: number
  altura: number
  cor: string
  destaque?: string
  cresce: (i: number) => number
  marcada?: readonly boolean[]
}) {
  const n = emLetraAlta(texto, 100).letras.length
  return (
    <g transform={`translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${escala.toFixed(5)})`}>
      {Array.from({ length: n }, (_, i) => {
        const s = cresce(i)
        if (s <= 0.004) return null
        const pedida = (altura / escala) * s
        // Baixinha demais para desenhar: ela ainda esta escondida, e sobe inteira.
        const h = Math.max(40, pedida)
        const l = emLetraAlta(texto, h).letras[i]!
        return <path key={i} d={desenho(l.formas)} transform={`translate(${l.x.toFixed(2)} ${(-pedida).toFixed(2)})`} fill={marcada?.[i] && destaque ? destaque : cor} />
      })}
    </g>
  )
}

/** Uma linha pequena, que abre da esquerda para a direita. `u` = quanto ja abriu. */
function Linha({ c, texto, x, y, altura, cor, u, max = Infinity, nome }: { c: Tela; texto: string; x: number; y: number; altura: number; cor: string; u: number; max?: number; nome: string }) {
  if (u <= 0.004 || !texto.trim()) return null
  const { letras, largura } = emLetraAlta(texto, 86, 15)
  const e = Math.min(altura / 86, max / largura)
  return (
    <g transform={`translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${e.toFixed(5)})`} fill={cor}>
      <clipPath id={`${c.id}-${nome}`}>
        <rect x={-6} y={-40} width={(largura + 12) * u} height={180} />
      </clipPath>
      <g clipPath={`url(#${c.id}-${nome})`}>
        <g transform={`translate(${((1 - u) * -40).toFixed(2)} 0)`}>
          {letras.map((l, i) => (
            <path key={i} d={desenho(l.formas)} transform={`translate(${l.x} 0)`} />
          ))}
        </g>
      </g>
    </g>
  )
}

/** A sombra que a cena faz na pagina, junto da borda dela: e o que poe a letra ATRAS. */
function Sombra({ c, x, y, w, h, para }: { c: Tela; x: number; y: number; w: number; h: number; para: 'cima' | 'esquerda' | 'direita' }) {
  const g = para === 'cima' ? { x1: 0, y1: 1, x2: 0, y2: 0 } : para === 'esquerda' ? { x1: 1, y1: 0, x2: 0, y2: 0 } : { x1: 0, y1: 0, x2: 1, y2: 0 }
  return (
    <>
      <linearGradient id={`${c.id}-sombra`} {...g}>
        <stop offset="0" stopColor="#000" stopOpacity={clara(c.m) ? 0.34 : 0.6} />
        <stop offset="1" stopColor="#000" stopOpacity={0} />
      </linearGradient>
      <rect x={x} y={y} width={w} height={h} fill={`url(#${c.id}-sombra)`} />
    </>
  )
}

// ----------------------------------------------------------------- as pecas

/** O NOME POR TRAS: a cena encolhe e as letras sobem de tras da borda dela, uma depois da outra. */
function Nome({ c }: { c: Tela }) {
  const { m, t, total, W, H, k } = c
  const { limpo, marcada } = useMemo(() => letrasDe(m.titulo), [m.titulo])
  const cena = cenaDoClean(m, t, total, c.deitado)
  const g = margensDoClean('nome', c.deitado, m.tamanho, 'esquerda')
  const borda = cena.y * H
  const larg = larguraAlta(limpo)
  const util = W * (1 - g.esq - g.dir)
  // Nome curto nao vira um muro de letra: o teto e a proporcao dela.
  const escala = Math.min(util / larg, (c.deitado ? 2.5 : 3.1) * k)
  const alto = (g.topo - (c.deitado ? 0.085 : 0.118)) * H
  // A cena morde so a metade de baixo do pe da letra: tampando o pe inteiro, "Licht" virava "Iicht".
  const some = 6 * escala
  const passo = Math.min(0.045, 0.34 / Math.max(1, marcada.length))
  const x = g.esq * W
  const aoLado = larg * escala < util * 0.62
  return (
    <>
      <clipPath id={`${c.id}-pagina`}>
        <rect x={0} y={0} width={W} height={Math.max(0, borda)} />
      </clipPath>
      <g clipPath={`url(#${c.id}-pagina)`}>
        <Cresce
          texto={limpo} x={x} y={borda + some} escala={escala} altura={alto + some} cor={c.tinta} destaque={c.cor} marcada={marcada}
          cresce={(i) => abertura(t, total, m.sair, 0.07 + i * passo) * (1 + 0.05 * Math.min(1, t / total))}
        />
        <Sombra c={c} x={cena.x * W} y={borda - 26 * k} w={cena.w * W} h={26 * k} para="cima" />
        {aoLado ? (
          // Sobrou pagina ao lado do nome: quem ele e mora ali, encostado na borda da cena.
          quebradas(m.apoio, 14, 3).map((l, i, todas) => (
            <Linha key={i} c={c} nome={`a${i}`} texto={l} x={x + larg * escala + 34 * k} y={borda - (todas.length - i) * 58 * k} altura={38 * k} max={util - larg * escala - 34 * k} cor={c.fraca} u={abertura(t, total, m.sair, 0.3 + i * 0.07)} />
          ))
        ) : (
          <Linha c={c} nome="a" texto={m.apoio} x={x} y={borda - alto - 58 * k} altura={34 * k} max={util} cor={c.fraca} u={abertura(t, total, m.sair, 0.3)} />
        )}
      </g>
    </>
  )
}

/**
 * A PALAVRA JANELA: a camera comeca DENTRO do risco de uma letra -- e so a cena
 * que se ve -- e recua ate a palavra inteira caber, com o video tocando nela.
 * Na saida entra de novo.
 */
function Janela({ c }: { c: Tela }) {
  const { m, t, total, W, H } = c
  const d = useMemo(() => {
    const { limpo, marcada } = letrasDe(m.titulo)
    // Na quebra de linha o espaco some: as marcas contam so as letras.
    const marcas = marcada.filter((_, i) => limpo[i] !== ' ')
    const linhas = emBloco(limpo, c.deitado ? 16 : 9, c.deitado ? 2 : 4)
    const largura = W * (c.deitado ? 0.8 : 0.86) * Math.min(1.12, 0.72 + 0.28 * m.tamanho)
    const vao = H * 0.016
    const alto = Math.min((H * (c.deitado ? 0.62 : 0.46) - vao * (linhas.length - 1)) / Math.max(1, linhas.length), H * (c.deitado ? 0.5 : 0.3))
    const pecas: { d: string; marcada: boolean; x: number; y: number; e: number }[] = []
    let alvo = { x: 0, y: 0, z: Infinity }
    let n = 0
    for (const [i, l] of linhas.entries()) {
      const larg = larguraAlta(l)
      const e = Math.min(largura / larg, (alto / 100) * 2.4)
      const x0 = (-larg * e) / 2
      const y0 = (i - linhas.length / 2) * (alto + vao) + vao / 2
      for (const q of emLetraAlta(l, alto / e).letras) {
        if (q.formas.length === 0) continue
        pecas.push({ d: desenho(q.formas), marcada: marcas[n++] ?? false, x: x0 + q.x * e, y: y0, e })
        // A PORTA da camera: a peca reta que precisa de menos zoom para encher a tela, perto do meio.
        for (const f of q.formas) {
          const reta = f.length === 4 && f.every(([px, py], a) => px === f[(a + 1) % 4]![0] || py === f[(a + 1) % 4]![1])
          if (!reta) continue
          const xs = f.map((p) => p[0])
          const ys = f.map((p) => p[1])
          const [xa, xb, ya, yb] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
          const cx = x0 + (q.x + (xa + xb) / 2) * e
          const cy = y0 + ((ya + yb) / 2) * e
          const z = Math.max(W / ((xb - xa) * e), H / ((yb - ya) * e)) * 1.1
          if (z * (1 + Math.hypot(cx / W, cy / H) * 0.6) < alvo.z * (1 + Math.hypot(alvo.x / W, alvo.y / H) * 0.6)) alvo = { x: cx, y: cy, z }
        }
      }
    }
    return { pecas, alvo: alvo.z === Infinity ? { x: 0, y: 0, z: 60 } : alvo }
  }, [m.titulo, m.tamanho, c.deitado, W, H])
  const entra = Math.min(0.62, total * 0.4)
  const sai = Math.min(SAI_DO_CLEAN + 0.06, total * 0.32)
  // 1 = dentro da letra, 0 = a palavra inteira.
  const perto = Math.max(1 - assentar(t / entra), m.sair ? limita((t - (total - sai)) / sai) ** 2.6 : 0)
  const foge = 1 - perto
  const z = Math.exp(Math.log(d.alvo.z) * perto) * (1 + 0.06 * Math.min(1, t / total))
  const tx = W / 2 + d.alvo.x * foge - d.alvo.x * z
  const ty = H / 2 + d.alvo.y * foge - d.alvo.y * z
  const onde = `translate(${tx.toFixed(3)} ${ty.toFixed(3)}) scale(${z.toFixed(5)})`
  const letras = (cor: (marcada: boolean) => string | null): React.ReactNode =>
    d.pecas.map((p, i) => {
      const f = cor(p.marcada)
      return f && <path key={i} d={p.d} transform={`translate(${p.x.toFixed(2)} ${p.y.toFixed(2)}) scale(${p.e.toFixed(5)})`} fill={f} />
    })
  return (
    <>
      <mask id={`${c.id}-vao`} maskUnits="userSpaceOnUse" x={0} y={0} width={W} height={H}>
        <rect width={W} height={H} fill="#fff" />
        <g transform={onde}>{letras(() => '#000')}</g>
      </mask>
      {/* A cena se afasta do tom da pagina dentro da letra, para ela se ler sempre; e nada quando a camera esta la dentro. */}
      <g transform={onde} opacity={foge * (clara(m) ? 0.58 : 0.42)}>{letras(() => c.tinta)}</g>
      <g transform={onde} opacity={foge * 0.8}>{letras((marcada) => (marcada ? c.cor : null))}</g>
      <rect width={W} height={H} fill={c.papel} mask={`url(#${c.id}-vao)`} />
    </>
  )
}

/** A LOMBADA: a cena anda para o lado e a tira por baixo traz de onde saiu, lida de baixo para cima. */
function Lombada({ c }: { c: Tela }) {
  const { m, t, total, W, H, k } = c
  const direita = ladoDe(m) === 'direita'
  const cena = cenaDoClean(m, t, total, c.deitado)
  const g = margensDoClean('fonte', c.deitado, m.tamanho, ladoDe(m))
  const larga = (direita ? g.dir : g.esq) * W
  const agora = (direita ? 1 - cena.x - cena.w : cena.x) * W
  const corpo = larga * 0.56
  const { limpo } = letrasDe(m.titulo)
  const e = corpo / 100
  const larg = larguraAlta(limpo) * e
  const menor = m.apoio ? emLetraAlta(m.apoio, 86, 15).largura * ((corpo * 0.42) / 86) + 46 * k : 0
  // Em pe, a tira se le acima da legenda, que passa por cima dela.
  const cabe = Math.min(1, (H * (c.deitado ? 0.84 : 0.4)) / Math.max(1, larg + menor))
  const pe = H * (c.deitado ? 0.93 : 0.56)
  // A tira inteira sobe devagar, como pagina passando.
  const anda = -46 * k * Math.min(1, t / total)
  return (
    <>
      <clipPath id={`${c.id}-tira`}>
        <rect x={direita ? W - agora : 0} y={0} width={Math.max(0, agora)} height={H} />
      </clipPath>
      <g clipPath={`url(#${c.id}-tira)`}>
        <g transform={`translate(${direita ? W - larga : 0} ${anda.toFixed(2)})`}>
          {Array.from({ length: 26 }, (_, i) => {
            const w = (i % 4 === 0 ? 14 : 7) * k
            return <rect key={i} x={direita ? larga - w : 0} y={(i / 24) * H * 1.06} width={w} height={2.5 * k} fill={i % 4 === 0 ? c.cor : misturar(c.tinta, c.papel, 0.45)} />
          })}
          <g transform={`translate(${(larga - corpo) / 2 + (direita ? -4 : 4) * k} ${pe}) rotate(-90) scale(${cabe.toFixed(4)})`}>
            <Cresce texto={limpo} x={0} y={corpo} escala={e} altura={corpo} cor={c.tinta} cresce={(i) => abertura(t, total, m.sair, 0.12 + i * 0.022)} />
            <Linha c={c} nome="l" texto={m.apoio} x={larg + 46 * k} y={corpo * 0.58} altura={corpo * 0.42} cor={c.fraca} u={abertura(t, total, m.sair, 0.35)} />
          </g>
        </g>
        <Sombra c={c} x={direita ? W - agora : agora - 22 * k} y={0} w={22 * k} h={H} para={direita ? 'direita' : 'esquerda'} />
      </g>
    </>
  )
}

/** O PROXIMO DA LISTA: o numero da altura da tela; o de antes sobe e o novo vem de baixo. */
function Passo({ c }: { c: Tela }) {
  const { m, t, total, W, H, k } = c
  const { n, de } = passoDe(m.extra)
  const direita = ladoDe(m) === 'direita'
  const cena = cenaDoClean(m, t, total, c.deitado)
  const g = margensDoClean('passo', c.deitado, m.tamanho, ladoDe(m))
  const larga = (direita ? g.dir : g.esq) * W
  const agora = (direita ? 1 - cena.x - cena.w : cena.x) * W
  const topo = H * (c.deitado ? 0.09 : 0.115)
  const alto = H * (c.deitado ? 0.78 : 0.66)
  const troca = atravessar((t - 0.16) / 0.5)
  const margem = 34 * k
  const titulo = 46 * k
  const doNumero = larga - margem * 2 - titulo - 22 * k
  const numero = (v: number, dy: number): React.ReactNode => {
    const larg = larguraAlta(String(v))
    const e = doNumero / Math.max(larg, 44)
    return <path d={linhaToda(String(v), alto / e)} transform={`translate(${(margem + (doNumero - larg * e) / 2).toFixed(2)} ${(topo + dy).toFixed(2)}) scale(${e.toFixed(5)})`} fill={c.tinta} />
  }
  const { limpo } = letrasDe(m.titulo)
  const casas = Math.min(de, 12)
  const bola = Math.min(17 * k, (larga - margem * 2) / Math.max(1, casas) / 1.6)
  return (
    <>
      <clipPath id={`${c.id}-coluna`}>
        <rect x={direita ? W - agora : 0} y={0} width={Math.max(0, agora)} height={H} />
      </clipPath>
      <clipPath id={`${c.id}-numero`}>
        <rect x={0} y={topo - 2 * k} width={larga} height={alto + 4 * k} />
      </clipPath>
      <g clipPath={`url(#${c.id}-coluna)`}>
        <g transform={`translate(${direita ? W - agora : agora - larga} 0)`}>
          <g clipPath={`url(#${c.id}-numero)`}>
            {troca < 1 && n > 1 && numero(n - 1, -(alto + 70 * k) * troca)}
            {numero(n, (alto + 70 * k) * (1 - troca))}
          </g>
          <g transform={`translate(${margem + doNumero + 22 * k} ${topo + alto}) rotate(-90)`}>
            <Linha c={c} nome="t" texto={limpo} x={0} y={0} altura={titulo} max={alto} cor={c.tinta} u={abertura(t, total, m.sair, 0.34)} />
          </g>
          {Array.from({ length: casas > 1 ? casas : 0 }, (_, i) => (
            <rect key={i} x={margem + i * bola * 1.6} y={topo + alto + 30 * k} width={bola} height={bola * abertura(t, total, m.sair, 0.3 + i * 0.03)} fill={i < n ? c.cor : misturar(c.tinta, c.papel, 0.72)} />
          ))}
        </g>
        <Sombra c={c} x={direita ? W - agora : agora - 26 * k} y={0} w={26 * k} h={H} para={direita ? 'direita' : 'esquerda'} />
      </g>
    </>
  )
}

/** O NUMERO QUE EMPURRA: ele conta e cresce ao mesmo tempo, em pe na borda da cena, que desce com ele. */
function Dado({ c }: { c: Tela }) {
  const { m, t, total, W, H, k } = c
  const g = margensDoClean('dado', c.deitado, m.tamanho, 'esquerda')
  const a = empurrao(t, total, m.sair)
  const borda = g.topo * a * H
  const margem = W * 0.06
  const util = W - margem * 2
  const { limpo } = letrasDe(m.titulo)
  const conta = limita(t / Math.min(CONTA_DO_DADO, total * 0.5))
  const texto = contando(limpo, conta >= 1 ? 1 : assentar(conta))
  const inteiro = larguraAlta(limpo)
  const grande = (c.deitado ? 2.9 : 3.5) * k
  // Numero comprido toma a linha toda, e o que ele conta vai para baixo.
  const embaixo = inteiro * grande > util * 0.62
  const folga = embaixo && m.apoio ? 70 * k : 0
  const e = Math.min(grande, (embaixo || !m.apoio ? util : util * 0.62) / inteiro)
  const alto = (g.topo - (c.deitado ? 0.07 : 0.115)) * H - folga
  const h = alto * a
  const pe = borda - 30 * k - folga
  const linhas = quebradas(m.apoio, 13, 3)
  const x2 = margem + inteiro * e + 40 * k
  return (
    <>
      <clipPath id={`${c.id}-pagina`}>
        <rect x={0} y={0} width={W} height={Math.max(0, borda)} />
      </clipPath>
      <g clipPath={`url(#${c.id}-pagina)`}>
        {h / e > 36 && <path d={linhaToda(texto, h / e)} transform={`translate(${margem} ${(pe - h).toFixed(2)}) scale(${e.toFixed(5)})`} fill={c.tinta} />}
        {embaixo ? (
          <Linha c={c} nome="d" texto={m.apoio} x={margem} y={borda - 74 * k} altura={42 * k} max={util} cor={c.fraca} u={abertura(t, total, m.sair, 0.5)} />
        ) : (
          linhas.map((l, i) => (
            <Linha key={i} c={c} nome={`d${i}`} texto={l} x={x2} y={pe - (linhas.length - i) * 68 * k + 20 * k} altura={48 * k} max={W - margem - x2} cor={c.fraca} u={abertura(t, total, m.sair, 0.45 + i * 0.08)} />
          ))
        )}
        <rect x={0} y={borda - 9 * k} width={W * assentar(t / CONTA_DO_DADO)} height={9 * k} fill={c.cor} />
      </g>
    </>
  )
}

/** REPARE AQUI: a camera chega no detalhe, o resto apaga, e um circulo de pincel fecha em volta dele. */
function Apontar({ c, x, y }: { c: Tela; x: number; y: number }) {
  const { m, t, total, W, H, k } = c
  const a = abertura(t, total, m.sair)
  const raio = (c.deitado ? 190 : 205) * k * m.tamanho
  const r = raio + (1 - a) * Math.hypot(W, H) * 0.75
  const circulo = useMemo(() => circuloDePincel(m.semente + 3), [m.semente])
  const { limpo } = letrasDe(m.titulo)
  const larg = larguraAlta(limpo)
  const alto = 114 * k
  const e = Math.min(1.22 * k, (W * (c.deitado ? 0.5 : 0.78)) / larg)
  // O texto mora embaixo do circulo; quando ele esta la embaixo, em cima.
  const emCima = y + raio + 230 * k > H * (c.deitado ? 0.95 : 0.79)
  const x0 = Math.min(Math.max(x - (larg * e) / 2, W * 0.06), W * (c.deitado ? 0.94 : 0.86) - larg * e)
  const pe = emCima ? y - raio - 62 * k - (m.apoio ? 58 * k : 0) : y + raio + 62 * k + alto
  return (
    <>
      <path d={`M0 0H${W}V${H}H0Z M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`} fillRule="evenodd" fill={misturar(m.corDoFundo, '#000000', 0.4)} opacity={0.66 * a} />
      <g transform={`translate(${x} ${y}) scale(${(raio * 1.09).toFixed(3)})`}>
        <Tinta p={circulo} cor={c.cor} ate={mao((t - 0.22) / 0.55)} de={saindo(c, 0.34)} />
      </g>
      <clipPath id={`${c.id}-chao`}>
        <rect x={0} y={pe - alto * 1.6} width={W} height={alto * 1.6} />
      </clipPath>
      <g clipPath={`url(#${c.id}-chao)`}>
        <Cresce texto={limpo} x={x0} y={pe} escala={e} altura={alto} cor="#ffffff" cresce={(i) => abertura(t, total, m.sair, 0.4 + i * 0.018)} />
      </g>
      <Linha c={c} nome="p" texto={m.apoio} x={x0} y={pe + 24 * k} altura={36 * k} max={W * 0.8} cor="#ffffff" u={abertura(t, total, m.sair, 0.55)} />
    </>
  )
}

/** O gesto da mao: arranca, corre e freia. */
const mao = (u: number): number => {
  const v = limita(u)
  return v < 0.5 ? 2 * v * v : 1 - (-2 * v + 2) ** 2 / 2
}
/** Quanto da tinta ja foi embora, nos ultimos `dura` segundos. */
const saindo = (c: Tela, dura: number): number => (c.m.sair ? mao((c.t - (c.total - dura)) / dura) : 0)
