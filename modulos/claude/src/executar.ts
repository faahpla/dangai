import type { Nucleo } from '@/modulos/nucleo'
import type { CaptionStyle } from '@shared/contract'
import type { PedidoDoClaude } from '../shared/canais'

/**
 * [claude] O QUE A JANELA FAZ a pedido do servidor MCP: le o projeto aberto,
 * abre um projeto e procura na Biblioteca. Tudo pela fachada do nucleo.
 */

const espera = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

/** O auto save grava ~1,2 s depois da ultima mudanca: espera ele, para nao gravar por cima do "editar". */
async function semMudancaPendente(n: Nucleo): Promise<void> {
  for (let k = 0; k < 25 && n.ler().projectDirty; k++) await espera(200)
}

const normal = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()

/**
 * A legenda do projeto aberto no formato de um preset (o estiloAtual do nucleo).
 * Os campos caption* estao no store mas fora do EstadoPublico: leitura so.
 */
function estiloDoProjeto(n: Nucleo): Record<string, unknown> {
  const s = n.ler() as unknown as Record<string, unknown>
  const fonte = s['captionFont'] as { nome?: string } | null | undefined
  return {
    color: s['captionColor'],
    y: s['captionY'],
    scale: s['captionScale'],
    fontNome: fonte?.nome ?? '',
    animation: s['captionAnimation'],
    animationFrames: s['captionAnimationFrames'],
    mark: s['captionMark'],
    pontuacao: s['captionPontuacao'],
    shadow: s['captionShadow'],
    stroke: s['captionStroke'],
    animationCurve: s['captionAnimationCurve'],
  }
}

/**
 * Os campos em que o preset difere da legenda do projeto (sem as regras de corte).
 * fontNome difere tambem quando a fonte do preset nao esta na pasta de fontes deste PC.
 */
function diferencas(preset: CaptionStyle, atual: Record<string, unknown>): string[] {
  const p = preset as unknown as Record<string, unknown>
  return Object.keys(atual).filter((k) => p[k] !== undefined && JSON.stringify(p[k]) !== JSON.stringify(atual[k]))
}

/** "12:30", "1:02:03", "750" ou 750 em segundos. null = nao veio. */
function segundosDe(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v
  if (typeof v !== 'string' || !v.trim()) return null
  const partes = v.trim().split(':').map(Number)
  if (partes.some((x) => !Number.isFinite(x))) throw new Error(`Tempo invalido: "${v}" (use "12:30" ou segundos).`)
  return partes.reduce((s, x) => s * 60 + x, 0)
}

