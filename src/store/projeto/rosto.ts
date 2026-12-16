import { duracaoEditada, fatorDaVelocidade, type EdicaoDeAudio } from '@shared/edicao-de-audio'
import { classifyFile, type ScriptBlock } from '@shared/channels'
import { medidasDo, type ImageAsset } from '@shared/contract'
import { ehCapaDoRosto, NOMES_DOS_LUGARES, type LugarDoRosto, type RostoDoProjeto } from '@shared/rosto'
import { avisar } from '../aviso'
import { perguntar } from '../pergunta'
import type { GetProjeto, ProjectState, SetProjeto } from '../project'

/** O rosto no projeto, com a URL desta sessao ('' = o arquivo ainda nao foi achado). */
export type RostoAberto = RostoDoProjeto & { url: string }

/** Do store do editor (ver ../project.ts): o rosto dele no video (shared/rosto.ts). */
export type FatiaDoRosto = Pick<
  ProjectState,
  'comecarComRosto' | 'juntarVideoDaGravacao' | 'tirarVideoDaGravacao' | 'ajustarSincroniaDoRosto' | 'mudarRosto' | 'definirLugarDoRosto' | 'definirRostoDaFrase' | 'enquadrarRostoSozinho' | 'refreshRosto'
>

const nomeDo = (caminho: string): string => caminho.split(/[\\/]/).pop() ?? caminho

/**
 * Corta o video do rosto como a narracao desta edicao. Sem video na edicao:
 * null (projeto so de voz). `erro` diz por que nao deu -- e nada mudou.
 */
export async function assarRosto(
  get: GetProjeto,
  edicao: EdicaoDeAudio,
  duracao?: number,
): Promise<{ rosto: RostoAberto | null; imagens: ImageAsset[] | null; erro: string | null }> {
  const nada = { rosto: null, imagens: null, erro: null }
  if (!edicao.video && !edicao.correcoes.some((c) => c.video)) return nada
  const m = medidasDo(get().formato)
  const anterior = get().rosto
  const final = duracao ?? duracaoEditada(edicao.trechos) / fatorDaVelocidade(edicao.cadeia)
  const semUrl = anterior ? (({ url: _fora, ...resto }) => resto)(anterior) : null
  // Meio segundo a mais no fim: o video nunca pode acabar antes da voz.
  const r = await window.dangai.gravarRosto(edicao, final + 0.5, m.width / m.height, semUrl)
  if (!r.ok) return { ...nada, erro: r.error }
  if (!r.value) return nada
  const aberto = await window.dangai.abrirRosto(r.value.caminho, null)
  if (!aberto.ok || !aberto.value) return { ...nada, erro: 'O vídeo do rosto não abriu.' }
  const rosto = { ...r.value, url: aberto.value.url }
  /*
   * Outra gravacao no mesmo projeto: a capa tem outro nome, e os blocos "so eu"
   * apontam para a antiga. Eles passam para a nova, senao virariam uma foto.
   */
  let imagens: ImageAsset[] | null = null
  if (anterior && !ehCapaDoRosto(anterior.capa, rosto) && get().images.some((i) => ehCapaDoRosto(i.path, anterior))) {
    const nova = await window.dangai.importImages([rosto.capa])
    if (nova.ok && nova.value[0]) imagens = get().images.map((i) => (ehCapaDoRosto(i.path, anterior) ? nova.value[0]! : i))
  }
  return { rosto, imagens, erro: null }
}

/** O trecho do roteiro em que este instante cai. */
const fraseEm = (blocos: readonly ScriptBlock[], t: number): number => {
  for (let i = blocos.length - 1; i >= 0; i--) if (blocos[i]!.start <= t + 0.02) return i
  return -1
}

