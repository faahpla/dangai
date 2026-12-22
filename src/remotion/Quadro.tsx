import { corteAVista } from '@shared/lugar-do-personagem'
import { useMemo } from 'react'
import { AbsoluteFill, Img, useCurrentFrame, useVideoConfig } from 'remotion'
import { VIDEO_FPS } from '@shared/contract'
import type { ImagemDoAnime } from '@shared/anime'
import { assentar, atravessar } from '@shared/clean'
import { caminho } from '@shared/letra-do-anime'
import { letrasDaPalavra, montarGigante } from '@shared/letra-gigante'
import { caixasDoQuadro, fotoNoPainel, type Caixa, type QuadroNaTela } from '@shared/quadro'
import { carregarInter, PILHA_DO_MOTION } from './fonts'

/**
 * (2.31) O QUADRO DA LISTA, desenhado (a conta em shared/quadro.ts). Os paineis
 * entram em leque, apagados; o da vez abre espaco e ganha cor quando ele diz o
 * nome, e no fim cresce ate ser a cena inteira, que continua no bloco seguinte.
 */

const limita = (v: number): number => Math.min(1, Math.max(0, v))
const FIM_SEC = 0.5
export const preto = '#050507'

/** Uma linha (ou mais) na letra alta do Dangai, com `x, y` no canto de cima. */
export function Alta({ texto, largura, altura, cor, sobe = 1 }: { texto: string; largura: number; altura: number; cor: string; sobe?: number }) {
  const g = useMemo(() => montarGigante([texto.toUpperCase().split(/\s+/).filter(Boolean)], largura, altura), [texto, largura, altura])
  const w = g.largura * g.escala
  const h = g.altura * g.escala
  return (
    <svg width={w} height={h} viewBox={`0 0 ${g.largura} ${g.altura}`} style={{ display: 'block', overflow: 'visible' }}>
      {g.palavras.map(({ i, x, y }, n) => {
        const p = texto.toUpperCase().split(/\s+/).filter(Boolean)[i]!
        // Cada palavra sobe do pe da linha, uma depois da outra.
        const s = assentar(limita(sobe * (1 + n * 0.25) - n * 0.25))
        if (s <= 0.01) return null
        const alto = g.h * (0.35 + 0.65 * s)
        return <path key={i} d={caminho(letrasDaPalavra(p, alto).flatMap((l) => l.formas.map((f) => f.map(([a, b]) => [a + l.x, b] as [number, number]))))} fill={cor} opacity={Math.min(1, s * 2)} transform={`translate(${x.toFixed(2)} ${(y - alto).toFixed(2)})`} />
      })}
    </svg>
  )
}