export async function executar(n: Nucleo, p: PedidoDoClaude): Promise<unknown> {
  switch (p.acao) {
    case 'estado': {
      const e = n.ler()
      const cenas = e.plan?.scenes ?? []
      return {
        projeto: e.projectPath,
        duracao: cenas.length ? Math.round(cenas[cenas.length - 1]!.end * 100) / 100 : 0,
        cenas: cenas.length,
        sons: e.trilhas.length,
        imagensPorCima: e.sobreposicoes.length,
        naoSalvo: e.projectDirty,
        ocupado: e.busy,
        versaoDoApp: e.appVersion,
        biblioteca: e.library ? { clipes: e.library.clips.length, animes: e.library.animes } : null,
      }
    }
    case 'projeto': {
      await semMudancaPendente(n)
      return { caminho: n.ler().projectPath, arquivo: n.paraArquivo() }
    }
    case 'abrir': {
      const caminho = String(p.args['caminho'] ?? '')
      await n.abrirProjeto(caminho)
      const e = n.ler()
      const igual = (x: string | null): string => (x ?? '').replace(/\\/g, '/').toLowerCase()
      if (igual(e.projectPath) !== igual(caminho)) throw new Error(e.error ?? `O Dangai nao abriu ${caminho} (a janela estava ocupada? tente de novo).`)
      return { aberto: e.projectPath }
    }
    case 'legenda': {
      const presets = n.ler().captionPresets
      const nome = typeof p.args['aplicar'] === 'string' ? p.args['aplicar'].trim() : ''
      if (nome) {
        const achado = presets.find((x) => x.nome === nome) ?? presets.find((x) => normal(x.nome) === normal(nome))
        if (!achado) throw new Error(`Nao ha preset "${nome}". Os salvos: ${presets.map((x) => x.nome).join(', ') || 'nenhum'}.`)
        n.aplicarEstiloDeLegenda(achado.estilo)
      }
      const atual = estiloDoProjeto(n)
      return {
        aplicado: nome || null,
        presets: presets.map((x) => {
          const dif = diferencas(x.estilo, atual)
          return { nome: x.nome, estilo: x.estilo, igualAoProjeto: dif.length === 0, diferencas: dif }
        }),
        legendaDoProjeto: atual,
      }
    }
    case 'biblioteca': {
      if (!n.ler().library) await n.sincronizarBiblioteca()
      const lib = n.ler().library
      if (!lib) throw new Error('A Biblioteca nao carregou (configure a pasta nas Configuracoes do Dangai).')
      const favoritas = new Set(await n.lerFavoritas())
      const soFavoritas = p.args['favoritas'] === true
      const termos = normal(String(p.args['texto'] ?? ''))
        .split(/\s+/)
        .filter(Boolean)
      const personagem = normal(String(p.args['personagem'] ?? ''))
      const anime = normal(String(p.args['anime'] ?? ''))
      const ep = /s(\d+)\s*e(\d+)/i.exec(String(p.args['episodio'] ?? ''))
      const limite = Math.min(200, Number(p.args['limite']) || 40)
      // O main pede mais (`ate`) quando vai ordenar por movimento: ordena tudo e corta depois.
      const ate = Math.max(limite, Math.min(3000, Number(p.args['ate']) || 0))
      // "perto": so as cenas daquele trecho do episodio (o minuto que a fala/o roteiro diz).
      const perto = segundosDe(p.args['perto'])
      if (perto !== null && !ep) throw new Error('"perto" precisa do episodio (ex.: episodio "S01E12", perto "14:32").')
      const raio = Number(p.args['raio']) > 0 ? Number(p.args['raio']) : 15
      const distancia = (c: { start: number; duration: number }): number =>
        perto === null ? 0 : perto < c.start ? c.start - perto : perto > c.start + c.duration ? perto - (c.start + c.duration) : 0
      const achados = lib.clips.filter((c) => {
        if (perto !== null && distancia(c) > raio) return false
        if (soFavoritas && !favoritas.has(c.id)) return false
        if (ep &&(c.season !== Number(ep[1]) || c.episode !== Number(ep[2]))) return false
        if (anime && !normal(`${c.anime} ${c.animeTitle}`).includes(anime)) return false
        if (personagem && !c.characters.some((x) => normal(x).includes(personagem))) return false
        if (termos.length) {
          const tudo = normal(`${c.anime} ${c.animeTitle} ${c.characters.join(' ')} ${c.shot}`)
          if (!termos.every((t) => tudo.includes(t))) return false
        }
        return true
      })
      if (perto !== null) achados.sort((a, b) => distancia(a) - distancia(b))
      return {
        total: achados.length,
        clipes: achados.slice(0, ate).map((c) => ({
          caminho: c.path,
          anime: c.animeTitle || c.anime,
          episodio: `S${String(c.season).padStart(2, '0')}E${String(c.episode).padStart(2, '0')}`,
          plano: c.shot,
          noEpisodio: Math.round(c.start * 100) / 100,
          duracao: Math.round(c.duration * 100) / 100,
          personagens: c.characters,
          favorita: favoritas.has(c.id),
        })),
      }
    }
    case 'personagens': {
      // Os nomes de cada clipe pedido, da Biblioteca (o "conferir" ve grid com a mesma pessoa).
      const chave = (c: string): string => c.replace(/\\/g, '/').toLowerCase()
      const pedidos = new Set((Array.isArray(p.args['caminhos']) ? (p.args['caminhos'] as unknown[]) : []).map((c) => chave(String(c))))
      if (!n.ler().library) await n.sincronizarBiblioteca().catch(() => undefined)
      const lib = n.ler().library
      const saida: Record<string, string[]> = {}
      for (const c of lib?.clips ?? []) {
        const k = chave(c.path)
        if (pedidos.has(k) && c.characters.length) saida[k] = c.characters
      }
      return { biblioteca: Boolean(lib), personagens: saida }
    }
    case 'episodios': {
      const r = await doRecap().listarRascunhos()
      const lista = desembrulhar<{ id: string; episodioId: string; titulo: string; passo: number; atualizadoEm: string }[]>(r)
      return lista.map((x) => ({ rascunho: x.id, episodio: x.episodioId, titulo: x.titulo, passo: x.passo, atualizadoEm: x.atualizadoEm }))
    }
    case 'reconhecer':
      return reconhecer(p.args)
    case 'recap':
      return recap(p.args)
    case 'mescla': {
      const r = await n.mescla((Array.isArray(p.args['passos']) ? p.args['passos'] : []) as Parameters<Nucleo['mescla']>[0])
      await semMudancaPendente(n)
      return r
    }
    case 'passos': {
      const r = await n.passos((Array.isArray(p.args['passos']) ? p.args['passos'] : []) as Parameters<Nucleo['passos']>[0], { encaixar: p.args['encaixar'] === true })
      await semMudancaPendente(n)
      return r
    }
    case 'previa':
      return { quadros: await n.verOVideo(p.args as unknown as Parameters<Nucleo['verOVideo']>[0]) }
    case 'pecas':
      return n.pecas(p.args as unknown as Parameters<Nucleo['pecas']>[0])
    case 'desenho':
      return n.desenho(p.args as unknown as Parameters<Nucleo['desenho']>[0])
    case 'palavras':
      return n.falaComTempos(p.args as Parameters<Nucleo['falaComTempos']>[0])
    default:
      throw new Error(`Acao desconhecida: ${String(p.acao)}`)
  }
}

