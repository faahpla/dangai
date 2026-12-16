import { continueRender, delayRender } from 'remotion'
import komikaAxis from '../../assets/fonts/KomikaAxis.ttf'
import interNormal from '@fontsource-variable/inter/files/inter-latin-opsz-normal.woff2'
import interExt from '@fontsource-variable/inter/files/inter-latin-ext-opsz-normal.woff2'
import interItalica from '@fontsource-variable/inter/files/inter-latin-opsz-italic.woff2'

/**
 * A fonte das legendas, carregada do arquivo que vai junto no bundle.
 *
 * Nao da para depender da fonte instalada no sistema: o render roda num Chrome
 * headless proprio, que nao enxerga as fontes do Windows. O arquivo entra no
 * bundle do Remotion e no do Vite pelo mesmo import, entao preview e render
 * carregam exatamente a mesma fonte.
 */
export const CAPTION_FONT_FAMILY = 'Komika Axis'

/** Com o fallback junto, para quem for aplicar em CSS. */
export const CAPTION_FONT_STACK = `"${CAPTION_FONT_FAMILY}", "Inter Variable", Inter, sans-serif`

const handle = delayRender('Carregando a fonte das legendas')

const face = new FontFace(CAPTION_FONT_FAMILY, `url(${komikaAxis}) format("truetype")`)

void face
  .load()
  .then((loaded) => {
    document.fonts.add(loaded)
  })
  .catch(() => {
    // Fonte quebrada nao pode derrubar um render de 70 segundos. Sem ela o
    // texto sai em Inter -- feio para o padrao do canal, mas entregue.
    console.warn('Komika Axis nao carregou; as legendas saem na fonte reserva.')
  })
  .finally(() => {
    continueRender(handle)
  })

/**
 * Carrega uma fonte que o usuario largou na pasta, servida pelo 127.0.0.1.
 *
 * Segura o render enquanto carrega, como a embutida: sem o delayRender, os
 * primeiros frames sairiam na fonte reserva e o video comecaria com a legenda
 * errada por meio segundo.
 *
 * Guarda quem ja foi pedida porque cada frame do render monta o componente de
 * novo -- sem isso seriam centenas de FontFace para o mesmo arquivo.
 */
const carregadas = new Set<string>()

export function carregarFonte(family: string, url: string): void {
  const chave = `${family}|${url}`
  if (carregadas.has(chave)) return
  carregadas.add(chave)

  const espera = delayRender(`Carregando a fonte ${family}`)
  const face = new FontFace(family, `url(${url})`)
  void face
    .load()
    .then((loaded) => {
      document.fonts.add(loaded)
    })
    .catch(() => {
      // Arquivo apagado ou corrompido nao pode derrubar um render inteiro: cai
      // na fonte embutida, que e o padrao de qualquer forma.
      console.warn(`${family} nao carregou; as legendas saem na fonte de sempre.`)
    })
    .finally(() => {
      continueRender(espera)
    })
}

/**
 * (2.24) A LETRA DAS CENAS DE MOTION: a Inter com o desenho de titulo (o eixo
 * "opsz": em corpo grande ela fecha e afina sozinha). So carrega quando um
 * motion aparece -- video sem motion nao espera por ela.
 *
 * O latin-ext vem junto por causa dos nomes japoneses romanizados (Gojō, Rōnin).
 */
export const FONTE_DO_MOTION = 'Dangai Inter'
export const PILHA_DO_MOTION = `"${FONTE_DO_MOTION}", "Inter Variable", Inter, "Segoe UI", sans-serif`
let interPedida = false

export function carregarInter(): void {
  if (interPedida) return
  interPedida = true
  const latin =
    'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215'
  const ext = 'U+0100-0130,U+0132-0151,U+0154-02BA,U+02BD-02C5,U+02C7-02CC,U+1E00-1EFF'
  const arquivos: [string, string, string][] = [
    [interNormal, 'normal', latin],
    [interExt, 'normal', ext],
    [interItalica, 'italic', latin],
  ]
  const espera = delayRender('Carregando a letra do motion')
  void Promise.all(
    arquivos.map(async ([url, style, unicodeRange]) => {
      const face = new FontFace(FONTE_DO_MOTION, `url(${url}) format("woff2")`, { weight: '100 900', style, unicodeRange })
      document.fonts.add(await face.load())
    }),
  )
    .catch(() => {
      console.warn('A Inter nao carregou; o motion sai na fonte reserva.')
    })
    .finally(() => {
      continueRender(espera)
    })
}