export const fatiaDoRosto = (set: SetProjeto, get: GetProjeto): FatiaDoRosto => ({
  /** "Gravar com o meu rosto": escolhe (ou recebe) a gravacao e comeca o projeto nela. */
  comecarComRosto: async (caminho, roteiro) => {
    let video = caminho ?? null
    let texto = roteiro ?? null
    if (!video) {
      const r = await window.dangai.escolherVideo()
      if (!r.ok) {
        set({ error: r.error })
        return
      }
      if (!r.value) return
      video = r.value.video
      texto = r.value.roteiro
    }
    await get().ingest([video, ...(texto ? [texto] : [])], undefined, 'soltar', { caminho: video, som: null })
  },

  /*
   * O VIDEO DESTA GRAVACAO: filmado ao mesmo tempo por outro aparelho. Casa pela
   * voz sozinho; quando as vozes nao batem, diz, e ele acerta nos botoes.
   */
  juntarVideoDaGravacao: async (caminho) => {
    const edicao = get().edicaoDeAudio
    if (!edicao || classifyFile(caminho) !== 'video') return
    set({ busy: 'Casando o vídeo com o som...', error: null })
    const r = await window.dangai.videoDaGravacao(caminho, caminho === edicao.bruto ? null : edicao.bruto)
    set({ busy: null })
    if (!r.ok || !r.value.video) {
      set({ error: r.ok ? 'Esse arquivo não tem imagem de vídeo.' : r.error })
      return
    }
    const video = r.value.video
    get().mudarEdicaoDeAudio((e) => ({ ...e, video }))
    if (caminho === edicao.bruto) return
    if (!r.value.temAudio) avisar('O vídeo não tem som, então não deu para casar sozinho. Acerte em "Adiantar" e "Atrasar", embaixo do seu rosto.', 11000)
    else if (r.value.confianca < 0.4) avisar('A voz do vídeo não bate bem com a da gravação. Confira a boca; se precisar, use "Adiantar" e "Atrasar".', 11000)
    else avisar('Vídeo casado com a voz. Os cortes agora valem para os dois.', 6000)
  },

  tirarVideoDaGravacao: () => get().mudarEdicaoDeAudio((e) => ({ ...e, video: null })),

  ajustarSincroniaDoRosto: (segundos) =>
    get().mudarEdicaoDeAudio((e) => (e.video ? { ...e, video: { ...e.video, desloc: e.video.desloc + segundos } } : e)),

  mudarRosto: (mudanca) => {
    const { rosto } = get()
    if (!rosto) return
    set({ rosto: { ...rosto, ...mudanca }, projectDirty: true })
  },

  /*
   * ONDE ELE FICA NESTES BLOCOS. No bloco em que so ele aparece nao ha anime
   * para dividir a tela: guarda a escolha e abre a Biblioteca para escolher a
   * cena -- trocada a cena, a divisao ja vale.
   */
  definirLugarDoRosto: (indices, lugar) => {
    const { plan, images, rosto, scriptBlocks } = get()
    if (!plan || !rosto) return
    const alvos = new Set(indices)
    const semCena = [...alvos].filter((i) => ehCapaDoRosto(images[plan.scenes[i]?.imageIndex ?? -1]?.path, rosto))
    const scenes = plan.scenes.map((c, i) => (alvos.has(i) ? { ...c, rosto: lugar } : c))
    // A etapa das cenas guarda a mesma escolha: remontar por la nao a desfaz.
    let blocos = scriptBlocks
    if (blocos) {
      const frases = new Set([...alvos].map((i) => fraseEm(blocos!, plan.scenes[i]?.start ?? -1)))
      blocos = blocos.map((b, i) => (frases.has(i) ? { ...b, rosto: lugar } : b))
    }
    set({ plan: { ...plan, scenes }, scriptBlocks: blocos, planEdited: true, projectDirty: true })
    if (lugar === 'cheio' || semCena.length === 0) return
    if (alvos.size === 1) {
      get().openLibraryToReplace(semCena[0]!)
      avisar(`Escolha a cena do anime para "${NOMES_DOS_LUGARES[lugar].nome}".`, 7000)
    } else {
      avisar(`${semCena.length} ${semCena.length === 1 ? 'bloco só tem você' : 'blocos só têm você'}: escolha a cena do anime em cada um para valer.`, 9000)
    }
  },

  /** Na etapa das cenas: o jeito desta frase. null = o de sempre (sem cena, so ele; com cena, so o anime). */
  definirRostoDaFrase: (indices, lugar) => {
    const { scriptBlocks } = get()
    if (!scriptBlocks) return
    const alvos = new Set(indices)
    set({
      scriptBlocks: scriptBlocks.map((b, i) => {
        if (!alvos.has(i)) return b
        const { rosto: _fora, ...resto } = b
        return lugar ? { ...resto, rosto: lugar } : resto
      }),
      projectDirty: true,
    })
  },

  enquadrarRostoSozinho: async () => {
    const { rosto, formato } = get()
    if (!rosto) return
    const { url: _fora, ...limpo } = rosto
    const m = medidasDo(formato)
    set({ busy: 'Procurando o seu rosto no quadro...' })
    const r = await window.dangai.enquadrarRosto(limpo, m.width / m.height)
    set({ busy: null })
    if (!r.ok) set({ error: r.error })
    else if (!r.value) avisar('Não achei o rosto no vídeo. Ajuste com os controles de zoom e posição.', 7000)
    else get().mudarRosto({ enquadramento: r.value })
  },

  /** Ao abrir o projeto: a URL do video do rosto, ou ele refeito se o arquivo sumiu. */
  refreshRosto: async () => {
    const { rosto, audio, edicaoDeAudio } = get()
    if (!rosto || rosto.url) return
    const r = await window.dangai.abrirRosto(rosto.caminho, audio?.path ?? null)
    if (r.ok && r.value) {
      const achado = r.value
      set((s) => (s.rosto ? { rosto: { ...s.rosto, url: achado.url, caminho: achado.caminho } } : {}))
      return
    }
    if (edicaoDeAudio?.video) {
      set({ busy: 'Refazendo o vídeo do seu rosto...' })
      const novo = await assarRosto(get, edicaoDeAudio, audio?.durationSec)
      set({ busy: null })
      if (novo.rosto) {
        set({ rosto: novo.rosto })
        return
      }
    }
    avisar(`Não achei o vídeo do seu rosto ("${nomeDo(rosto.caminho)}"). Os blocos em que você aparece ficam com uma foto até ele voltar.`, 12000)
  },
})

/**
 * Um video solto num projeto vazio: e a gravacao dele ou uma cena? So pergunta
 * quando ha duvida de verdade (um video so, e nenhuma narracao ainda).
 */
export async function ehAGravacaoDele(video: string, comNarracao: boolean): Promise<boolean> {
  return perguntar({
    titulo: comNarracao ? 'Esse vídeo foi filmado junto com a narração?' : 'Esse vídeo é a sua gravação?',
    texto: comNarracao
      ? `"${nomeDo(video)}" é você falando essa mesma narração? Então o Dangai casa o vídeo com o som, e os cortes do áudio cortam os dois.`
      : `"${nomeDo(video)}" é você falando o roteiro? Então ele abre na etapa de Áudio: os cortes valem para o som e para o seu rosto, e depois você escolhe onde aparece você e onde aparece o anime.`,
    sim: 'Sim, sou eu falando',
    nao: 'Não, é uma cena do vídeo',
  })
}
