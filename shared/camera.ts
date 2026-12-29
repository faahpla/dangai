import type { CameraFrame, CameraKey, SceneEffect } from './contract'

/**
 * A geometria da camera livre, num lugar so.
 *
 * O preview desenha um retangulo, o render aplica um transform, e os dois
 * PRECISAM concordar -- se divergirem, o retangulo mente sobre o video e o
 * usuario enquadra no escuro. Ja aconteceu, e por isso a conta mora aqui e nao
 * em cada ponta.
 *
 * O SISTEMA DE COORDENADAS e o do arquivo de origem, sempre: fracoes de 0 a 1
 * sobre a largura e a altura da fonte, com `x`/`y` medindo o afastamento do
 * centro em porcento. Ate a v1.27 a camera enxergava apenas o recorte 9:16 que
 * a importacao gera, e nao havia como chegar nos dois tercos laterais de um
 * clipe 16:9 -- um personagem na ponta direita simplesmente nao existia no
 * arquivo que o render consumia. Passando o ORIGINAL e o aspecto dele, a mesma
 * conta cobre o quadro inteiro.
 *
 * Uma fonte que ja e 9:16 tem aspecto igual ao do quadro, e ai tudo abaixo
 * degenera exatamente no que o app sempre fez -- e o motivo de nao existirem
 * dois caminhos.
 */

/*
 * O ASPECTO DO QUADRO VEM DE FORA.
 *
 * Era uma constante daqui, o que embutia 9:16 em toda esta geometria -- e com o
 * formato horizontal isso passou a ser uma mentira silenciosa: a conta
 * continuaria correta e apontaria para o lugar errado. Recebendo o numero, o
 * mesmo arquivo serve aos dois formatos e quem chama e obrigado a dizer qual e.
 */
function preso(valor: number, minimo: number, maximo: number): number {
  return Math.min(Math.max(valor, minimo), maximo)
}

/**
 * Quanto da fonte cabe no quadro com `object-fit: cover`, antes do zoom.
 *
 * Cover amplia ate cobrir e joga fora o resto: numa fonte mais LARGA que o
 * quadro sobra largura (um 16:9 mostra 31,6% dela), e numa mais ALTA sobra
 * altura. O que sobra e exatamente a folga por onde a camera pode passear.
 */
export function coberturaDaFonte(
  aspectoDaFonte: number,
  aspectoDoQuadro: number,
): { largura: number; altura: number } {
  const q = Number.isFinite(aspectoDoQuadro) && aspectoDoQuadro > 0 ? aspectoDoQuadro : 1
  const a = Number.isFinite(aspectoDaFonte) && aspectoDaFonte > 0 ? aspectoDaFonte : q
  return {
    largura: a > q ? q / a : 1,
    altura: a < q ? a / q : 1,
  }
}

/**
 * De que arquivo esta camera parte, e com que aspecto.
 *
 * Uma decisao so, consultada pelo plano E pela tela de enquadrar -- se as duas
 * escolhessem por conta propria, o retangulo passaria a apontar para um arquivo
 * diferente do que o render abre, que e a forma mais silenciosa de errar isto.
 *
 * Camera antiga (`source` falso) fica no recorte 9:16 onde foi desenhada: o
 * numero guardado vale naquele quadro, e passar o original por baixo dela
 * mudaria o enquadramento de um video ja pronto sem ninguem pedir.
 */
export function fonteDaCamera(
  image: { url: string; urlSource?: string | null; width: number; height: number },
  camera: { source?: boolean } | null | undefined,
  aspectoDoQuadro: number,
): { url: string; aspecto: number } {
  const noOriginal = camera?.source === true && !!image.urlSource && image.height > 0
  return noOriginal
    ? { url: image.urlSource!, aspecto: image.width / image.height }
    : { url: image.url, aspecto: aspectoDoQuadro }
}

/**
 * O retangulo que a camera ve, em fracoes da FONTE.
 *
 * E o que o preview desenha por cima da midia. `x` positivo mostra o que esta
 * a esquerda: o numero guardado desloca a IMAGEM, e nao a janela -- convencao
 * que vem do transform e que nao pode mudar sem mexer em projeto salvo.
 */
export function janelaDaCamera(
  frame: CameraFrame,
  aspectoDaFonte: number,
  aspectoDoQuadro: number,
): { left: number; top: number; width: number; height: number } {
  const cobertura = coberturaDaFonte(aspectoDaFonte, aspectoDoQuadro)
  const width = cobertura.largura / frame.scale
  const height = cobertura.altura / frame.scale
  return {
    left: 0.5 - frame.x / 100 - width / 2,
    top: 0.5 - frame.y / 100 - height / 2,
    width,
    height,
  }
}

