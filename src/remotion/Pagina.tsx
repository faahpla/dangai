import { useMemo } from 'react'
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion'
import { VIDEO_FPS } from '@shared/contract'
import type { ImagemDoAnime } from '@shared/anime'
import { assentar, atravessar } from '@shared/clean'
import { caminho } from '@shared/letra-do-anime'
import { letrasDaPalavra, montarGigante } from '@shared/letra-gigante'
import { corpoNaTela, lugarNaPagina, type Retangulo } from '@shared/lugar-do-personagem'
import { larguraAlta } from '@shared/letras-do-cartaz'
import { caixasDaPagina, contaEm, escreverNumero, montarConta, type CaixaDaPagina, type ContaPronta, type Pagina as PaginaDoClipe } from '@shared/pagina'
import { Aceso, Alta, Foto, preto } from './Quadro'

/**
 * (2.31) A PAGINA DE EXPLICACAO, desenhada (a conta em shared/pagina.ts). A mesma
 * lingua do quadro da lista: paineis de ponta a ponta que entram em leque, e cada
 * um acende na hora em que ele fala. Sem recorte ou sem foto, continua de pe.
 */

const limita = (v: number): number => Math.min(1, Math.max(0, v))
const FIM_SEC = 0.42
const chapa = 'linear-gradient(170deg, #2b2b33, #15151a 80%)'

export function Pagina({ pagina: p, duracao }: { pagina: PaginaDoClipe; duracao: number }) {
  const frame = useCurrentFrame()
  const t = frame / VIDEO_FPS
  // O ultimo quadro ja e o fim do movimento: o corte cai com tudo no lugar.
  const total = Math.max(0.2, (duracao - 1) / VIDEO_FPS)
  return p.uso === 'conta' ? <Conta p={p} t={t} total={total} /> : <Paineis p={p} t={t} total={total} />
}