export function Quadro({ quadro: q, duracao }: { quadro: QuadroNaTela; duracao: number }) {
  carregarInter()
  const frame = useCurrentFrame()
  const { width: W, height: H } = useVideoConfig()
  const k = Math.min(W, H) / 1080
  const n = q.itens.length
  const t = frame / VIDEO_FPS
  // O ultimo quadro ja e o fim do movimento: o corte cai com tudo no lugar.
  const total = Math.max(0.2, (duracao - 1) / VIDEO_FPS)
  const vao = Math.round(8 * k)
  const deitado = W >= H

  const daVez = q.itens[q.atual]
  const viraCena = q.sai && daVez?.imagem != null && total - q.em > 0.7
  const abre = daVez ? assentar((t - q.em + 0.06) / 0.6) : 0
  const luz = daVez ? assentar((t - q.em) / 0.34) : 0
  const fim = atravessar((t - (total - FIM_SEC)) / FIM_SEC)
  const cobre = viraCena ? fim : 0
  const caixas = caixasDoQuadro(n, W, H, q.atual, abre, cobre, vao)
  const colunas = Math.max(...caixas.map((c) => c.coluna)) + 1
  // O nome e medido no painel ABERTO: assim ele nao se remonta enquanto o painel cresce.
  const aberta = useMemo(() => (q.atual >= 0 ? caixasDoQuadro(n, W, H, q.atual, 1, 0, vao)[q.atual]! : null), [n, W, H, q.atual, vao])
  const algumAceso = q.itens.some((i) => i.aceso)

  /** O leque: cada coluna vem de um lado, uma depois da outra; na saida (quando nada vira cena), o contrario. */
  const leque = (c: Caixa): number => {
    const passo = Math.min(0.05, 0.3 / colunas)
    const entra = !q.entra ? 1 : assentar((t - c.coluna * passo + 1 / VIDEO_FPS) / 0.5)
    const sai = viraCena || !q.sai ? 0 : atravessar((t - (total - FIM_SEC) - c.coluna * passo * 0.5) / (FIM_SEC - colunas * passo * 0.5))
    return (1 - entra + sai) * (c.coluna % 2 === 0 ? -1 : 1)
  }

  return (
    <AbsoluteFill style={{ pointerEvents: 'none', overflow: 'hidden' }}>
      {caixas.map((c, i) => {
        const item = q.itens[i]!
        const eleMesmo = i === q.atual
        const aceso = eleMesmo ? luz : item.aceso ? 1 : 0
        const fora = leque(c) * (deitado ? H : W) * 1.02
        // Aceso antes: continua com cor, mas quem manda e o da vez.
        const apaga = eleMesmo || !daVez ? 0 : 0.5 * luz
        const pad = Math.min(28 * k, Math.min(c.w, c.h) * 0.1)
        const corpo = Math.max(13 * k, Math.min(30 * k, c.w * 0.1))
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: c.x,
              top: c.y,
              width: c.w,
              height: c.h,
              overflow: 'hidden',
              backgroundColor: preto,
              // O vao entre os paineis: preto, e anda junto com eles.
              boxShadow: `0 0 0 ${vao}px ${preto}`,
              transform: Math.abs(fora) > 0.5 ? (deitado ? `translateY(${fora.toFixed(1)}px)` : `translateX(${fora.toFixed(1)}px)`) : undefined,
              zIndex: eleMesmo ? 2 : 1,
            }}
          >
            {aceso < 1 && <Apagado imagem={item.imagem} w={c.w} h={c.h} />}
            {aceso > 0 && (
              <div style={{ position: 'absolute', inset: 0, opacity: aceso, filter: eleMesmo && luz < 1 ? `brightness(${(1 + 0.7 * (1 - luz)).toFixed(3)})` : undefined }}>
                <Aceso imagem={item.imagem} w={c.w} h={c.h} cor={q.cor} perto={eleMesmo ? 1 + 0.07 * (1 - assentar((t - q.em) / 1.2)) : 1} />
              </div>
            )}
            {apaga > 0 && <div style={{ position: 'absolute', inset: 0, backgroundColor: preto, opacity: apaga }} />}
            {/* O chao escuro onde o texto pisa. */}
            {aceso > 0 && <div style={{ position: 'absolute', inset: 0, opacity: aceso * (1 - limita(cobre * 1.6)), background: `linear-gradient(transparent 45%, rgba(5,5,7,${eleMesmo ? 0.88 : 0.8}))` }} />}
            <div style={{ position: 'absolute', left: pad, top: pad, opacity: 1 - limita(cobre * 2.5) }}>
              <Alta texto={String(i + 1)} largura={c.w} altura={Math.min(c.h * 0.16, (eleMesmo ? 60 + 40 * abre : 60) * k)} cor={eleMesmo && luz > 0.5 ? q.cor : aceso ? '#ffffff' : '#7d7d88'} />
            </div>
            {eleMesmo && aberta && luz > 0 && (
              <div style={{ position: 'absolute', left: pad, bottom: pad, opacity: 1 - limita(cobre * 2.5), transform: cobre > 0 ? `translateY(${(cobre * 90 * k).toFixed(1)}px)` : undefined }}>
                <Alta texto={item.nome} largura={aberta.w - 56 * k} altura={Math.min(aberta.h * 0.42, 210 * k)} cor="#ffffff" sobe={limita((t - q.em) / 0.5)} />
              </div>
            )}
            {!eleMesmo && item.aceso && c.w > 100 * k && (
              <p style={{ position: 'absolute', left: pad, right: pad, bottom: pad, margin: 0, fontFamily: PILHA_DO_MOTION, fontWeight: 700, fontSize: corpo, lineHeight: 1.12, letterSpacing: '-0.01em', color: '#ffffff', textWrap: 'balance' }}>{item.nome}</p>
            )}
          </div>
        )
      })}
      {!daVez && !algumAceso && q.titulo.trim() !== '' && (
        <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', zIndex: 3, opacity: 1 - limita(fim * 2) }}>
          <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(75% 60% at 50% 50%, rgba(5,5,7,0.86), rgba(5,5,7,0.35))', opacity: assentar((t - 0.25) / 0.5) }} />
          <div style={{ position: 'relative', filter: `drop-shadow(0 ${6 * k}px ${22 * k}px rgba(0,0,0,0.7))` }}>
            <Alta texto={q.titulo} largura={W * 0.8} altura={H * (deitado ? 0.4 : 0.3)} cor="#ffffff" sobe={limita((t - 0.35) / 0.7)} />
          </div>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  )
}

