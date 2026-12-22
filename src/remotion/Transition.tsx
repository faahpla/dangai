import { useEffect, useId, useRef, useState } from 'react'
import {
  AbsoluteFill,
  continueRender,
  delayRender,
  getRemotionEnvironment,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion'
import type { TransicaoResolvida, Transition } from '@shared/contract'
import { SEM_VIZINHAS, vizinhasDaPose, type Vizinhas } from '@shared/espelho'
import { folhaDoPapel } from '@shared/papel'
import { ETAPAS_DA_FENDA, FAIXAS_DO_GLITCH, mapaDoGlitch, POSES_DO_GLITCH, rasgoDoPapel, type Rasgo } from './texturas-da-transicao'

/**
 * AS TRANSICOES, feitas a mao -- sem o TransitionSeries.
 *
 * "Quero uma transicao de Light e outra de zoom, entrada e saida... e os Pans,
 * pra direita, esquerda, baixo e cima... mas deixa elas boas de verdade, com
 * motion blur e uma animacao decente."
 *
 * Por que nao o TransitionSeries: ele EMBRULHA a cena no componente da
 * transicao so durante a transicao. A arvore muda de forma no primeiro e no
 * ultimo quadro dela, o React remonta a cena, e o <video> do preview nasce de
 * novo -- piscando bem no meio do efeito. Aqui toda cena vive o tempo inteiro
 * dentro do mesmo `Transicionada`; o que muda quadro a quadro e so estilo.
 *
 * Como cada efeito fica bom:
 *
 * - BORDAS ESPELHADAS: o zoom que encolhe e o pan que corre abririam tarja
 *   preta. Quatro -webkit-box-reflect aninhados ladrilham a cena em espelho em
 *   volta dela -- e o Chrome repinta a camada, nao decodifica o video de novo.
 *   Sob o borrao, a costura do espelho nao aparece.
 * - BORRAO DE MOVIMENTO de verdade: a pose e calculada no quadro e meio
 *   obturador adiante; a diferenca vira o rastro. No pan, um gaussiano so na
 *   direcao do movimento. No zoom, um borrao RADIAL: a imagem ampliada por
 *   fatores entre as duas poses e media, por um filtro SVG de deslocamento
 *   (feDisplacementMap) com um mapa em rampa -- 6 x 6 amostras em duas
 *   passadas de 6.
 * - A TROCA no meio, quando as duas estao no maximo do borrao: o olho nao ve o
 *   corte, ve o movimento.
 */

type Lado = 'entra' | 'sai'

/** A transicao de uma ponta da cena, com o que precisa para desenhar. */
export interface Ponta extends TransicaoResolvida {
  /** Entrada do video (primeiro bloco) ou saida do video (ultimo): nao ha vizinho. */
  borda: boolean
}

interface Pose {
  /** Escala da imagem. */
  s: number
  /** Deslocamento, em % do quadro. */
  x: number
  y: number
  /** Opacidade da cena. */
  o: number
  /** Multiplicador de brilho (luz). */
  brilho: number
  /** Opacidade da camada de luz por cima. */
  luz: number
}

const NEUTRA: Pose = { s: 1, x: 0, y: 0, o: 1, brilho: 1, luz: 0 }

const limita = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v)
const entraCubica = (u: number): number => u * u * u
const saiCubica = (u: number): number => 1 - (1 - u) ** 3
function suave(a: number, b: number, x: number): number {
  const t = limita((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/** O pan para onde a IMAGEM corre. O whip-pan antigo andava ao contrario do nome. */
function direcaoDoPan(tipo: Transition): [number, number] | null {
  switch (tipo) {
    case 'pan-left':
    case 'whip-pan-right':
      return [-1, 0]
    case 'pan-right':
    case 'whip-pan-left':
    case 'whip-pan':
      return [1, 0]
    case 'pan-up':
      return [0, -1]
    case 'pan-down':
      return [0, 1]
    default:
      return null
  }
}

/*
 * O ZOOM (2.30), refeito: "eu acho os zooms horriveis, nao e um zoom in e out
 * comum". Antes a cena nova chegava com menos da metade do tamanho, com copias
 * espelhadas dela em volta, e cada cena tinha o proprio embalo. Agora e UM
 * movimento de camera so, que atravessa o corte: a velha se aproxima, a troca
 * acontece no embalo, e a nova termina de chegar no mesmo passo. Quem fica maior
 * que a tela e a que anda mais; a outra encolhe pouco, o bastante para nao se
 * ver a beira.
 */
const embalo = (p: number): number => (p < 0.5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2)
const quandoOEmbaloChega = (e: number): number => (e < 0.5 ? Math.cbrt(e / 4) : 1 - Math.cbrt(2 * (1 - e)) / 2)
function zoomDaCamera(tipo: Transition, intensidade: number): { grande: number; pequena: number; troca: number } {
  const grande = Math.log(1.12 + 0.4 * intensidade)
  const pequena = -Math.log(1 - (0.04 + 0.12 * intensidade))
  const total = grande + pequena
  // zoom-in: a velha cresce ate `grande` e a nova parte de `pequena`. zoom-out, o contrario.
  return { grande, pequena, troca: quandoOEmbaloChega((tipo === 'zoom-in' ? grande : pequena) / total) }
}

/** O papel: ate aqui so a rachadura desce; daqui em diante as metades abrem. */
const PAPEL_ABRE = 0.3
/** Animacao de papel, recortada: cada pose fica dois quadros. Num corte apertado, um so, senao vira tranco. */
const deDoisEmDois = (p: number, frames: number): number => {
  const passo = frames >= 12 ? 2 : 1
  return (Math.floor((p * frames + 1e-6) / passo) * passo) / frames
}
const aberturaDoPapel = (p: number): number => {
  const t = limita((p - PAPEL_ABRE) / (1 - PAPEL_ABRE))
  return 0.25 * t + 0.75 * t * t * t
}

/** Transicao em duas fases: a cena de saida anda ate o meio, a de entrada termina. */
function emDuasFases(tipo: Transition): boolean {
  return tipo === 'zoom-in' || tipo === 'zoom-out' || tipo === 'light' || direcaoDoPan(tipo) !== null
}

/**
 * A pose de UMA cena num instante `p` (0..1) da emenda.
 *
 * Funcao pura: o borrao chama de novo meio obturador adiante e mede o rastro
 * pela diferenca.
 */
export function poseNa(tipo: Transition, lado: Lado, p: number, intensidade: number): Pose {
  const u = limita(p / 0.5)
  const v = limita((p - 0.5) / 0.5)
  // A troca dura ~um quadro, no meio, com as duas no pico do borrao.
  const troca = suave(0.44, 0.56, p)

  const pan = direcaoDoPan(tipo)
  if (pan) {
    const distancia = 0.22 + 0.5 * intensidade
    // A de saida acelera PARA o lado; a de entrada chega pelo lado oposto, freando.
    const t = lado === 'sai' ? distancia * entraCubica(u) : -distancia * (1 - saiCubica(v))
    // So o deslocamento: o "respiro" de escala que havia aqui virava um zoom
    // que ele nao pediu ("alem do movimento ele da um leve zoom").
    return {
      ...NEUTRA,
      x: pan[0] * t * 100,
      y: pan[1] * t * 100,
      o: lado === 'sai' ? 1 : troca,
    }
  }

  if (tipo === 'zoom-in' || tipo === 'zoom-out') {
    const z = zoomDaCamera(tipo, intensidade)
    const sinal = tipo === 'zoom-in' ? 1 : -1
    const caminho = (z.grande + z.pequena) * (lado === 'sai' ? embalo(p) : embalo(p) - 1)
    return { ...NEUTRA, s: Math.exp(sinal * caminho), o: lado === 'sai' ? 1 : suave(z.troca - 0.1, z.troca + 0.1, p) }
  }

  if (tipo === 'papel') {
    // A cena de baixo aparece por entre as metades: um pouco na sombra, chegando.
    if (lado === 'sai') return NEUTRA
    const t = suave(PAPEL_ABRE, 1, p)
    return { ...NEUTRA, s: 1.07 - 0.07 * t, brilho: 0.72 + 0.28 * t }
  }

  if (tipo === 'light') {
    // A luz sobe ate o meio e desce; a cena troca por baixo dela.
    const envelope = Math.sin(Math.PI * limita(p)) ** 1.4
    return {
      ...NEUTRA,
      s: 1 + 0.035 * intensidade * envelope,
      brilho: 1 + (0.7 + 2.6 * intensidade) * envelope,
      luz: (0.45 + 0.55 * intensidade) * envelope,
      o: lado === 'sai' ? 1 : suave(0.3, 0.68, p),
    }
  }

  if (tipo === 'slide-left' || tipo === 'slide-right') {
    // Empurra: a nova chega de um lado e leva a velha para o outro.
    const sinal = tipo === 'slide-left' ? 1 : -1
    const x = lado === 'entra' ? sinal * (1 - p) * 100 : -sinal * p * 100
    return { ...NEUTRA, x }
  }

  if (tipo === 'crossfade') return { ...NEUTRA, o: lado === 'entra' ? p : 1 }

  return NEUTRA
}

/**
 * A pose na PONTA DO VIDEO (entrada do primeiro bloco, saida do ultimo): nao
 * ha a outra cena, entao a fase dela some e o resto vem do preto -- ou da luz.
 */
function poseNaBorda(tipo: Transition, lado: Lado, q: number, intensidade: number): Pose {
  // O glitch acende por faixas e o papel fecha as metades (ver Transicionada): sem sumir por igual.
  if (tipo === 'glitch' || tipo === 'papel') return NEUTRA
  if (tipo === 'zoom-in' || tipo === 'zoom-out') {
    const { troca } = zoomDaCamera(tipo, intensidade)
    const pose = poseNa(tipo, lado, lado === 'entra' ? troca + (1 - troca) * q : troca * q ** 0.6, intensidade)
    return { ...pose, o: lado === 'entra' ? Math.min(1, q / 0.35) : Math.min(1, (1 - q) / 0.35) }
  }
  const duas = emDuasFases(tipo)
  // Na saida a fase da cena acelera do repouso; sozinha, comecaria lenta demais
  // -- q^0,6 faz o movimento aparecer ja nos primeiros quadros.
  const p = duas ? (lado === 'entra' ? 0.5 + 0.5 * q : 0.5 * q ** 0.6) : q
  const pose = poseNa(tipo, lado, p, intensidade)
  if (tipo === 'light') return { ...pose, o: 1 }
  if (tipo === 'crossfade') return { ...pose, o: lado === 'entra' ? q : 1 - q }
  if (duas) return { ...pose, o: lado === 'entra' ? Math.min(1, q / 0.35) : Math.min(1, (1 - q) / 0.35) }
  return { ...pose, o: 1 }
}

function poseDa(ponta: Ponta, lado: Lado, p: number): Pose {
  return ponta.borda
    ? poseNaBorda(ponta.tipo, lado, p, ponta.intensidade)
    : poseNa(ponta.tipo, lado, p, ponta.intensidade)
}

/*
 * O MAPA DO BORRAO RADIAL: vermelho cresce da esquerda para a direita, verde
 * de cima para baixo, os dois sobre a MAIOR medida do quadro -- assim o
 * deslocamento e o mesmo nos dois eixos e o zoom nao entorta. Feito num
 * canvas (numeros exatos; o degrade de SVG vem com pontilhado, e pontilhado no
 * mapa vira tremedeira no borrao).
 */
const mapas = new Map<string, string>()
function mapaDoZoom(w: number, h: number): string {
  const chave = `${w}x${h}`
  const pronto = mapas.get(chave)
  if (pronto) return pronto
  const N = 512
  const canvas = document.createElement('canvas')
  canvas.width = N
  canvas.height = N
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''
  const img = ctx.createImageData(N, N)
  const d = Math.max(w, h)
  for (let j = 0; j < N; j++) {
    const g = Math.round(255 * (0.5 + ((j + 0.5) / N - 0.5) * (h / d)))
    for (let i = 0; i < N; i++) {
      const k = (j * N + i) * 4
      img.data[k] = Math.round(255 * (0.5 + ((i + 0.5) / N - 0.5) * (w / d)))
      img.data[k + 1] = g
      img.data[k + 2] = 0
      img.data[k + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  const url = canvas.toDataURL('image/png')
  mapas.set(chave, url)
  return url
}

/** No render, segura o quadro ate as texturas decodificarem -- o feImage carrega sozinho. */
function useMapasProntos(srcs: readonly string[]): void {
  const [handle] = useState(() =>
    srcs.length > 0 && getRemotionEnvironment().isRendering ? delayRender('texturas da transicao') : null,
  )
  const chave = srcs.map((s) => s.length).join()
  const lista = useRef(srcs)
  lista.current = srcs
  useEffect(() => {
    // No preview so aquece: quando a emenda chegar, a textura ja esta decodificada.
    if (handle === null) {
      for (const src of lista.current) new Image().src = src
      return
    }
    /*
     * onload, e nao img.decode(): no Chrome do render a promessa do decode de
     * uma imagem fora do documento as vezes nunca resolve, e o quadro ficava
     * esperando ate o timeout de 30s. O relogio e a rede de seguranca.
     */
    let feito = false
    const pronto = (): void => {
      if (feito) return
      feito = true
      continueRender(handle)
    }
    let faltam = lista.current.length
    const uma = (): void => {
      if (--faltam <= 0) pronto()
    }
    for (const src of lista.current) {
      const img = new Image()
      img.onload = uma
      img.onerror = uma
      img.src = src
    }
    const relogio = setTimeout(pronto, 2000)
    return () => {
      clearTimeout(relogio)
      pronto()
    }
  }, [handle, chave])
}

/** Amostras do borrao radial por passada (6 x 6 = 36). So no render -- ver Transicionada. */
const TAPS = 6

/**
 * O filtro do borrao: radial (zoom, pela razao `r` entre as escalas) e/ou
 * direcional (pan, gaussiano em x e y).
 *
 * (2.31) EM DOIS FILTROS, um em cada <div> aninhada (`-1` por dentro, `-2` por
 * fora). Num so, cada amostra da segunda passada pede o resultado da primeira, e
 * o Chrome refaz a primeira a cada pedido: 2,1 s por quadro contra 1,3 s.
 */
function FiltroDoBorrao({
  id,
  r,
  sx,
  sy,
  largura,
  altura,
  mapa,
}: {
  id: string
  r: number
  sx: number
  sy: number
  largura: number
  altura: number
  mapa: string
}) {
  // A folga em volta e onde o espelho entra no borrao.
  const folga = 25
  const d = Math.max(largura, altura)
  let passos: React.ReactNode[] = []
  const deDentro = passos
  let ultimo = 'SourceGraphic'
  const radial = Math.abs(Math.log(r)) > 0.004

  const oMapa = (
    <feImage key="mapa" href={mapa} x={0} y={0} width={largura} height={altura} preserveAspectRatio="none" result="mapa" />
  )
  if (radial) {
    passos.push(oMapa)
    /*
     * 36 amostras, de r^-0,5 a r^+0,5 (o rastro centrado no quadro), em duas
     * passadas: a primeira espalha em passos finos, a segunda repete o
     * conjunto em passos 6x maiores. Ampliar por m e deslocar cada ponto u por
     * (1/m - 1)u -- o mapa da `u / d`, entao a escala do deslocamento e
     * d * (1/m - 1).
     */
    const total = TAPS * TAPS - 1
    const passada = (entrada: string, passo: number, nome: string): string => {
      let media = ''
      for (let k = 0; k < TAPS; k++) {
        const expoente = (k * passo) / total - (passo === 1 ? 0 : 0.5)
        const m = Math.pow(r, expoente)
        const escala = d * (1 / m - 1)
        const amostra = `${nome}-${k}`
        passos.push(
          <feDisplacementMap
            key={amostra}
            in={entrada}
            in2="mapa"
            scale={escala}
            xChannelSelector="R"
            yChannelSelector="G"
            result={amostra}
          />,
        )
        if (k === 0) {
          media = amostra
        } else {
          const nova = `${nome}-m${k}`
          passos.push(
            <feComposite
              key={nova}
              in={media}
              in2={amostra}
              operator="arithmetic"
              k1={0}
              k2={k / (k + 1)}
              k3={1 / (k + 1)}
              k4={0}
              result={nova}
            />,
          )
          media = nova
        }
      }
      return media
    }
    // A fina primeiro (sem o deslocamento de meio rastro), depois a grossa
    // centrada -- juntas cobrem r^-0,5 .. r^+0,5 em 36 passos iguais.
    passada(ultimo, 1, 'fina')
    passos = [oMapa]
    ultimo = passada('SourceGraphic', TAPS, 'grossa')
  } else {
    passos = []
  }

  if (sx > 0.3 || sy > 0.3) {
    passos.push(
      <feGaussianBlur key="dir" in={ultimo} stdDeviation={`${sx.toFixed(2)} ${sy.toFixed(2)}`} result="dir" />,
    )
  }

  const filtro = (nome: string, dele: React.ReactNode[]): React.ReactNode => (
    <filter
      id={nome}
      x={`-${folga}%`}
      y={`-${folga}%`}
      width={`${100 + 2 * folga}%`}
      height={`${100 + 2 * folga}%`}
      filterUnits="objectBoundingBox"
      primitiveUnits="userSpaceOnUse"
      colorInterpolationFilters="sRGB"
    >
      {dele}
    </filter>
  )
  return (
    <svg width={0} height={0} style={{ position: 'absolute' }} aria-hidden>
      <defs>
        {radial && filtro(`${id}-1`, deDentro)}
        {filtro(`${id}-2`, passos)}
      </defs>
    </svg>
  )
}

/**
 * O GLITCH: faixas e blocos fora do lugar, e as tres cores separadas -- vermelho
 * para um lado, azul para o outro. Sem clarao nenhum: a tela nao pisca.
 */
function FiltroDoGlitch({ id, mapa, desvio, cores, largura, altura }: { id: string; mapa: string; desvio: number; cores: number; largura: number; altura: number }) {
  return (
    <svg width={0} height={0} style={{ position: 'absolute' }} aria-hidden>
      <defs>
        {/* Em dois, como o borrao: num so, as tres cores refaziam o deslocamento tres vezes. */}
        <filter id={`${id}1`} x="-25%" y="-25%" width="150%" height="150%" filterUnits="objectBoundingBox" primitiveUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
          <feImage href={mapa} x={0} y={0} width={largura} height={altura} preserveAspectRatio="none" result="mapa" />
          <feDisplacementMap in="SourceGraphic" in2="mapa" scale={desvio} xChannelSelector="R" yChannelSelector="G" />
        </filter>
        <filter id={`${id}2`} x="-25%" y="-25%" width="150%" height="150%" filterUnits="objectBoundingBox" primitiveUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
          <feColorMatrix in="SourceGraphic" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="so-r" />
          <feOffset in="so-r" dx={cores} dy={0} result="r" />
          <feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="g" />
          <feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="so-b" />
          <feOffset in="so-b" dx={-cores} dy={0} result="b" />
          <feBlend in="r" in2="g" mode="screen" result="rg" />
          <feBlend in="rg" in2="b" mode="screen" />
        </filter>
      </defs>
    </svg>
  )
}

/** As faixas da cena nova que ja apareceram (ou, na saida do video, as que ainda nao sumiram). */
function mascaraDoGlitch(p: number, some: boolean): string | undefined {
  const paradas: string[] = []
  let todas = true
  for (const f of FAIXAS_DO_GLITCH) {
    const ve = some ? p < f.quando : p >= f.quando
    if (!ve) todas = false
    paradas.push(`${ve ? '#000' : 'transparent'} ${(f.de * 100).toFixed(2)}% ${(f.ate * 100).toFixed(2)}%`)
  }
  return todas ? undefined : `linear-gradient(to bottom, ${paradas.join(', ')})`
}

/** Riscos finos de cor e as linhas da tela, por cima da imagem quebrada. */
function RiscosDoGlitch({ pose, forca, altura }: { pose: number; forca: number; altura: number }) {
  const riscos = [0, 1, 2, 3].map((i) => {
    const n = Math.sin((pose + 1) * 12.9898 + i * 78.233) * 43758.5453
    const r = n - Math.floor(n)
    return { y: r * 100, h: altura * (0.0015 + 0.006 * ((r * 7) % 1)), x: ((r * 13) % 1) * 45, w: 25 + ((r * 29) % 1) * 65, cor: ['#19f0ff', '#ff2a6d', '#ffffff', '#19f0ff'][i]! }
  })
  return (
    <AbsoluteFill style={{ opacity: forca, mixBlendMode: 'screen' }}>
      {riscos.map((x, i) => (
        <div key={i} style={{ position: 'absolute', top: `${x.y}%`, left: `${x.x}%`, width: `${x.w}%`, height: x.h, background: x.cor, opacity: 0.75 }} />
      ))}
      <AbsoluteFill style={{ background: `repeating-linear-gradient(to bottom, rgba(160,220,255,0.10) 0 ${Math.max(1, altura / 640)}px, transparent 0 ${Math.max(3, altura / 210)}px)` }} />
    </AbsoluteFill>
  )
}

/**
 * O PAPEL RASGADO: a cena vira uma folha partida em duas, e as metades vao cada
 * uma para um lado. O miolo branco da beira e uma imagem solta por cima (ver
 * BeirasDoPapel): dentro do filtro, a previa ia a 70 ms por quadro. So o clipe
 * menor que a tela o leva aqui, para o papel ter o tamanho dele.
 */
function FiltroDoPapel({ id, rasgo, dx, dy, escala, largura, altura, beiras }: { id: string; rasgo: Rasgo; dx: number; dy: number; escala: number; largura: number; altura: number; beiras: boolean }) {
  // O rasgo cresce com a folha, em volta do meio do quadro (ver shared/papel.ts).
  const sobraX = (largura * (escala - 1)) / 2
  const sobraY = (altura * (escala - 1)) / 2
  const imagem = (href: string, result: string) => (
    <feImage href={href} x={-sobraX} y={-sobraY} width={largura + 2 * sobraX} height={altura + 2 * sobraY} preserveAspectRatio="none" result={result} />
  )
  return (
    <svg width={0} height={0} style={{ position: 'absolute' }} aria-hidden>
      <defs>
        <filter id={id} x="-8%" y="-8%" width="116%" height="116%" filterUnits="objectBoundingBox" primitiveUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
          {imagem(rasgo.esquerda, 'me')}
          {beiras && imagem(rasgo.beiraEsquerda, 'be')}
          {beiras && imagem(rasgo.beiraDireita, 'bd')}
          <feComposite in="SourceGraphic" in2="me" operator="in" result="ie" />
          <feComposite in="SourceGraphic" in2="me" operator="out" result="id" />
          {beiras && <feComposite in="be" in2="SourceAlpha" operator="in" result="pe" />}
          {beiras && <feComposite in="bd" in2="SourceAlpha" operator="in" result="pd" />}
          {beiras && (
            <feMerge result="esq">
              <feMergeNode in="ie" />
              <feMergeNode in="pe" />
            </feMerge>
          )}
          {beiras && (
            <feMerge result="dir">
              <feMergeNode in="id" />
              <feMergeNode in="pd" />
            </feMerge>
          )}
          <feOffset in={beiras ? 'esq' : 'ie'} dx={-dx} dy={dy} result="e" />
          <feOffset in={beiras ? 'dir' : 'id'} dx={dx} dy={-dy} result="d" />
          <feMerge>
            <feMergeNode in="d" />
            <feMergeNode in="e" />
          </feMerge>
        </filter>
      </defs>
    </svg>
  )
}

/** As duas beiras brancas, andando com as metades. */
function BeirasDoPapel({ rasgo, dx, dy, escala }: { rasgo: Rasgo; dx: number; dy: number; escala: number }) {
  const beira = (src: string, x: number, y: number) => (
    <AbsoluteFill style={{ backgroundImage: `url(${src})`, backgroundSize: '100% 100%', transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${escala.toFixed(5)})` }} />
  )
  return (
    <>
      {beira(rasgo.beiraDireita, dx, -dy)}
      {beira(rasgo.beiraEsquerda, -dx, dy)}
    </>
  )
}

/** "#rrggbb" com alfa. */
function rgba(hex: string, a: number): string {
  const n = Number.parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a.toFixed(3)})`
}

/**
 * A luz por cima da cena: dois focos quentes atravessando o quadro e, no pico,
 * o quadro inteiro tomado pela cor -- o "estouro".
 */
function Luz({ cor, forca, fase }: { cor: string; forca: number; fase: number }) {
  if (forca <= 0.002) return null
  const x1 = 15 + 70 * fase
  const x2 = 85 - 55 * fase
  return (
    <AbsoluteFill
      style={{
        mixBlendMode: 'screen',
        opacity: Math.min(1, forca),
        background: [
          `radial-gradient(ellipse 70% 45% at ${x1}% 28%, ${rgba(cor, 1)} 0%, ${rgba(cor, 0)} 70%)`,
          `radial-gradient(ellipse 60% 50% at ${x2}% 78%, ${rgba(cor, 0.85)} 0%, ${rgba(cor, 0)} 65%)`,
          `linear-gradient(${rgba(cor, Math.min(1, forca) ** 1.4)}, ${rgba(cor, Math.min(1, forca) ** 1.4)})`,
        ].join(', '),
      }}
    />
  )
}

/**
 * A cena em espelho nas bordas que ficariam descobertas.
 *
 * NA PREVIA, quatro reflexos do CSS um dentro do outro: a arvore e sempre a
 * mesma -- so o estilo liga e desliga --, entao o <video> nunca e remontado.
 *
 * NO MP4 (2.31), copias viradas da cena, so as que aparecem. Os quatro
 * reflexos encaixados eram o que travava o PC: com o borrao por cima, o Chrome
 * refazia a cena dezenas de vezes e UM quadro passava de 8 GB; com as copias,
 * o mesmo quadro usa 1,3 GB. La remontar nao faz mal: o quadro espera o clipe.
 */
function Espelho({ ativo, vizinhas, children }: { ativo: boolean; vizinhas: Vizinhas; children: React.ReactNode }) {
  if (getRemotionEnvironment().isRendering) {
    const { x, y } = ativo ? vizinhas : SEM_VIZINHAS
    return (
      <>
        {y.flatMap((j) =>
          x.map((i) => (
            <div
              key={`${i} ${j}`}
              style={{
                position: 'absolute',
                inset: 0,
                overflow: ativo ? 'hidden' : undefined,
                transform: i !== 0 || j !== 0 ? `translate(${i * 100}%, ${j * 100}%) scale(${i ? -1 : 1}, ${j ? -1 : 1})` : undefined,
              }}
            >
              {children}
            </div>
          )),
        )}
      </>
    )
  }
  const camada = (reflexo: string, filho: React.ReactNode) => (
    <div style={{ position: 'absolute', inset: 0, WebkitBoxReflect: ativo ? reflexo : undefined }}>{filho}</div>
  )
  return camada('above', camada('below', camada('left', camada('right', children))))
}

/**
 * Uma cena com as transicoes das duas pontas. `entrada` cobre os primeiros
 * quadros dela, `saida` os ultimos. O quadro conta do comeco da cena (vive
 * dentro da <Sequence> dela).
 */
export function Transicionada({
  entrada,
  saida,
  duracao,
  semEspelho = false,
  area = null,
  children,
}: {
  entrada: Ponta | null
  saida: Ponta | null
  duracao: number
  /**
   * Sem bordas espelhadas: num clipe da faixa de video (uma seta, um .mov com
   * fundo vazado) o espelho criaria COPIAS dele em volta. La o que aparece em
   * volta e a cena de baixo, que e o certo.
   */
  semEspelho?: boolean
  /** (15/12) Que fracao da tela isto ocupa, quando o rosto divide com a cena. null = toda. */
  area?: { w: number; h: number } | null
  children: React.ReactNode
}) {
  const frame = useCurrentFrame()
  const tela = useVideoConfig()
  const width = Math.round(tela.width * (area?.w ?? 1))
  const height = Math.round(tela.height * (area?.h ?? 1))
  const id = `trans-${useId().replace(/[^a-zA-Z0-9]/g, '')}`

  let ponta: Ponta | null = null
  let lado: Lado = 'entra'
  let p = 0
  if (entrada && entrada.frames > 0 && frame < entrada.frames) {
    ponta = entrada
    lado = 'entra'
    p = frame / entrada.frames
  } else if (saida && saida.frames > 0 && frame >= duracao - saida.frames) {
    ponta = saida
    lado = 'sai'
    p = (frame - (duracao - saida.frames)) / saida.frames
  }

  // O mapa e preparado se ALGUMA ponta for zoom: no render o quadro espera por ele.
  const precisaMapa =
    entrada?.tipo === 'zoom-in' || entrada?.tipo === 'zoom-out' || saida?.tipo === 'zoom-in' || saida?.tipo === 'zoom-out'
  const mapa = precisaMapa ? mapaDoZoom(width, height) : null
  const temGlitch = entrada?.tipo === 'glitch' || saida?.tipo === 'glitch'
  // So quem rasga desenha o papel: a cena que sai, ou uma ponta do video (que nao tem vizinha).
  const temPapel = saida?.tipo === 'papel' || (entrada?.tipo === 'papel' && entrada.borda)
  const rasgo = temPapel ? rasgoDoPapel(width, height) : null
  const poses = temGlitch ? Array.from({ length: POSES_DO_GLITCH }, (_, i) => mapaDoGlitch(i, width > height)) : []
  useMapasProntos([...(mapa ? [mapa] : []), ...poses, ...(rasgo ? [rasgo.esquerda, rasgo.beiraEsquerda, rasgo.beiraDireita, ...rasgo.fendas] : [])])

  const pose = ponta ? poseDa(ponta, lado, p) : NEUTRA

  /*
   * O RASTRO: a pose meio obturador adiante. `borrao` 1 = obturador aberto o
   * quadro inteiro (360 graus) -- o maximo que uma camera de verdade faria.
   */
  let r = 1
  let sx = 0
  let sy = 0
  if (ponta && ponta.borrao > 0) {
    const dp = (ponta.borrao * 0.9) / ponta.frames
    const adiante = poseDa(ponta, lado, Math.min(p + dp, 1))
    r = adiante.s / pose.s
    // Gaussiano de um rastro de comprimento L: sigma ~ 0,3 L.
    sx = Math.abs(((adiante.x - pose.x) / 100) * width) * 0.3
    sy = Math.abs(((adiante.y - pose.y) / 100) * height) * 0.3
  }
  /*
   * NO PREVIEW, SEM O RADIAL. Medido tocando: 160 a 390ms por quadro nas
   * emendas de zoom com as 36 amostras, e ainda 60 a 120ms com 9 -- o play
   * engasgava ali. Ao vivo o rastro vira um desfoque comum (da GPU, de graca)
   * do tamanho que o radial teria na borda; o MP4 sai com o radial de verdade.
   */
  const aoVivo = !getRemotionEnvironment().isRendering
  const zoomando = mapa !== null && Math.abs(Math.log(r)) > 0.004
  const radial = zoomando && !aoVivo
  const comFiltro = radial || sx > 0.3 || sy > 0.3

  // Bordas espelhadas sempre que o quadro pode ficar descoberto.
  const espelhar = !semEspelho && ponta !== null && (pose.s < 0.999 || Math.abs(pose.x) > 0.01 || Math.abs(pose.y) > 0.01 || comFiltro || ponta.tipo === 'glitch')

  // Por dentro do resto, cada um na propria camada (ver FiltroDoBorrao).
  const porDentro: (string | undefined)[] = [undefined, undefined, undefined]
  if (radial) porDentro[0] = `url(#${id}-1)`
  if (comFiltro) porDentro[1] = `url(#${id}-2)`
  const filtros: string[] = []
  if (zoomando && aoVivo) {
    const borda = (Math.max(width, height) / 2) * Math.abs(1 - 1 / r) * 0.16
    if (borda > 0.5) filtros.push(`blur(${Math.min(borda, 12).toFixed(1)}px)`)
  }

  // O GLITCH: mais forte no meio, uma pose nova a cada dois quadros.
  const glitch = ponta?.tipo === 'glitch' ? ponta : null
  const pGlitch = glitch ? deDoisEmDois(p, glitch.frames) + 1 / glitch.frames : 0
  const poseDoGlitch = glitch ? Math.floor((pGlitch * glitch.frames) / 2) % POSES_DO_GLITCH : 0
  const forcaDoGlitch = glitch ? Math.sin(Math.PI * limita(pGlitch)) ** 0.7 * (0.35 + 0.65 * glitch.intensidade) : 0
  if (glitch) {
    // O desfoque da previa vem antes do glitch, como sempre: sobe junto para a camada de dentro.
    porDentro[2] = [...filtros.splice(0), `url(#${id}-g1)`].join(' ')
    filtros.push(`url(#${id}-g2)`)
  }

  // Ate onde o rastro (e o glitch) busca imagem fora do quadro: 3 sigmas do borrao, e o maior deslocamento.
  const buscaDoGlitch = glitch ? Math.min(width, height) * 0.24 : 0
  const vizinhas = espelhar ? vizinhasDaPose(pose, radial ? r : 1, (3 * sx + buscaDoGlitch) / width, (3 * sy + buscaDoGlitch) / height) : SEM_VIZINHAS

  // O PAPEL: quem rasga e a cena que sai. Na entrada do video, as metades FECHAM.
  const papel = rasgo && ponta?.tipo === 'papel' && (lado === 'sai' || ponta.borda) ? ponta : null
  const pPapel = papel ? deDoisEmDois(lado === 'sai' ? p : 1 - p, papel.frames) : 0
  const abriu = papel !== null && pPapel >= PAPEL_ABRE
  if (abriu) filtros.push(`url(#${id}-p)`)
  const folha = folhaDoPapel(papel ? aberturaDoPapel(pPapel) : 0)
  const escala = pose.s * folha.escala
  const etapaDaFenda = papel && !abriu && pPapel > 0 ? Math.min(ETAPAS_DA_FENDA - 1, Math.floor((pPapel / PAPEL_ABRE) * ETAPAS_DA_FENDA)) : -1
  if (pose.brilho < 0.999) filtros.push(`brightness(${pose.brilho.toFixed(3)})`)
  if (pose.brilho > 1.001) {
    filtros.push(`brightness(${pose.brilho.toFixed(3)})`)
    // Um brilho que estoura tambem desbota e espalha um pouco.
    filtros.push(`saturate(${(1 - 0.25 * Math.min(1, pose.brilho - 1)).toFixed(3)})`)
    if (ponta) filtros.push(`blur(${(10 * ponta.intensidade * pose.luz).toFixed(2)}px)`)
  }

  return (
    <AbsoluteFill
      style={{
        opacity: pose.o,
        isolation: 'isolate',
        // As faixas da cena nova que ja viraram, por cima da velha.
        maskImage: glitch && (lado === 'entra' || glitch.borda) ? mascaraDoGlitch(pGlitch, lado === 'sai') : undefined,
      }}
    >
      {glitch && (
        <FiltroDoGlitch
          id={`${id}-g`}
          mapa={poses[poseDoGlitch] ?? ''}
          desvio={Math.min(width, height) * 0.42 * forcaDoGlitch}
          cores={Math.min(width, height) * 0.022 * forcaDoGlitch * (poseDoGlitch % 2 === 0 ? 1 : -1)}
          largura={width}
          altura={height}
        />
      )}
      {abriu && rasgo && (
        <FiltroDoPapel
          id={`${id}-p`}
          rasgo={rasgo}
          dx={width * folha.x}
          dy={height * folha.y}
          escala={folha.escala}
          largura={width}
          altura={height}
          beiras={semEspelho}
        />
      )}
      {comFiltro && (
        <FiltroDoBorrao
          id={id}
          r={radial ? r : 1}
          sx={sx}
          sy={sy}
          largura={width}
          altura={height}
          mapa={mapa ?? ''}
        />
      )}
      <AbsoluteFill style={{ filter: filtros.length > 0 ? filtros.join(' ') : undefined }}>
        <AbsoluteFill style={{ filter: porDentro[2] }}>
          <AbsoluteFill style={{ filter: porDentro[1] }}>
            <AbsoluteFill style={{ filter: porDentro[0] }}>
              <AbsoluteFill
                style={{
                  transform:
                    escala !== 1 || pose.x !== 0 || pose.y !== 0
                      ? `translate(${pose.x.toFixed(3)}%, ${pose.y.toFixed(3)}%) scale(${escala.toFixed(5)})`
                      : undefined,
                  transformOrigin: 'center center',
                }}
              >
                <Espelho ativo={espelhar} vizinhas={vizinhas}>
                  {children}
                </Espelho>
              </AbsoluteFill>
            </AbsoluteFill>
          </AbsoluteFill>
        </AbsoluteFill>
      </AbsoluteFill>
      {etapaDaFenda >= 0 && rasgo && (
        <AbsoluteFill style={{ backgroundImage: `url(${rasgo.fendas[etapaDaFenda]})`, backgroundSize: '100% 100%' }} />
      )}
      {abriu && rasgo && !semEspelho && <BeirasDoPapel rasgo={rasgo} dx={width * folha.x} dy={height * folha.y} escala={folha.escala} />}
      {glitch && !semEspelho && <RiscosDoGlitch pose={poseDoGlitch} forca={forcaDoGlitch} altura={height} />}
      {ponta?.tipo === 'light' && <Luz cor={ponta.cor} forca={pose.luz} fase={p} />}
    </AbsoluteFill>
  )
}