function Paineis({ p, t, total }: { p: PaginaDoClipe; t: number; total: number }) {
  const { width: W, height: H } = useVideoConfig()
  const k = Math.min(W, H) / 1080
  const vao = Math.round(8 * k)
  const deitado = W >= H
  const liga = p.uso === 'ligacao'
  const d = useMemo(() => caixasDaPagina(p.uso, p.itens.length, W, H, vao), [p.uso, p.itens.length, W, H, vao])
  /** Quantos ja acenderam depois deste: quem manda e o ultimo que ele disse. */
  const passou = (i: number): number => Math.max(0, ...p.itens.map((x, j) => (j !== i && x.em > p.itens[i]!.em ? assentar((t - x.em) / 0.4) : 0)))

  /** O leque: um para cada lado, em sequencia; na saida, o contrario. */
  const leque = (n: number): React.CSSProperties => {
    const entra = assentar((t - n * 0.05 + 1 / VIDEO_FPS) / 0.5)
    const sai = atravessar((t - (total - FIM_SEC) - n * 0.02) / (FIM_SEC - 0.02 * (p.itens.length + 1)))
    const fora = (1 - entra + sai) * (n % 2 === 0 ? 1 : -1) * (deitado ? H : W) * 1.02
    return Math.abs(fora) > 0.5 ? { transform: deitado ? `translateY(${fora.toFixed(1)}px)` : `translateX(${fora.toFixed(1)}px)` } : {}
  }
  const caixa = (c: CaixaDaPagina): React.CSSProperties => ({ position: 'absolute', left: c.x, top: c.y, width: c.w, height: c.h, overflow: 'hidden', backgroundColor: preto, boxShadow: `0 0 0 ${vao}px ${preto}` })
  const pad = 34 * k
  // Em pe, o pe da tela e do aplicativo: o nome dele sobe.
  const pe = deitado ? pad : H * 0.145
  const alturaDoNome = Math.min(d.principal.h * 0.2, (!deitado ? 125 : liga ? 150 : 170) * k)
  const nome = p.nome.trim() !== '' && (
    <div style={{ position: 'absolute', left: pad, right: pad, bottom: pe, display: 'flex', justifyContent: liga && deitado ? 'flex-start' : 'center' }}>
      <Alta texto={p.nome} largura={d.principal.w - 2 * pad} altura={alturaDoNome} cor="#ffffff" sobe={limita((t - 0.3) / 0.5)} />
    </div>
  )
  const chao = <div style={{ position: 'absolute', inset: 0, background: `linear-gradient(transparent ${deitado ? 58 : 40}%, rgba(5,5,7,0.86) ${deitado ? 100 : 78}%)` }} />
  const lugar = !liga && p.imagem?.recorte ? lugarNaPagina(p.imagem, d.principal.w, d.principal.h) : null
  // Sem um lugar em que nenhum corte apareca, vai a cena como ela e.
  const recortado = lugar ? p.imagem : null
  // O cabelo so passa da moldura com o painel parado: andando, o alto dele viria solto no ar.
  const fora = assentar((t - 0.42) / 0.25) * (1 - limita((t - (total - FIM_SEC - 0.14)) / 0.14))

  return (
    <AbsoluteFill style={{ pointerEvents: 'none', overflow: 'hidden' }}>
      {liga && (
        <div style={{ ...caixa(deitado ? { x: d.principal.w, y: 0, w: d.itens[0] ? d.itens[0].x - d.principal.w : 0, h: H } : { x: 0, y: d.itens[0]?.h ?? 0, w: W, h: d.principal.y - (d.itens[0]?.h ?? 0) }), background: chapa, ...leque(1) }} />
      )}
      {d.itens.map((c, i) => {
        const item = p.itens[i]!
        const luz = assentar((t - item.em - (liga ? 0.16 : 0)) / 0.34)
        const apaga = 0.42 * passou(i)
        const naDireita = !liga && deitado && p.itens.length > 1 && i % 2 === 1
        const altura = Math.min(c.h * 0.36, 140 * k)
        return (
          <div key={item.id} style={{ ...caixa(c), background: chapa, ...leque(i + 1 + (liga ? 1 : 0)) }}>
            {luz < 1 && !liga && (
              <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
                <Alta texto={String(i + 1)} largura={c.w} altura={Math.min(c.h * 0.4, 170 * k)} cor="#3a3a44" />
              </div>
            )}
            {luz > 0 && (
              <>
                <div style={{ position: 'absolute', inset: 0, opacity: luz, filter: luz < 1 ? `brightness(${(1 + 0.6 * (1 - luz)).toFixed(3)})` : undefined }}>
                  <Aceso imagem={item.imagem} w={c.w} h={c.h} cor={p.cor} perto={1 + 0.07 * (1 - assentar((t - item.em) / 1.2))} />
                </div>
                {apaga > 0 && <div style={{ position: 'absolute', inset: 0, backgroundColor: preto, opacity: apaga }} />}
                <div style={{ position: 'absolute', inset: 0, opacity: luz, background: 'linear-gradient(transparent 38%, rgba(5,5,7,0.88))' }} />
                <div style={{ position: 'absolute', left: pad, right: pad, bottom: Math.min(pad, c.h * 0.09), display: 'flex', justifyContent: naDireita ? 'flex-end' : liga && !deitado ? 'center' : 'flex-start' }}>
                  <Alta texto={item.nome} largura={c.w - 2 * pad - (recortado && deitado ? W * 0.03 : 0)} altura={altura} cor="#ffffff" sobe={limita((t - item.em) / 0.5)} />
                </div>
              </>
            )}
          </div>
        )
      })}
      <div style={{ ...caixa(d.principal), ...leque(0) }}>
        {recortado ? <div style={{ position: 'absolute', inset: 0, backgroundColor: p.cor }} /> : <Aceso imagem={p.imagem} w={d.principal.w} h={d.principal.h} cor={p.cor} perto={1 + 0.05 * (1 - assentar(t / 1.4))} />}
        {!recortado && chao}
        {!recortado && nome}
      </div>
      {recortado && lugar && (
        <div style={{ position: 'absolute', left: d.principal.x, top: d.principal.y, width: d.principal.w, height: d.principal.h, zIndex: 2, ...leque(0) }}>
          <Personagem imagem={recortado} f={lugar} fora={fora} w={d.principal.w} h={d.principal.h} sobra={deitado && p.itens.length > 1 ? W * 0.13 : 0} sobe={assentar((t - 0.12) / 0.6)} />
          <div style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
            {chao}
            {nome}
          </div>
        </div>
      )}
      {liga && d.linhas.map((l, i) => <Elo key={p.itens[i]!.id} l={l} t={t - p.itens[i]!.em} palavra={p.itens[i]!.elo} cor={p.cor} k={k} sai={atravessar((t - (total - FIM_SEC)) / (FIM_SEC * 0.5))} largura={deitado ? l.x2 - l.x1 - 70 * k : Math.min(d.itens[i]!.w * 0.86, 620 * k)} />)}
    </AbsoluteFill>
  )
}

/**
 * O personagem sem o fundo, em pe no painel. O corpo fica na moldura; do queixo para
 * cima (o cabelo, os chifres) ele passa por cima dos vizinhos, ate `sobra`. Do lado em
 * que o quadro do anime o cortou, ou em que ele nao cabe inteiro na sobra, nao passa.
 */
