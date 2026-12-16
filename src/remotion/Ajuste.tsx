import { useId, useMemo } from 'react'
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion'
import { rampaDoFade, VIDEO_FPS, type AjusteDeCor, type MotionCurve } from '@shared/contract'
import { transformNoTempo, type ChaveDeTransform, type CurvaLivre, type Transform2D } from '@shared/transform'
import { ajusteNeutro, tabelasDoAjuste } from '@shared/cor'
import type { EfeitoDoClipe } from '@shared/efeitos'
import { acabamentoCom, acabamentoNeutro, cameraNaMao, type Acabamento } from '@shared/acabamento'
import { ComEfeitos } from './Efeitos'
import { Rastro } from './Rastro'
import { CamadasDoAcabamento, FiltroDoAcabamento, precisaDoFiltro } from './Acabamento'

/**
 * A CAMADA DE AJUSTE: tudo o que vem como `children` (as cenas e as faixas de
 * video de baixo) passa por um filtro SVG enquanto a agulha estiver dentro do
 * trecho dela. Fora do trecho o filtro sai, e o conteudo passa limpo.
 *
 * A arvore NAO muda de forma com o tempo -- so o `filter` liga e desliga. Se
 * a camada entrasse e saisse da arvore, as cenas de baixo seriam remontadas
 * nas duas pontas, e os <video> piscariam.
 */