/**
 * O quanto a camera pode sair do centro sem deixar entrar borda preta.
 *
 * Numa fonte 9:16 com escala 1 nao ha folga nenhuma, e o limite e zero -- foi
 * sempre assim. Numa 16:9 a mesma escala 1 ja da 34% para cada lado, que e o
 * caminho de um personagem na ponta esquerda ate um na ponta direita.
 */
export function folgaDaCamera(
  scale: number,
  aspectoDaFonte: number,
  aspectoDoQuadro: number,
): { x: number; y: number } {
  const cobertura = coberturaDaFonte(aspectoDaFonte, aspectoDoQuadro)
  return {
    x: 50 * (1 - cobertura.largura / scale),
    y: 50 * (1 - cobertura.altura / scale),
  }
}

/**
 * O enquadramento que poe ESTE ponto da fonte no meio do quadro.
 *
 * A escala vem de fora e nao e escolhida aqui: ela e a aproximacao que o
 * usuario ja decidiu, e mexer nela ao seguir um rosto mudaria duas coisas
 * quando ele pediu uma.
 *
 * O resultado passa pela folga, entao um rosto encostado na borda nao arrasta a
 * janela para fora da fonte -- ela para no limite, com o rosto tao perto do
 * centro quanto aquele zoom permite.
 */
export function enquadrar(
  centroX: number,
  centroY: number,
  scale: number,
  aspectoDaFonte: number,
  aspectoDoQuadro: number,
): CameraFrame {
  return naFolga(
    { scale, x: (0.5 - centroX) * 100, y: (0.5 - centroY) * 100 },
    aspectoDaFonte,
    aspectoDoQuadro,
  )
}

/** Reaperta um enquadramento na folga da propria escala. */
export function naFolga(
  frame: CameraFrame,
  aspectoDaFonte: number,
  aspectoDoQuadro: number,
): CameraFrame {
  const folga = folgaDaCamera(frame.scale, aspectoDaFonte, aspectoDoQuadro)
  return {
    scale: frame.scale,
    x: preso(frame.x, -folga.x, folga.x),
    y: preso(frame.y, -folga.y, folga.y),
  }
}

/** A camera livre a partir de onde o ASSUNTO esta (cx/cy da fonte): presa na folga, sem tarja. */
export function cameraDosPontos(
  pontos: readonly { t: number; cx: number; cy?: number; zoom?: number }[],
  aspectoDaFonte: number,
  aspectoDoQuadro: number,
): { camera: { from: CameraFrame; to: CameraFrame; source: true; keys: (CameraFrame & { t: number })[] }; presos: number } {
  if (!pontos.length) throw new Error('A camera livre precisa de pelo menos 1 ponto ({t, cx}).')
  let presos = 0
  const frame = (q: { cx: number; cy?: number; zoom?: number }): CameraFrame => {
    const pedido = { scale: preso(q.zoom ?? 1, 1, 3), x: (0.5 - preso(q.cx, 0, 1)) * 100, y: (0.5 - preso(q.cy ?? 0.5, 0, 1)) * 100 }
    const f = naFolga(pedido, aspectoDaFonte, aspectoDoQuadro)
    if (Math.abs(f.x - pedido.x) > 0.5 || Math.abs(f.y - pedido.y) > 0.5) presos++
    return { scale: Math.round(f.scale * 1000) / 1000, x: Math.round(f.x * 100) / 100, y: Math.round(f.y * 100) / 100 }
  }
  const ord = [...pontos].sort((a, b) => a.t - b.t)
  const de = ord.find((q) => q.t <= 0.001) ?? ord[0]!
  const ate = [...ord].reverse().find((q) => q.t >= 0.999) ?? ord[ord.length - 1]!
  const meio = ord.filter((q) => q !== de && q !== ate && q.t > 0.001 && q.t < 0.999)
  return {
    camera: { from: frame(de), to: frame(ate), source: true, keys: meio.map((q) => ({ t: Math.round(q.t * 1000) / 1000, ...frame(q) })) },
    presos,
  }
}