function Personagem({ imagem: m, f, w, h, sobra, sobe, fora }: { imagem: ImagemDoAnime; f: Retangulo; w: number; h: number; sobra: number; sobe: number; fora: number }) {
  const o = corpoNaTela(m, f)
  const e = f.w / (m.caixa.w * m.largura)
  const rosto = (m.rosto.y - m.caixa.y) * m.altura * e
  const queixo = f.y + rosto + m.tamanhoDoRosto * m.largura * e * 0.3
  const lado = { e: m.toca.e || -o.x > sobra ? 0 : sobra, d: m.toca.d || o.x + o.w - w > sobra ? 0 : sobra }
  // Entra crescendo de leve em volta do rosto: vindo de baixo, o alto cortado apareceria no caminho.
  const perto = 1 + 0.07 * (1 - sobe)
  const raiz = (dx: number): string => `${((m.rosto.x - m.caixa.x) * m.largura * e + f.x + dx).toFixed(1)}px ${(f.y + rosto).toFixed(1)}px`
  const camada = (l: { e: number; d: number }, opacidade: number, mascara?: string): React.ReactNode => (
    <div style={{ position: 'absolute', left: -l.e, right: -l.d, top: 0, bottom: 0, overflow: 'hidden', opacity: opacidade, maskImage: mascara, WebkitMaskImage: mascara }}>
      <div style={{ position: 'absolute', inset: 0, transform: perto > 1.0005 ? `scale(${perto.toFixed(4)})` : undefined, transformOrigin: raiz(l.e) }}>
        <Foto src={m.recorte} f={{ x: f.x + l.e, y: f.y, w: f.w, h: f.h }} filtro={`drop-shadow(0 0 ${(w * 0.02).toFixed(1)}px rgba(5,5,7,0.45))`} />
      </div>
    </div>
  )
  return (
    <>
      {(lado.e > 0 || lado.d > 0) && fora > 0 && camada(lado, limita(sobe * 3) * fora, `linear-gradient(#000 ${(queixo - h * 0.06).toFixed(0)}px, transparent ${(queixo + h * 0.04).toFixed(0)}px)`)}
      {camada({ e: 0, d: 0 }, limita(sobe * 3))}
    </>
  )
}

/** A linha que sai dele e chega na pessoa, com a palavra no meio. */
function Elo({ l, t, palavra, cor, k, sai, largura }: { l: { x1: number; y1: number; x2: number; y2: number }; t: number; palavra: string; cor: string; k: number; sai: number; largura: number }) {
  if (t < -0.12 || sai >= 1) return null
  const vai = assentar((t + 0.12) / 0.42)
  const x = l.x1 + (l.x2 - l.x1) * vai
  const y = l.y1 + (l.y2 - l.y1) * vai
  const diz = assentar((t - 0.08) / 0.4)
  // Deitada, a palavra fica em cima da linha; em pe, no meio dela.
  const emCima = l.y1 === l.y2
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: 1 - sai, zIndex: 3 }}>
      <svg width="100%" height="100%" style={{ position: 'absolute', inset: 0 }}>
        <line x1={l.x1} y1={l.y1} x2={x} y2={y} stroke={cor} strokeWidth={7 * k} />
        <circle cx={l.x1} cy={l.y1} r={14 * k * Math.min(1, vai * 3)} fill={cor} />
        {vai > 0.97 && <circle cx={l.x2} cy={l.y2} r={14 * k * assentar((t - 0.16) / 0.25)} fill={cor} />}
      </svg>
      {palavra.trim() !== '' && diz > 0 && (
        <div style={{ position: 'absolute', left: (l.x1 + l.x2) / 2, top: (l.y1 + l.y2) / 2, transform: `translate(-50%, ${emCima ? '-100%' : '-50%'})`, padding: emCima ? `0 0 ${34 * k}px` : `${24 * k}px 0`, backgroundColor: emCima ? undefined : '#1f1f26', opacity: limita(diz * 3) }}>
          <Alta texto={palavra} largura={largura} altura={230 * k} cor="#ffffff" sobe={diz} />
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- a conta

function Conta({ p, t, total }: { p: PaginaDoClipe; t: number; total: number }) {
  const { width: W, height: H } = useVideoConfig()
  const k = Math.min(W, H) / 1080
  const deitado = W >= H
  const conta = useMemo(() => montarConta(p.itens), [p.itens])
  const some = 1 - limita((t - (total - 0.28)) / 0.28)
  const escuro = (
    <div style={{ position: 'absolute', inset: 0, backgroundColor: preto, opacity: 0.74 * assentar(t / 0.35) }} />
  )
  if (!conta) return <AbsoluteFill style={{ opacity: some }}>{escuro}</AbsoluteFill>
  const agora = contaEm(conta, t)
  const nasce = assentar((t - conta.passos[0]!.em) / 0.4)
  const bateu = agora.mudou < 0 ? 0 : 1 - assentar((t - agora.mudou) / 0.55)
  const meio = H * (deitado ? 0.47 : 0.43)
  const alto = H * (deitado ? 0.4 : 0.26)
  const parcela = agora.parcela ? conta.passos[agora.parcela.passo]! : null
  const chega = parcela ? assentar((t - parcela.em) / 0.28) : 0
  const entra = agora.parcela ? agora.parcela.entra ** 2 : 0
  return (
    <AbsoluteFill style={{ pointerEvents: 'none', overflow: 'hidden', opacity: some }}>
      {escuro}
      {p.nome.trim() !== '' && (
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: H - (meio - alto / 2) + 46 * k, display: 'flex', justifyContent: 'center', opacity: 0.9 }}>
          <Alta texto={p.nome} largura={W * 0.8} altura={74 * k} cor="#ffffff" sobe={limita((t - 0.05) / 0.45)} />
        </div>
      )}
      {nasce > 0 && (
        <div style={{ position: 'absolute', left: 0, right: 0, top: meio - alto / 2, height: alto, display: 'grid', placeItems: 'center', transform: `scale(${(1 + 0.07 * bateu).toFixed(4)})` }}>
          <NumeroGrande conta={conta} unidade={conta.passos[agora.no]!} valor={agora.valor} largura={W * 0.86} altura={alto} cor={mistura('#ffffff', p.cor, bateu)} sobe={nasce} />
        </div>
      )}
      {parcela && (
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: meio + alto / 2 + 58 * k,
            display: 'flex',
            flexDirection: deitado ? 'row' : 'column',
            alignItems: deitado ? 'flex-end' : 'center',
            justifyContent: 'center',
            gap: 26 * k,
            // Sobe e entra no numero grande.
            transform: `translateY(${((1 - chega) * 70 * k - entra * 130 * k).toFixed(1)}px) scale(${(1 - 0.35 * entra).toFixed(3)})`,
            opacity: limita(chega * 3) * (1 - limita((entra - 0.35) / 0.55)),
          }}
        >
          <Alta texto={parcela.sinal} largura={W * 0.6} altura={170 * k} cor={p.cor} />
          {parcela.legenda !== '' && <Alta texto={parcela.legenda} largura={W * (deitado ? 0.4 : 0.8)} altura={(deitado ? 74 : 84) * k} cor="#ffffff" />}
        </div>
      )}
    </AbsoluteFill>
  )
}