export function CamadaDeAjuste({
  from,
  durationInFrames,
  fadeInFrames = 0,
  fadeOutFrames = 0,
  cor: corDoClipe,
  transform,
  chaves,
  curvaDasChaves = 'ease-in-out',
  pontosDasChaves = null,
  efeitos,
  acabamento,
  rastro = 0,
  children,
}: {
  from: number
  durationInFrames: number
  fadeInFrames?: number
  fadeOutFrames?: number
  cor: AjusteDeCor | undefined
  /** O transform de TUDO o que esta embaixo: fixo, ou animado pelas chaves. */
  transform?: Transform2D
  chaves?: readonly ChaveDeTransform[] | null
  curvaDasChaves?: MotionCurve
  /** A curva desenhada das passagens (a de cada chave ganha dela). */
  pontosDasChaves?: CurvaLivre | null
  /** Desfoque, mosaico e tarja em TUDO o que esta embaixo, dentro do trecho. */
  efeitos?: readonly EfeitoDoClipe[]
  /** (2.24) Vinheta, brilho, franja, camera na mao, luz e barras. */
  acabamento?: Acabamento | undefined
  /** (2.24) Rastro de movimento entre as chaves, 0 a 1. */
  rastro?: number
  children: React.ReactNode
}) {
  const frame = useCurrentFrame()
  const { width: W, height: H } = useVideoConfig()
  const id = `ajuste-${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  // O fade da camada e a INTENSIDADE subindo e descendo: a correcao entra e
  // sai aos poucos, em vez de cortar seco.
  const fade = rampaDoFade(frame - from, durationInFrames, fadeInFrames, fadeOutFrames)
  const cor = useMemo(
    () => (corDoClipe && fade < 1 ? { ...corDoClipe, intensidade: corDoClipe.intensidade * fade } : corDoClipe),
    [corDoClipe, fade],
  )
  const dentro = frame >= from && frame < from + durationInFrames
  const ativo = cor !== undefined && dentro && !ajusteNeutro(cor)
  /*
   * O TRANSFORM DA CAMADA: move, escala e gira o que esta embaixo -- "pra eu
   * poder animar o que eu quiser". Fora do trecho dela, nada. A arvore e a
   * mesma com ou sem transform: as cenas embaixo nunca sao remontadas.
   */
  const noTempo = (q: number): Transform2D | null =>
    dentro && transform ? transformNoTempo(transform, chaves, (q - from) / VIDEO_FPS, curvaDasChaves, pontosDasChaves) : null
  const v = noTempo(frame)
  const mexe = v !== null && (v.x !== 0 || v.y !== 0 || v.escala !== 1 || v.rotacao !== 0)
  // O rastro: quanto a camada anda neste quadro (so com chaves; parada, nada borra).
  const anda = rastro > 0 && chaves != null && chaves.length > 1
  const antes = anda ? noTempo(frame - 0.5) : null
  const depois = anda ? noTempo(frame + 0.5) : null
  const vx = antes && depois ? ((depois.x - antes.x) / 100) * W * rastro : 0
  const vy = antes && depois ? ((depois.y - antes.y) / 100) * H * rastro : 0
  // O acabamento tem a forca da camada: o fade o traz e o leva aos poucos.
  const a = dentro && acabamento && !acabamentoNeutro(acabamento) ? acabamentoCom(acabamento, fade) : null
  const segundos = (frame - from) / VIDEO_FPS
  const mao = cameraNaMao(segundos, a?.tremor ?? 0)
  const comFiltro = a !== null && precisaDoFiltro(a)
  const filtros = [ativo ? `url(#${id})` : '', comFiltro ? `url(#${id}-acab)` : ''].filter(Boolean).join(' ')
  return (
    <AbsoluteFill>
      {ativo && <FiltroDeCor id={id} cor={cor} />}
      {comFiltro && <FiltroDoAcabamento id={`${id}-acab`} a={a} />}
      <AbsoluteFill style={{ filter: filtros || undefined, backgroundColor: '#000' }}>
        {/* Os efeitos ficam PARADOS no quadro: a area censura o mesmo lugar da tela, mova a camada ou nao. */}
        <ComEfeitos efeitos={efeitos} opaco ligado={dentro} desde={from}>
          <AbsoluteFill
            style={{
              transform:
                mao.escala !== 1
                  ? `translate(${mao.x.toFixed(3)}%, ${mao.y.toFixed(3)}%) rotate(${mao.giro.toFixed(4)}deg) scale(${mao.escala.toFixed(5)})`
                  : undefined,
            }}
          >
            <Rastro vx={vx} vy={vy}>
              <AbsoluteFill
                style={{
                  transform: mexe ? `translate(${v.x}%, ${v.y}%) rotate(${v.rotacao}deg) scale(${v.escala})` : undefined,
                  transformOrigin: 'center center',
                }}
              >
                {children}
              </AbsoluteFill>
            </Rastro>
          </AbsoluteFill>
        </ComEfeitos>
      </AbsoluteFill>
      {a && <CamadasDoAcabamento a={a} t={segundos} />}
    </AbsoluteFill>
  )
}

/**
 * O filtro em si. Ordem: tom (tabela por canal) -> saturacao -> vibrance ->
 * nitidez -> mistura com o original pela intensidade.
 */
function FiltroDeCor({ id, cor }: { id: string; cor: AjusteDeCor }) {
  const tabelas = useMemo(() => tabelasDoAjuste(cor), [cor])
  const valores = (t: number[]): string => t.map((v) => v.toFixed(4)).join(' ')
  const a = cor.nitidez * 0.8
  let ultimo = 'tom'
  const passos: React.ReactNode[] = []

  if (cor.saturacao !== 0) {
    passos.push(<feColorMatrix key="sat" in={ultimo} type="saturate" values={String(1 + cor.saturacao)} result="sat" />)
    ultimo = 'sat'
  }

  /*
   * VIBRANCE: satura mais o que tem POUCA cor, e quase nao mexe no que ja e
   * saturado (pele, ceu forte). O peso de cada pixel e 1 menos o croma dele --
   * max(R,G,B) - min(R,G,B), que o SVG tira assim: |R-G| + |G-B| + |B-R| e o
   * dobro do croma, e o modulo de cada diferenca sai de uma tabela em V.
   */
  if (cor.vibrance !== 0) {
    const base = ultimo
    passos.push(
      <feColorMatrix
        key="dif"
        in={base}
        type="matrix"
        values="0.5 -0.5 0 0 0.5  0 0.5 -0.5 0 0.5  -0.5 0 0.5 0 0.5  0 0 0 0 1"
        result="dif"
      />,
      <feComponentTransfer key="abs" in="dif" result="abs">
        <feFuncR type="table" tableValues="1 0 1" />
        <feFuncG type="table" tableValues="1 0 1" />
        <feFuncB type="table" tableValues="1 0 1" />
      </feComponentTransfer>,
      // peso = 1 - croma = 1 - (|R-G| + |G-B| + |B-R|) / 2, igual nos tres canais
      <feColorMatrix
        key="peso"
        in="abs"
        type="matrix"
        values="-0.5 -0.5 -0.5 0 1  -0.5 -0.5 -0.5 0 1  -0.5 -0.5 -0.5 0 1  0 0 0 0 1"
        result="peso"
      />,
      <feComponentTransfer key="inv" in="peso" result="inv">
        <feFuncR type="linear" slope="-1" intercept="1" />
        <feFuncG type="linear" slope="-1" intercept="1" />
        <feFuncB type="linear" slope="-1" intercept="1" />
      </feComponentTransfer>,
      <feColorMatrix key="vsat" in={base} type="saturate" values={String(1 + cor.vibrance * 1.2)} result="vsat" />,
      <feComposite key="v1" in="vsat" in2="peso" operator="arithmetic" k1="1" k2="0" k3="0" k4="0" result="v1" />,
      <feComposite key="v2" in={base} in2="inv" operator="arithmetic" k1="1" k2="0" k3="0" k4="0" result="v2" />,
      <feComposite key="vib" in="v1" in2="v2" operator="arithmetic" k1="0" k2="1" k3="1" k4="0" result="vib" />,
    )
    ultimo = 'vib'
  }

  if (a > 0) {
    passos.push(
      <feConvolveMatrix
        key="nit"
        in={ultimo}
        order="3"
        kernelMatrix={`0 ${-a} 0 ${-a} ${1 + 4 * a} ${-a} 0 ${-a} 0`}
        edgeMode="duplicate"
        preserveAlpha="true"
        result="nit"
      />,
    )
    ultimo = 'nit'
  }

  if (cor.intensidade < 1) {
    passos.push(
      <feComposite
        key="mix"
        in={ultimo}
        in2="SourceGraphic"
        operator="arithmetic"
        k1="0"
        k2={String(cor.intensidade)}
        k3={String(1 - cor.intensidade)}
        k4="0"
        result="mix"
      />,
    )
  }

  return (
    <svg width={0} height={0} style={{ position: 'absolute' }} aria-hidden>
      <defs>
        <filter id={id} x="0" y="0" width="1" height="1" colorInterpolationFilters="sRGB">
          <feComponentTransfer in="SourceGraphic" result="tom">
            <feFuncR type="table" tableValues={valores(tabelas.r)} />
            <feFuncG type="table" tableValues={valores(tabelas.g)} />
            <feFuncB type="table" tableValues={valores(tabelas.b)} />
          </feComponentTransfer>
          {passos}
        </filter>
      </defs>
    </svg>
  )
}
