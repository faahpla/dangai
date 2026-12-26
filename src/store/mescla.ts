import { segundosDoClipe, tocaDaSobreposicao } from '@shared/contract'
import { falasNoTrecho, pedacosDe, totalDas, trechoSugerido } from '@shared/cena-fala'
import { ondeDiz, ordemDaMescla, type FeitoDaMescla, type Onde, type PassoDaMescla, type ResultadoDaMescla } from '@shared/mescla'
import { INFO_DO_USO } from '@shared/pagina'
import { pararMusica, silencioDaFala } from '@shared/parar-musica'
import { alertaEmSegundos } from '@shared/spoiler'
import { equilibrioDoVideo } from './medidor'
import { daMusica, trocarTrilhas, alternarMusica } from './musica'
import { porPagina } from './pagina'
import { useProject } from './project'
import { novoId, salvarQuadro } from './quadro'
import { porSpoiler } from './spoiler'
import { porTextoNaPalavra } from './texto-na-palavra'

/**
 * (2.31) A MESCLA PEDIDA EM LISTA (contrato em shared/mescla.ts): poe a agulha no
 * ponto e chama a mesma acao do botao. No fim a agulha volta para onde estava.
 */

/** O bloco que vai falar: o da agulha. */
export function blocoQueFala(): { indice: number; path: string; inicio: number } | { erro: string } {
  const { plan, images, playhead } = useProject.getState()
  const indice = plan ? plan.scenes.findIndex((c, i) => playhead >= c.start - 1e-6 && (playhead < c.end - 1e-6 || i === plan.scenes.length - 1)) : -1
  const bloco = plan?.scenes[indice]
  const imagem = bloco && images[bloco.imageIndex]
  if (!bloco || !imagem) return { erro: 'Leve a agulha até o bloco do anime que vai falar.' }
  if (imagem.kind !== 'video') return { erro: 'O bloco da agulha é uma imagem. Leve a agulha até um bloco com cena de anime.' }
  // De onde o clipe estava quando o bloco acaba: a cena continua, e nao recomeca.
  const parou = imagem.invertido ? 0 : (bloco.sourceStart ?? 0) + segundosDoClipe(bloco, bloco.end - bloco.start)
  return { indice, path: imagem.path, inicio: Math.min(parou, imagem.durationSec ?? parou) }
}

const palavras = (): readonly { text: string; start: number; end: number }[] => useProject.getState().transcript?.words ?? []
const seg = (v: number): string => `${v.toFixed(2)} s`

function instante(onde: Onde, vez = 1): number {
  if (typeof onde === 'number') {
    const fim = useProject.getState().audio?.durationSec ?? 0
    if (!Number.isFinite(onde) || onde < 0 || onde > fim) throw new Error(`${onde} s fica fora do vídeo (${seg(fim)}).`)
    return onde
  }
  const t = ondeDiz(onde, palavras(), vez)
  if (t === null) throw new Error(`Não achei "${onde}"${vez > 1 ? ` pela ${vez}ª vez` : ''} na narração.`)
  // Um triz para dentro: a agulha fica NA palavra, e nao na anterior.
  return t + 0.01
}
const comeco = (p: PassoDaMescla): number => (p.tipo === 'quadro' ? 0 : instante(p.em, p.vez))

/** As fotos chegam por tras: espera elas, senao quem le o arquivo em seguida acha a pagina vazia. */
async function esperarFotos(faltam: () => number): Promise<void> {
  for (let k = 0; k < 100 && faltam() > 0; k++) await new Promise((r) => setTimeout(r, 200))
}