// ------------------------------------------------- reconhecer personagens

/**
 * O "Reconhecer na mao" do Gerar recap, pela ponte DELE (window.dangai.modulos.recap):
 * o motor agrupa os rostos do episodio, o Claude da nome a cada grupo e confirma.
 * So quando o modulo Gerar recap esta ligado; cenas do AnCut o recap recusa (so le).
 */
interface PonteDoRecap {
  listarRascunhos(): Promise<unknown>
  abrirRascunho(episodioId: string): Promise<unknown>
  candidatosDaFrase(rascunhoId: string, fraseId: string, filtros: Record<string, unknown>): Promise<unknown>
  salvarCenas(rascunhoId: string, escolhas: unknown[]): Promise<unknown>
  episodiosConhecidos?(rascunhoId: string): Promise<unknown>
  definirExtras?(rascunhoId: string, ids: string[]): Promise<unknown>
  extrasDasCenas?(rascunhoId: string): Promise<unknown>
  iniciarDescoberta(pedido: { episodioId: string }): Promise<unknown>
  descobertaAtual(episodioId: string): Promise<unknown>
  confirmarDescoberta(jobId: string, decisao: unknown): Promise<unknown>
  cancelarDescoberta(jobId: string, manter?: boolean): Promise<unknown>
}

function doRecap(): PonteDoRecap {
  const r = (window as unknown as { dangai?: { modulos?: { recap?: PonteDoRecap } } }).dangai?.modulos?.recap
  if (!r) throw new Error('O modulo Gerar recap esta desligado (Configuracoes > Modulos).')
  return r
}

function desembrulhar<T>(r: unknown): T {
  const x = r as { ok?: boolean; value?: T; error?: string } | null
  if (!x || x.ok !== true) throw new Error(x?.error ?? 'O Gerar recap nao respondeu.')
  return x.value as T
}

interface GrupoDaJanela {
  key: number
  rostos: string[]
  totalDeRostos: number
  cenas: number
  sugestao: { nome: string; similaridade: number } | null
  sugestoes: { nome: string; similaridade: number }[]
  conhecido: boolean
  figurante: boolean
}