/**
 * O CSS que poe esse retangulo na tela.
 *
 * Duas pecas, porque uma so nao alcanca:
 *
 *  - `object-position` escolhe QUE PEDACO da fonte o cover mantem. E a unica
 *    peca que chega na largura descartada de um 16:9 -- o transform sozinho
 *    move um quadro que ja foi cortado no centro, e por isso a camera antiga
 *    esbarrava numa parede invisivel;
 *  - `transform: scale(...) translate(...)` aproxima e acerta o que sobrou. O
 *    object-position so alcanca ate a borda da fonte; passado esse ponto, com
 *    zoom a janela cabe mais para o canto do que ele sabe expressar, e o
 *    translate cobre a diferenca.
 *
 * Numa fonte 9:16 o object-position nao tem folga para mexer, cai em 50% 50% e
 * o transform vira `scale(s) translate(x%, y%)` -- exatamente o que o app
 * sempre gerou.
 */
export function estiloDaCamera(
  frame: CameraFrame,
  aspectoDaFonte: number,
  aspectoDoQuadro: number,
): { objectPosition: string; transform: string } {
  const cobertura = coberturaDaFonte(aspectoDaFonte, aspectoDoQuadro)

  // O centro que se quer ver, em fracoes da fonte.
  const cx = 0.5 - frame.x / 100
  const cy = 0.5 - frame.y / 100

  // Onde o object-position consegue por o centro, antes do zoom.
  const px =
    cobertura.largura < 1
      ? preso((cx - cobertura.largura / 2) / (1 - cobertura.largura), 0, 1)
      : 0.5
  const py =
    cobertura.altura < 1
      ? preso((cy - cobertura.altura / 2) / (1 - cobertura.altura), 0, 1)
      : 0.5

  const centroX = cobertura.largura < 1 ? px * (1 - cobertura.largura) + cobertura.largura / 2 : 0.5
  const centroY = cobertura.altura < 1 ? py * (1 - cobertura.altura) + cobertura.altura / 2 : 0.5

  /*
   * O que faltou vai no translate.
   *
   * Ele desloca a imagem em porcento da CAIXA, e a caixa mostra `cobertura` da
   * fonte -- dividir por ela e o que traduz de "fracao da fonte" para "porcento
   * da caixa". Sinal trocado porque mover a imagem para um lado e mover a
   * janela para o outro.
   */
  const tx = (-(cx - centroX) / cobertura.largura) * 100
  const ty = (-(cy - centroY) / cobertura.altura) * 100

  /*
   * Cinco casas, e nao tres.
   *
   * O object-position e lido sobre a SOBRA da fonte, entao o arredondamento
   * dele e amplificado: em tres casas o retangulo do preview e o quadro do
   * render divergiam 1,6e-6 da fonte. E invisivel na tela, mas e uma divergencia
   * de verdade entre as duas pontas -- e a unica forma de garantir que elas
   * concordam e nao deixar nenhuma folga entre as contas.
   */
  return {
    objectPosition: `${(px * 100).toFixed(5)}% ${(py * 100).toFixed(5)}%`,
    transform: `scale(${frame.scale}) translate(${tx.toFixed(5)}%, ${ty.toFixed(5)}%)`,
  }
}

/** O caminho da camera: as duas pontas mais as chaves do meio, em ordem. */
export interface CaminhoDaCamera {
  from: CameraFrame
  to: CameraFrame
  keys?: readonly CameraKey[]
}

/**
 * O enquadramento em UM ponto do caminho, com `progresso` de 0 a 1.
 *
 * O progresso ja vem com o ritmo do bloco aplicado -- a curva continua mandando
 * em QUANDO o movimento acontece, e o caminho manda em POR ONDE. Separar os dois
 * e o que deixa rastrear um personagem e ainda escolher se a camera desacelera
 * no fim.
 *
 * Sem chaves no meio isto e exatamente a reta de sempre, e projeto salvo antes
 * do rastreador existir sai daqui igual ao que saia antes.
 */
export function amostrarCamera(caminho: CaminhoDaCamera, progresso: number): CameraFrame {
  const meio = (caminho.keys ?? [])
    .filter((k) => k.t > 0 && k.t < 1)
    .slice()
    .sort((a, b) => a.t - b.t)

  if (meio.length === 0) return entre(caminho.from, caminho.to, progresso)

  const pontos: CameraKey[] = [
    { t: 0, ...caminho.from },
    ...meio,
    { t: 1, ...caminho.to },
  ]

  const p = preso(progresso, 0, 1)
  for (let i = 1; i < pontos.length; i++) {
    const b = pontos[i]!
    if (p > b.t && i < pontos.length - 1) continue
    const a = pontos[i - 1]!
    // Chaves empatadas no mesmo `t` nao dividem por zero: vale a de tras.
    const vao = b.t - a.t
    return entre(a, b, vao <= 0 ? 1 : (p - a.t) / vao)
  }
  return caminho.to
}

