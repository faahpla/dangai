import { VIDEO_FPS, duracaoDoTrecho } from '@shared/contract'
import { volumeQueNaoCobreAVoz } from '@shared/encaixar-som'
import { faixaLivre, novaDistancia, seguirTextos } from '@shared/som-preso'
import { fraseNaAgulha, JEITOS_DO_TEXTO, palavraNaAgulha, type IdDoJeito, type SomPronto } from '@shared/texto'
import { medir } from './medida-do-som'
import { ondaDoTrecho } from './projeto/apoio'
import { useProject } from './project'
import { estaCarregando } from './quiet'
import { estaDesfazendo, fecharPassoAgora } from './undo'

/**
 * (2.31) O TEXTO NA PALAVRA: na agulha, a palavra (ou a frase) que ele esta
 * dizendo vira texto na tela, no tempo certo e ja com o som. O som mora numa
 * faixa de audio como qualquer outro, preso ao texto (shared/som-preso.ts).
 */

const noQuadro = (t: number): number => Math.floor(t * VIDEO_FPS + 1e-6) / VIDEO_FPS

/** `escrito` = no lugar do que ele diz ali. Devolve o id do texto. */
export async function porTextoNaPalavra(id: IdDoJeito, escrito?: string): Promise<string | null> {
  const jeito = JEITOS_DO_TEXTO.find((j) => j.id === id)
  const s = useProject.getState()
  if (!jeito || !s.audio) return null
  const palavras = s.transcript?.words ?? []
  const pedaco = jeito.pega === 'palavra' ? palavraNaAgulha(palavras, s.playhead) : fraseNaAgulha(palavras, s.playhead)
  fecharPassoAgora()
  const novo = s.addTexto(
    { ...jeito.patch, ...(escrito?.trim() ? { conteudo: escrito.trim() } : pedaco ? { conteudo: pedaco.texto } : {}) },
    { ...(pedaco ? { at: noQuadro(pedaco.at), dur: pedaco.ate - noQuadro(pedaco.at) } : {}), semLegenda: true },
  )
  if (jeito.som) await porSomNoTexto(novo, jeito.som)
  fecharPassoAgora()
  return novo
}

// ------------------------------------------------------------------- o som

/** O som que ele escolheu no lugar do impacto: vale para os proximos textos tambem. */
const CHAVE = 'dangai.somDoTexto'
export function somEscolhido(): string | null {
  try {
    return localStorage.getItem(CHAVE) || null
  } catch {
    return null
  }
}
export function lembrarSom(caminho: string | null): void {
  try {
    if (caminho) localStorage.setItem(CHAVE, caminho)
    else localStorage.removeItem(CHAVE)
  } catch {
    /* vale so nesta sessao */
  }
}

export function tirarSomDoTexto(texto: string): void {
  const s = useProject.getState()
  if (s.trilhas.some((t) => t.presoA?.id === texto)) useProject.setState({ trilhas: s.trilhas.filter((t) => t.presoA?.id !== texto), projectDirty: true })
}

/** Poe (ou troca) o som deste texto. `bate` = quantos segundos depois de o clipe entrar (o quadro da lista acende no meio dele). Um nome = o som que vem no app; um caminho = um arquivo dele. */
export async function porSomNoTexto(texto: string, som: SomPronto | { path: string }, bate = 0): Promise<boolean> {
  let path: string | null = typeof som === 'string' ? (som === 'impacto' ? somEscolhido() : null) : som.path
  let a = path ? await window.dangai.analyzeAudio(path) : null
  if ((!a || !a.ok) && typeof som === 'string') {
    // Nunca escolheu outro, ou o arquivo dele mudou de lugar: o som do app.
    const r = await window.dangai.somPronto(som)
    if (!r.ok) return false
    path = r.value
    a = await window.dangai.analyzeAudio(path)
  }
  if (!a?.ok || !path) {
    if (a && !a.ok) useProject.setState({ error: a.error })
    return false
  }
  const analise = a.value
  const m = await medir(path)
  const caminho = path
  useProject.setState((st) => {
    const o = st.sobreposicoes.find((x) => x.id === texto)
    if (!o) return {}
    const outras = st.trilhas.filter((t) => t.presoA?.id !== texto)
    // O ponto em que o som bate cai no quadro em que o texto aparece.
    const estalo = Math.min(m?.ataqueSec ?? 0, analise.durationSec * 0.9)
    const em = o.at + bate
    const at = Math.max(0, em - estalo)
    const trecho = {
      id: `trilha-t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      path: caminho,
      fileName: analise.fileName,
      faixa: 0,
      at,
      durationSec: analise.durationSec,
      // Texto no comecinho do video: o som parte de mais adiante, e a batida continua no lugar.
      inicioSec: Math.max(0, estalo - em),
      usarSec: null,
      gainDb: (m && volumeQueNaoCobreAVoz(m.lufsMomentaneoMax, 0)) ?? 0,
      fadeInSec: 0,
      fadeOutSec: 0,
      presoA: { id: texto, depois: at - o.at },
      ...ondaDoTrecho(analise),
      url: analise.url,
    }
    const fora = [...st.faixasMudas.audio, ...st.faixasTrancadas.audio]
    // Junto dos sons dos outros textos, quando cabe.
    const comeca = outras.find((t) => t.presoA)?.faixa ?? 0
    return { trilhas: [...outras, { ...trecho, faixa: faixaLivre(outras, at, duracaoDoTrecho(trecho), fora, undefined, comeca) }], projectDirty: true }
  })
  return true
}

/** Observa o projeto: texto que andou leva o som, texto que saiu leva o som embora. */
export function startSomPreso(): () => void {
  let espera: ReturnType<typeof setTimeout> | null = null
  const sair = useProject.subscribe((s, a) => {
    if (s.trilhas === a.trilhas && s.sobreposicoes === a.sobreposicoes) return
    if (estaDesfazendo() || estaCarregando() || !s.trilhas.some((t) => t.presoA)) return
    if (s.sobreposicoes !== a.sobreposicoes) {
      const trilhas = seguirTextos(s.trilhas, s.sobreposicoes, s.faixasMudas.audio)
      if (trilhas !== s.trilhas) useProject.setState({ trilhas: [...trilhas] })
      return
    }
    // So o som andou: espera o gesto parar para guardar a distancia nova.
    if (espera) clearTimeout(espera)
    espera = setTimeout(() => {
      espera = null
      const st = useProject.getState()
      const trilhas = novaDistancia(st.trilhas, st.sobreposicoes)
      if (trilhas !== st.trilhas) useProject.setState({ trilhas: [...trilhas] })
    }, 250)
  })
  return () => {
    if (espera) clearTimeout(espera)
    sair()
  }
}