async function reconhecer(args: Record<string, unknown>): Promise<unknown> {
  const r = doRecap()
  const acao = String(args['acao'] ?? 'ver')
  const episodioId = String(args['episodio'] ?? '')
  if (acao === 'confirmar' || acao === 'cancelar') {
    const jobId = String(args['jobId'] ?? '')
    if (!jobId) throw new Error('Falta o jobId (vem no resultado do "iniciar"/"ver").')
    if (acao === 'cancelar') return desembrulhar(await r.cancelarDescoberta(jobId, false))
    const d = (args['decisao'] ?? {}) as Record<string, unknown>
    const decisao = { nomes: d['nomes'] ?? {}, ignorados: d['ignorados'] ?? [], juntar: d['juntar'] ?? [], removidos: d['removidos'] ?? {} }
    return desembrulhar(await r.confirmarDescoberta(jobId, decisao))
  }
  if (!/^ep_[0-9a-f]{40}$/.test(episodioId)) throw new Error('Falta o episodio (ep_..., veja "listar_episodios").')
  if (acao === 'iniciar') desembrulhar(await r.iniciarDescoberta({ episodioId }))
  // Espera o agrupamento (com o corte pronto, ~20 s; sem corte, minutos).
  for (let k = 0; k < 110; k++) {
    const ev = desembrulhar<{
      estado: { status: string; mensagem: string; erro: string | null }
      pronta: { jobId: string; anime: string; online: boolean; grupos: GrupoDaJanela[]; elenco: { nome: string; foto: string | null }[] } | null
    } | null>(await r.descobertaAtual(episodioId))
    const st = ev?.estado.status
    if (st === 'pronta' && ev?.pronta) {
      const p = ev.pronta
      // As imagens vao como URL do servidor de midia local: quem baixa e o main
      // (a janela em dev nao pode, CORS).
      const grupos = []
      for (const g of p.grupos) {
        const rostos = g.rostos.slice(0, 8)
        grupos.push({
          key: g.key,
          cenas: g.cenas,
          rostos,
          conhecido: g.conhecido,
          figurante: g.figurante,
          palpite: g.sugestao?.nome ?? null,
          sugestoes: g.sugestoes.slice(0, 3).map((s) => s.nome),
        })
      }
      const elenco = p.elenco.map((e) => ({ nome: e.nome, foto: e.foto }))
      return { jobId: p.jobId, anime: p.anime, online: p.online, grupos, elenco }
    }
    if (st === 'falhou' || st === 'cancelada') throw new Error(`Reconhecimento ${st}: ${ev?.estado.erro ?? ''}`)
    if (!ev && acao === 'ver') throw new Error('Nenhum reconhecimento em andamento neste episodio (use acao "iniciar").')
    await espera(3000)
  }
  throw new Error('O agrupamento ainda nao acabou: chame de novo com acao "ver".')
}

// --------------------------------------------- as cenas do Gerar recap (27/11)

/**
 * O passo Cenas do Gerar recap pela ponte DELE: ver as frases e as cenas de cada
 * uma (do episodio principal ou de um EPISODIO EXTRA), escolher, e trocar a lista
 * de extras. A cena de um extra vem com o id prefixado ('<10 hex>~0025'): mande
 * de volta como veio. O que o Claude escolhe entra travado (o Sugerir nao troca).
 */
interface Candidato {
  planoIds: string[]
  episodioId: string
  inSec: number
  outSec: number
  origem: string
  porque: string[]
}
interface FraseCrua {
  id: string
  texto: string
}
interface EscolhaCrua {
  fraseId: string
  cenas: { candidato: Candidato; palavraInicio: number; baixo?: Candidato }[]
  travada: boolean
  [k: string]: unknown
}
interface RascunhoCru {
  id: string
  episodioId: string
  titulo: string
  atual: number | null
  roteiros: { versao: number; secoes: { frases: FraseCrua[] }[] }[]
  cenas: { escolhas: EscolhaCrua[] } | null
}

const arred = (x: number): number => Math.round(x * 100) / 100