async function fazer(p: PassoDaMescla, t: number): Promise<Omit<FeitoDaMescla, 'tipo' | 'ok'>> {
  const s = useProject.getState()
  switch (p.tipo) {
    case 'texto': {
      const id = await porTextoNaPalavra(p.jeito, p.texto)
      const o = useProject.getState().sobreposicoes.find((x) => x.id === id)
      if (!o) throw new Error(`Não existe o jeito "${p.jeito}".`)
      return { em: o.at, detalhe: `"${o.texto?.conteudo ?? ''}" por ${seg(tocaDaSobreposicao(o))}` }
    }
    case 'parar-musica': {
      if (daMusica(s) !== 'parar') throw new Error(daMusica(s) === 'voltar' ? 'A música já está parada aqui.' : 'Não tem música tocando aqui.')
      const { de, ate } = silencioDaFala(palavras(), t, s.audio!.durationSec)
      const fim = p.ate === undefined ? ate : instante(p.ate)
      if (fim <= de) throw new Error('O fim do silêncio vem antes do começo.')
      trocarTrilhas(pararMusica(s.trilhas, de, fim))
      return { em: de, detalhe: `A música para por ${seg(fim - de)}` }
    }
    case 'voltar-musica': {
      if (daMusica(s) !== 'voltar') throw new Error('A música não está parada aqui.')
      alternarMusica()
      return { em: t, detalhe: 'A música voltou' }
    }
    case 'quadro': {
      if (p.itens.length === 0) throw new Error('O quadro precisa dos itens da lista.')
      // A mesma lista de novo: o item que ja existe guarda o clipe e a foto dele.
      const antes = new Map((s.quadro?.itens ?? []).map((i) => [i.nome.toLowerCase(), i]))
      const itens = p.itens.map((i) => antes.get(i.nome.trim().toLowerCase()) ?? { id: novoId(), nome: i.nome.trim(), imagem: null })
      const naMao = new Map(p.itens.flatMap((i, n) => (i.em === undefined ? [] : [[itens[n]!.id, instante(i.em)] as const])))
      const titulo = p.titulo?.trim() ?? s.quadro?.titulo ?? ''
      const postos = await salvarQuadro({ quadro: { ...(s.quadro ?? {}), titulo, itens } as Parameters<typeof salvarQuadro>[0]['quadro'], naMao, abertura: p.abertura ?? true, som: p.comSom === false ? null : 'passagem' })
      const depois = useProject.getState().sobreposicoes
      const falta = itens.filter((i) => !depois.some((o) => o.quadro?.item === i.id)).map((i) => i.nome)
      const noVideo = new Set(itens.filter((i) => !falta.includes(i.nome)).map((i) => i.id))
      await esperarFotos(() => (useProject.getState().quadro?.itens ?? []).filter((i) => noVideo.has(i.id) && !i.imagem).length)
      const onde = itens.flatMap((i) => depois.filter((o) => o.quadro?.item === i.id).map((o) => `${i.nome} em ${seg(o.at + o.quadro!.em)}`))
      return { em: depois.find((o) => o.quadro)?.at ?? null, detalhe: `${postos} quadros novos: ${onde.join(', ')}${falta.length ? `. NÃO achei na fala: ${falta.join(', ')} (diga o "em" deles)` : ''}` }
    }
    case 'pagina': {
      const info = INFO_DO_USO[p.uso]
      if (!info) throw new Error(`Não existe a página "${p.uso}".`)
      const id = await porPagina({ uso: p.uso, nome: p.nome, itens: p.itens, som: p.comSom === false ? null : 'passagem', ...(p.cor ? { cor: p.cor } : {}) })
      const achar = (): (typeof s.sobreposicoes)[number] | undefined => useProject.getState().sobreposicoes.find((x) => x.id === id)
      if (!id || !achar()) throw new Error(`A página "${info.nome}" pede de ${info.min} a ${info.max} itens.`)
      if (p.uso !== 'conta') await esperarFotos(() => [achar()?.pagina?.imagem, ...(achar()?.pagina?.itens.map((i) => i.imagem) ?? [])].filter((i) => i === null).length)
      const o = achar()!
      const fim = o.at + tocaDaSobreposicao(o)
      const porCima = s.sobreposicoes.filter((x) => (x.quadro || x.pagina || (x.texto?.tela ?? 0) > 0.5) && x.at < fim - 0.05 && x.at + tocaDaSobreposicao(x) > o.at + 0.05).map((x) => x.fileName)
      return { em: o.at, detalhe: `${o.fileName} por ${seg(tocaDaSobreposicao(o))}: ${o.pagina!.itens.map((i) => `${i.nome} em ${seg(o.at + i.em)}`).join(', ')}${porCima.length ? `. ATENÇÃO: cobre ${porCima.join(', ')}` : ''}` }
    }
    case 'spoiler': {
      const ate = p.ate === undefined ? undefined : instante(p.ate)
      const id = await porSpoiler({ ...(p.capitulo !== undefined ? { capitulo: String(p.capitulo) } : {}), ...(ate !== undefined ? { ate } : {}), som: p.comSom === false ? null : 'impacto' })
      const o = useProject.getState().sobreposicoes.find((x) => x.id === id)
      if (!o?.motion) throw new Error('Não cabe um alerta aqui, tão perto do fim do vídeo.')
      const toca = tocaDaSobreposicao(o)
      const alerta = alertaEmSegundos(toca)
      return { em: o.at, detalhe: `${o.fileName} por ${seg(alerta)}${toca > alerta ? `, e o selo no canto até ${seg(o.at + toca)}` : ''}` }
    }
    case 'cena-fala': {
      const b = blocoQueFala()
      if ('erro' in b) throw new Error(b.erro)
      const r = await window.dangai.continuacaoDaCena(b.path)
      if (!r.ok) throw new Error(r.error)
      const lista = r.value
      const sugere = trechoSugerido(lista, b.inicio)
      const de = Math.max(0, p.de ?? sugere.de)
      const ate = Math.min(totalDas(lista.cenas), p.ate ?? sugere.ate)
      const falas = falasNoTrecho(lista.falas, de, ate)
      const dados = { de, ate, idioma: lista.idioma, cenas: lista.cenas.map((c) => ({ nome: c.nome, dura: c.durationSec })), falas: lista.falas }
      if (p.ver) return { em: t, detalhe: `Sugestão: de ${seg(de)} a ${seg(ate)}. Nada mudou no vídeo.`, dados }
      if (ate - de < 0.6) throw new Error('O trecho da cena é curto demais.')
      const escrever = p.escrever ?? (p.textos !== undefined || lista.idioma === 'pt')
      const escritas = falas.map((f, n) => ({ ...f, texto: (p.textos?.[n] ?? f.texto).trim() })).filter((f) => f.texto !== '')
      const antes = useProject.getState().plan
      await useProject.getState().deixarACenaFalar({ indice: b.indice, pedacos: pedacosDe(lista.cenas, de, ate), falas: escrever ? escritas : [], musica: p.musica ?? 'para' })
      const depois = useProject.getState()
      if (depois.plan === antes) throw new Error(depois.error ?? 'A cena não entrou.')
      return { em: depois.playhead, detalhe: `A cena fala por ${seg(ate - de)}${escritas.length ? `: ${escritas.map((f) => f.texto).join(' / ')}` : ', sem fala'}${escritas.length > 0 && !escrever ? ' (não escrita na tela)' : ''}. Tudo depois andou junto.` }
    }
  }
}