function entre(a: CameraFrame, b: CameraFrame, k: number): CameraFrame {
  return {
    scale: a.scale + (b.scale - a.scale) * k,
    x: a.x + (b.x - a.x) * k,
    y: a.y + (b.y - a.y) * k,
  }
}

/**
 * Transforma uma perseguicao em chaves de camera.
 *
 * Tres coisas acontecem aqui, e nenhuma e cosmetica:
 *
 *  - SUAVIZA. O comentario que a importacao ja carregava desde a deteccao de
 *    rosto vale em dobro aqui: "seguir o rosto quadro a quadro faria a imagem
 *    deslizar sozinha, que e pior que um recorte fixo levemente errado". A
 *    medida do fluxo optico treme alguns pixels por quadro mesmo quando acerta,
 *    e tremor e o que faz enquadramento automatico parecer defeito;
 *  - RAREIA. Doze chaves por segundo descreveriam o mesmo caminho que uma a
 *    cada tres quadros, custando quatro vezes mais no arquivo do projeto e
 *    deixando a lista impossivel de ajustar na mao depois;
 *  - MANTEM A ESCALA que o usuario escolheu, interpolada entre as duas pontas.
 *    Ele pediu para seguir alguem, nao para aproximar -- e um zoom que ele tenha
 *    desenhado continua acontecendo por cima do caminho.
 */
export function chavesDoCaminho(
  pontos: readonly { t: number; centroX: number; centroY: number }[],
  de: CameraFrame,
  ate: CameraFrame,
  aspectoDaFonte: number,
  aspectoDoQuadro: number,
  maximoDeChaves = 10,
): { from: CameraFrame; to: CameraFrame; keys: CameraKey[] } | null {
  if (pontos.length < 2) return null

  const suaves = suavizar(pontos)
  const escolhidos = rarear(suaves, maximoDeChaves + 2)

  const primeiro = escolhidos[0]!
  const ultimo = escolhidos.at(-1)!
  const naEscala = (t: number): number => de.scale + (ate.scale - de.scale) * preso(t, 0, 1)

  const keys: CameraKey[] = []
  for (const p of escolhidos.slice(1, -1)) {
    const frame = enquadrar(p.centroX, p.centroY, naEscala(p.t), aspectoDaFonte, aspectoDoQuadro)
    keys.push({ t: p.t, ...frame })
  }

  /*
   * A perseguicao pode ter parado antes do fim do bloco.
   *
   * Ali entra uma chave na posicao onde ela parou: dessa chave ate a ponta final
   * a camera SEGURA aquele enquadramento, em vez de escorregar em linha reta
   * para um lugar que ninguem mediu.
   */
  if (ultimo.t < 0.999) {
    const frame = enquadrar(ultimo.centroX, ultimo.centroY, naEscala(ultimo.t), aspectoDaFonte, aspectoDoQuadro)
    keys.push({ t: ultimo.t, ...frame })
  }

  return {
    from: enquadrar(primeiro.centroX, primeiro.centroY, de.scale, aspectoDaFonte, aspectoDoQuadro),
    to: enquadrar(ultimo.centroX, ultimo.centroY, ate.scale, aspectoDaFonte, aspectoDoQuadro),
    keys,
  }
}

/** Media movel de tres. Tira o tremor sem atrasar o caminho como uma media longa faria. */
function suavizar<T extends { t: number; centroX: number; centroY: number }>(
  pontos: readonly T[],
): { t: number; centroX: number; centroY: number }[] {
  return pontos.map((p, i) => {
    const a = pontos[Math.max(i - 1, 0)]!
    const b = pontos[Math.min(i + 1, pontos.length - 1)]!
    return {
      t: p.t,
      centroX: (a.centroX + p.centroX + b.centroX) / 3,
      centroY: (a.centroY + p.centroY + b.centroY) / 3,
    }
  })
}

/** Reduz a lista a no maximo `quantos`, sempre guardando a primeira e a ultima. */
function rarear<T>(pontos: readonly T[], quantos: number): T[] {
  if (pontos.length <= quantos) return pontos.slice()
  const passo = (pontos.length - 1) / (quantos - 1)
  const saida: T[] = []
  for (let i = 0; i < quantos; i++) saida.push(pontos[Math.round(i * passo)]!)
  return saida
}