async function recap(args: Record<string, unknown>): Promise<unknown> {
  const r = doRecap()
  const op = String(args['op'] ?? '')
  const episodio = String(args['episodio'] ?? '')
  if (!/^ep_[0-9a-f]{40}$/.test(episodio)) throw new Error('Falta o episodio principal (ep_..., veja "listar_episodios").')
  if (!r.extrasDasCenas || !r.definirExtras || !r.episodiosConhecidos) throw new Error('Este Dangai ainda nao tem episodios extras: atualize o Dangai.')
  const aberto = desembrulhar<{ rascunho: RascunhoCru; indice: { planos: { id: string; arquivo: string }[] } }>(await r.abrirRascunho(episodio))
  const rascunho = aberto.rascunho
  const roteiro = rascunho.roteiros.find((x) => x.versao === rascunho.atual)
  const frases = roteiro ? roteiro.secoes.flatMap((x) => x.frases) : []
  const extras = desembrulhar<{ extras: { episodioId: string; titulo: string; ok: boolean; cenas: number }[]; planos: { id: string; arquivo: string }[] }>(
    await r.extrasDasCenas(rascunho.id),
  )
  const arquivoDe = new Map<string, string>([...aberto.indice.planos, ...extras.planos].map((p) => [p.id, p.arquivo]))
  // (01/12) Sem o "episodio" em cada cena: plano sem "~" e do principal; com "~", do extra
  // do prefixo (o escolher descobre sozinho). ~25 tokens a menos por candidata.
  const resumo = (c: Candidato) => ({
    planoIds: c.planoIds,
    inSec: arred(c.inSec),
    outSec: arred(c.outSec),
    duracao: arred(c.outSec - c.inSec),
    arquivo: arquivoDe.get(c.planoIds[0] ?? '') ?? null,
    ...(c.porque.length ? { porque: c.porque } : {}),
  })

  if (op === 'extras') {
    if (Array.isArray(args['definir'])) {
      desembrulhar(await r.definirExtras(rascunho.id, (args['definir'] as unknown[]).map(String)))
      return recap({ episodio, op: 'extras' })
    }
    const conhecidos = desembrulhar<{ episodioId: string; titulo: string; cenas: number }[]>(await r.episodiosConhecidos(rascunho.id))
    return {
      principal: { episodio: rascunho.episodioId, titulo: rascunho.titulo },
      extras: extras.extras.map((e) => ({ episodio: e.episodioId, titulo: e.titulo, cenas: e.cenas, abre: e.ok })),
      podeAdicionar: conhecidos.map((c) => ({ episodio: c.episodioId, titulo: c.titulo, cenas: c.cenas })),
    }
  }

  if (op === 'ver') {
    const fraseId = typeof args['frase'] === 'string' ? args['frase'] : ''
    if (!fraseId) {
      const porFrase = new Map((rascunho.cenas?.escolhas ?? []).map((e) => [e.fraseId, e]))
      return {
        rascunho: rascunho.id,
        titulo: rascunho.titulo,
        extras: extras.extras.map((e) => ({ episodio: e.episodioId, titulo: e.titulo })),
        frases: frases.map((f) => {
          const e = porFrase.get(f.id)
          return {
            frase: f.id,
            texto: f.texto,
            travada: e?.travada ?? false,
            cenas: (e?.cenas ?? []).map((c) => ({ palavra: c.palavraInicio, ...resumo(c.candidato), ...(c.baixo ? { baixo: resumo(c.baixo) } : {}) })),
          }
        }),
      }
    }
    const perto = segundosDe(args['perto'])
    const de = typeof args['de'] === 'string' && args['de'] ? args['de'] : null
    const lista = desembrulhar<{ sugestoes: Candidato[]; vizinhas: Candidato[]; outras: Candidato[]; personagens: { nome: string; cenas: number }[]; momento: number | null }>(
      await r.candidatosDaFrase(rascunho.id, fraseId, {
        episodio: de,
        perto,
        personagem: typeof args['personagem'] === 'string' && args['personagem'] ? args['personagem'] : null,
        busca: typeof args['busca'] === 'string' && args['busca'] ? args['busca'] : null,
      }),
    )
    const limite = typeof args['limite'] === 'number' ? args['limite'] : 40
    return {
      frase: fraseId,
      texto: frases.find((f) => f.id === fraseId)?.texto ?? null,
      episodio: de ?? rascunho.episodioId,
      momento: lista.momento,
      personagens: lista.personagens.slice(0, 20).map((p) => p.nome),
      sugestoes: lista.sugestoes.map(resumo),
      perto: lista.vizinhas.map(resumo),
      outras: lista.outras.slice(0, limite).map(resumo),
      outrasNoTotal: lista.outras.length,
    }
  }

  if (op === 'escolher') {
    // (01/12) Uma frase {frase, cenas} OU varias {frases: [{frase, cenas}]} num pedido so
    // (antes: 68 chamadas num recap, cada uma relendo a conversa inteira).
    const pedidos: { frase: string; cenas: unknown }[] = Array.isArray(args['frases'])
      ? (args['frases'] as Record<string, unknown>[]).map((x) => ({ frase: String(x['frase'] ?? ''), cenas: x['cenas'] }))
      : [{ frase: String(args['frase'] ?? ''), cenas: args['cenas'] }]
    if (!pedidos.length) throw new Error('Mande frases: [{frase, cenas}] (ou frase + cenas).')
    const episodioDoPlano = (id: string, pedido: unknown): string => {
      const i = id.indexOf('~')
      if (i < 0) return rascunho.episodioId
      const prefixo = id.slice(0, i)
      const extra = extras.extras.find((e) => e.episodioId.slice(3, 13) === prefixo)
      if (extra) return extra.episodioId
      if (typeof pedido === 'string' && pedido.slice(3, 13) === prefixo) return pedido
      throw new Error(`O plano ${id} e de um episodio que nao esta nos extras deste recap (episodios_extras definir).`)
    }
    const novas: Record<string, unknown>[] = []
    for (const p of pedidos) {
      const fraseId = p.frase
      if (!frases.some((f) => f.id === fraseId)) throw new Error(`Frase fora do roteiro: ${fraseId} (veja cenas_do_recap sem frase). Nada foi gravado.`)
      const atual = rascunho.cenas?.escolhas.find((e) => e.fraseId === fraseId)
      if (!atual) throw new Error(`${fraseId} ainda nao tem escolha: abra o passo Cenas (o Sugerir enche todas) e tente de novo. Nada foi gravado.`)
      const pedidas = Array.isArray(p.cenas) ? (p.cenas as Record<string, unknown>[]) : []
      if (!pedidas.length) throw new Error(`${fraseId}: mande as cenas [{planoIds, inSec, outSec, palavra}]. Nada foi gravado.`)
      let antes = -1
      const cenas = pedidas.map((c, k) => {
        const planoIds = Array.isArray(c['planoIds']) ? (c['planoIds'] as unknown[]).map(String) : []
        const inSec = Number(c['inSec'])
        const outSec = Number(c['outSec'])
        if (!planoIds.length || !(outSec > inSec)) throw new Error(`${fraseId} cena ${k + 1}: precisa de planoIds, inSec e outSec (como o cenas_do_recap devolveu). Nada foi gravado.`)
        const palavra = k === 0 ? 0 : Number(c['palavra'] ?? 0)
        if (k > 0 && !(palavra > antes)) throw new Error(`${fraseId} cena ${k + 1}: a palavra (${palavra}) tem que subir (a anterior entra na ${antes}). Nada foi gravado.`)
        antes = palavra
        return {
          candidato: { planoIds, episodioId: episodioDoPlano(planoIds[0]!, c['episodio']), inSec, outSec, nota: 0, porque: [], origem: 'usuario', keyframe: null },
          palavraInicio: palavra,
        }
      })
      const nova: Record<string, unknown> = { ...atual, cenas, travada: true }
      delete nova['grid']
      novas.push(nova)
    }
    const g = desembrulhar<{ rascunho: RascunhoCru }>(await r.salvarCenas(rascunho.id, novas))
    // A volta curta: plano@palavra (duracao) de cada cena gravada -- para conferir sem repetir tudo.
    const gravadas = pedidos.map((p) => {
      const e = g.rascunho.cenas?.escolhas.find((x) => x.fraseId === p.frase)
      const cs = (e?.cenas ?? []).map((c) => `${c.candidato.planoIds.join('+')}@${c.palavraInicio} (${arred(c.candidato.outSec - c.candidato.inSec)}s)`)
      return `${p.frase}: ${cs.join(', ')}`
    })
    return { gravadas, aviso: 'Gravado no rascunho (travadas). Se o passo Cenas estiver aberto, ele mostra quando reabrir o passo.' }
  }
  throw new Error(`op desconhecida: ${op}`)
}