/**
 * Apagado: o personagem no escuro, separado do fundo. Preto de verdade so diz
 * alguma coisa com ele inteiro no painel; num close vira uma mancha.
 */
function Apagado({ imagem, w, h }: { imagem: ImagemDoAnime | null; w: number; h: number }) {
  const fundo = 'linear-gradient(170deg, #5a5a66, #24242b 75%)'
  if (!imagem) return <div style={{ position: 'absolute', inset: 0, background: fundo }} />
  const f = fotoNoPainel(imagem, w, h)
  const c = imagem.caixa
  const r = { x: f.x + c.x * f.w, y: f.y + c.y * f.h, w: c.w * f.w, h: c.h * f.h }
  // O corte do anime (a barra preta, por exemplo) cairia dentro do painel: vai a cena apagada.
  if (!imagem.recorte || corteAVista(imagem, r, { x: 0, y: 0, w, h }).length > 0) {
    return (
      <>
        <Foto src={imagem.placa} f={f} filtro="grayscale(1) contrast(1.15) brightness(0.3)" />
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(160deg, rgba(70,70,82,0.28), transparent 70%)' }} />
      </>
    )
  }
  return (
    <>
      <div style={{ position: 'absolute', inset: 0, background: fundo }} />
      <Foto src={imagem.recorte} f={r} filtro={`grayscale(1) contrast(1.1) brightness(0.28) drop-shadow(0 0 ${(w * 0.012).toFixed(1)}px rgba(190,190,210,0.55))`} />
    </>
  )
}

export function Aceso({ imagem, w, h, cor, perto }: { imagem: ImagemDoAnime | null; w: number; h: number; cor: string; perto: number }) {
  if (!imagem) return <div style={{ position: 'absolute', inset: 0, background: `linear-gradient(160deg, ${cor}, #1b1b20 85%)` }} />
  return (
    <div style={{ position: 'absolute', inset: 0, transform: perto !== 1 ? `scale(${perto.toFixed(4)})` : undefined }}>
      <Foto src={imagem.placa} f={fotoNoPainel(imagem, w, h)} />
    </div>
  )
}

export const Foto = ({ src, f, filtro }: { src: string; f: { x: number; y: number; w: number; h: number }; filtro?: string }) => (
  <Img src={src} style={{ position: 'absolute', left: f.x, top: f.y, width: f.w, height: f.h, maxWidth: 'none', filter: filtro }} />
)