let fazendo = false
export async function fazerMescla(passos: readonly PassoDaMescla[]): Promise<ResultadoDaMescla> {
  if (fazendo) throw new Error('Ainda estou fazendo o pedido anterior.')
  const s0 = useProject.getState()
  if (!s0.plan || !s0.audio) throw new Error('Nenhum vídeo montado no Dangai.')
  if (s0.busy) throw new Error(`O Dangai está ocupado: ${s0.busy}`)
  fazendo = true
  try {
    // Os pontos todos antes de mexer: ponto errado nao deixa o video pela metade.
    const lista = passos.map((passo, n) => {
      try {
        return { passo, n, t: comeco(passo) }
      } catch (e) {
        throw new Error(`Passo ${n + 1}: ${e instanceof Error ? e.message : String(e)} Nada foi mudado.`)
      }
    })
    const feitos: FeitoDaMescla[] = []
    for (const { passo, n, t } of ordemDaMescla(lista)) {
      if (passo.tipo !== 'quadro') useProject.getState().setPlayhead(t)
      try {
        feitos[n] = { tipo: passo.tipo, ok: true, ...(await fazer(passo, t)) }
      } catch (e) {
        feitos[n] = { tipo: passo.tipo, ok: false, em: null, detalhe: e instanceof Error ? e.message : String(e) }
      }
    }
    if (passos.length > 0) useProject.setState({ playhead: Math.min(s0.playhead, useProject.getState().audio?.durationSec ?? 0) })
    const m = equilibrioDoVideo(useProject.getState())
    return { feitos, equilibrio: m && { artes: m.artes.length, sons: m.sons.length, respiros: m.calmas.length, avisos: m.avisos } }
  } finally {
    fazendo = false
  }
}