/**
 * Quanto da janela o rastreador realmente persegue.
 *
 * MEDIDO contra o detector de rosto em seis clipes reais, comparando onde o
 * rastreador terminou com onde o rosto estava de verdade (erro em fracao do
 * quadro, menor e melhor):
 *
 *   janela inteira      0.124      2 de 6 clipes acima de 0.10
 *   quadrado central    0.067      2
 *   metade dele         0.034      1      <- daqui
 *   35% dele            0.043      0
 *   25% dele            0.040      0
 *
 * Metade tem a menor media, e abaixo disso o alvo comeca a escapar: num dos
 * clipes o erro sobe de 0.003 para 0.064 entre 50% e 25%, porque a caixa fica
 * pequena demais para conter o personagem.
 */
export const ALVO_DO_RASTREIO = 0.5

/**
 * O que o rastreador persegue dentro de um enquadramento.
 *
 * A janela da camera e um ENQUADRAMENTO, nao um alvo: ela e uma tira 9:16 alta
 * e estreita, e dentro dela cabe o personagem MAIS o cenario em volta. O fluxo
 * optico devolve a mediana do que se move ali dentro, e num plano de acao o
 * cenario costuma ter mais textura que o rosto -- entao a mediana segue o
 * fundo. Era isso que fazia o rastreio "nao seguir o rosto" mesmo com todos os
 * pontos sobrevivendo.
 *
 * O alvo e um QUADRADO no centro da janela, e quadrado em pixel: as fracoes
 * saem diferentes por eixo porque a fonte nao e quadrada. Quem enquadra poe o
 * que importa no meio, entao o centro e a melhor aposta sobre qual e o alvo --
 * e e por isso que a tela precisa dizer que o que ele segue e o CENTRO do
 * retangulo.
 */
export function alvoDoRastreio(
  janela: { left: number; top: number; width: number; height: number },
  larguraDaFonte: number,
  alturaDaFonte: number,
): { x: number; y: number; width: number; height: number } {
  /*
   * Sem medida da fonte, devolve a janela inteira.
   *
   * O quadrado so e quadrado em PIXEL, entao ele depende das dimensoes reais.
   * Com elas ausentes a conta vira NaN, e um NaN aqui nao estoura: ele desce
   * ate o rastreador, que nao acha ponto nenhum e devolve "nao rastreou" -- uma
   * falha que parece do algoritmo e nao do dado. Rastrear a janela inteira e
   * pior que o quadrado, mas e muito melhor que uma recusa inexplicavel.
   */
  if (!(larguraDaFonte > 0) || !(alturaDaFonte > 0)) {
    return { x: janela.left, y: janela.top, width: janela.width, height: janela.height }
  }

  const ladoPx =
    Math.min(janela.width * larguraDaFonte, janela.height * alturaDaFonte) * ALVO_DO_RASTREIO
  const w = ladoPx / larguraDaFonte
  const h = ladoPx / alturaDaFonte
  return {
    x: janela.left + janela.width / 2 - w / 2,
    y: janela.top + janela.height / 2 - h / 2,
    width: w,
    height: h,
  }
}

/** O movimento pronto do bloco (Ken Burns) num ponto do ritmo dele: escala, e deslocamento em % da propria imagem. */
export interface Motion {
  scale: number
  x: number
  y: number
}

export function motionFor(
  effect: Exclude<SceneEffect, 'nenhum'>,
  intensity: number,
  t: number,
): Motion {
  // Deslocamento em % da propria imagem. A margem que a escala extra cria e
  // (scale-1)/2 de cada lado; ficar abaixo disso garante que a borda nao entra.
  const travel = (intensity / 2) * 100 * 0.8

  switch (effect) {
    case 'zoom-in':
      return { scale: 1 + intensity * t, x: 0, y: 0 }
    case 'zoom-out':
      return { scale: 1 + intensity * (1 - t), x: 0, y: 0 }
    case 'pan-left':
      return { scale: 1 + intensity, x: -travel + travel * 2 * (1 - t), y: 0 }
    case 'pan-right':
      return { scale: 1 + intensity, x: travel - travel * 2 * (1 - t), y: 0 }
    case 'pan-up':
      return { scale: 1 + intensity, x: 0, y: -travel + travel * 2 * (1 - t) }
    case 'pan-down':
      return { scale: 1 + intensity, x: 0, y: travel - travel * 2 * (1 - t) }
  }
}