/** O numero e o que ele conta. As linhas sao decididas pelo maior valor da conta: nada pula enquanto ele corre. */
function NumeroGrande({ conta, unidade, valor, largura, altura, cor, sobe }: { conta: ContaPronta; unidade: { antes: string; depois: string }; valor: number; largura: number; altura: number; cor: string; sobe: number }) {
  const palavrasDo = (v: number): string[] => `${unidade.antes}${escreverNumero(v, conta)}${unidade.depois}`.toUpperCase().split(/\s+/).filter(Boolean)
  const g = useMemo(() => {
    const maior = [...conta.passos].sort((a, b) => larguraAlta(escreverNumero(b.para, conta)) - larguraAlta(escreverNumero(a.para, conta)))[0]!.para
    return montarGigante([palavrasDo(maior)], largura, altura)
  }, [conta, unidade.antes, unidade.depois, largura, altura])
  const palavras = palavrasDo(valor)
  const linhas = [...new Set(g.palavras.map((x) => x.y))].map((y) => ({ y, quais: g.palavras.filter((x) => x.y === y).map((x) => x.i) }))
  const alto = g.h * (0.35 + 0.65 * sobe)
  return (
    <svg width={g.largura * g.escala} height={g.altura * g.escala} viewBox={`0 0 ${g.largura} ${g.altura}`} style={{ display: 'block', overflow: 'visible' }}>
      {linhas.map(({ y, quais }) => {
        const larguras = quais.map((i) => larguraAlta(palavras[i] ?? ''))
        let x = (g.largura - larguras.reduce((a, b) => a + b, 0) - 38 * (quais.length - 1)) / 2
        return quais.map((i, n) => {
          const aqui = x
          x += larguras[n]! + 38
          return <path key={i} d={caminho(letrasDaPalavra(palavras[i] ?? '', alto).flatMap((l) => l.formas.map((f) => f.map(([a, b]) => [a + l.x, b] as [number, number]))))} fill={cor} opacity={Math.min(1, sobe * 2)} transform={`translate(${aqui.toFixed(2)} ${(y - alto).toFixed(2)})`} />
        })
      })}
    </svg>
  )
}

function mistura(a: string, b: string, u: number): string {
  const c = (h: string, i: number): number => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16)
  return `rgb(${[0, 1, 2].map((i) => Math.round(c(a, i) + (c(b, i) - c(a, i)) * limita(u))).join(',')})`
}
