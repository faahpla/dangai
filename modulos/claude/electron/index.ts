import { randomBytes, randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { z } from 'zod'
import type { ContextoDoModulo, ModuloDoMain } from '../../../electron/modulos'
import { saveProjectFile } from '../../../electron/services/project'
import { projectFileSchema, type ProjectFile } from '../../../shared/project-file'
import { CANAIS_DO_CLAUDE as C, type AcaoDaJanela, type EstadoDoServidor, type RespostaDoClaude } from '../shared/canais'
import { dividirCena, type PedidoDeDivisao } from '../shared/dividir'
import { aplicarLote, resumoDasCenas, type ArquivoDoProjeto, type LoteDeMudancas, type Medidas } from '../shared/ferramentas'
import { carregarPastas, lembrarPasta, pastasDoProjeto, resolverArgumentos } from './caminhos'
import { avisoDeVideoCurto } from '../../../shared/duracao-minima'
import { ondesEmSegundos, type Regua } from '../../../shared/onde'
import { cenasEnxutas, comPasta, problemasEmTexto, semPadrao } from '../shared/compacto'
import { aspectoDe, folha, folhaDeVarios, comMira, folhaDasPecas, folhasDaPrevia, gradeDaFolha, gradeDaPrevia, folhasDoReconhecer, janelaDaCena, janelaDaMetade, sondar, type Ladrilho, type TamanhoDaPrevia } from './imagens'
import { arquivosDaBusca, falasDoArquivo, procurarNasFalas } from './legendas'
import { cacheDeVolume, conferirComMedidas } from './medidas'
import { CacheDeMedidas, CacheDeMovimento } from './movimento'
import { subirServidor, type Conteudo, type ServidorLigado } from './servidor'

/**
 * [claude] O MODULO "CLAUDE (MCP)" no main (pedido do Levi, 17/11: "tem como
 * vc criar algo, um mcp, pra vc editar mais rapido?"). Ligado nas
 * Configuracoes, sobe um servidor MCP em 127.0.0.1 que o Claude Code (ou
 * qualquer cliente MCP) conecta com um comando so. O Claude le as cenas, ve o
 * recorte 9:16 em imagem e manda um lote de mudancas -- sem fechar o app, sem
 * clicar por coordenada.
 *
 * O projeto mora na janela: cada ferramenta que precisa dele vira um pedido
 * (`claude:pedido`) que o renderer do modulo responde. Editar = o projeto
 * como o Ctrl+S gravaria + o lote, validado pelo esquema do Dangai, gravado no
 * .dangai e reaberto (a reabertura refaz o recorte das cenas com o foco novo).
 */

const configSchema = z.object({ porta: z.number().int().min(1024).max(65535).default(47321) })
type ConfigDoClaude = z.infer<typeof configSchema>

let ctxGuardado: ContextoDoModulo | null = null
/** O movimento dos planos (userData do modulo, nunca a Biblioteca). */
let movimento: CacheDeMovimento | null = null
/** O volume (LUFS) dos sons, para o conferir. */
let volume: CacheDeMedidas<number> | null = null
let servidor: ServidorLigado | null = null
let erroAoSubir: string | null = null
const pendentes = new Map<string, { resolve: (v: unknown) => void; reject: (e: Error) => void; timer: NodeJS.Timeout }>()
/** O projeto antes de cada "editar", por caminho: o "desfazer". */
const historico = new Map<string, unknown[]>()

function senha(ctx: ContextoDoModulo): string {
  let s = ctx.chave('senha')
  if (!s) {
    s = randomBytes(18).toString('base64url')
    ctx.salvarChave('senha', s)
  }
  return s
}

function estado(ctx: ContextoDoModulo): EstadoDoServidor {
  const s = ctx.ligado() ? senha(ctx) : ''
  const url = servidor ? `http://127.0.0.1:${servidor.porta}/mcp` : null
  return {
    ligado: ctx.ligado(),
    rodando: servidor !== null,
    url,
    senha: s,
    comando: url ? `claude mcp add --transport http dangai ${url} --header "Authorization: Bearer ${s}"` : null,
    erro: erroAoSubir,
  }
}

function pedirAJanela<T>(acao: AcaoDaJanela, args: Record<string, unknown> = {}, ms = 120_000): Promise<T> {
  const ctx = ctxGuardado
  if (!ctx) return Promise.reject(new Error('Modulo sem contexto.'))
  const id = randomUUID()
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      pendentes.delete(id)
      reject(new Error('O Dangai nao respondeu (a janela esta aberta?).'))
    }, ms)
    pendentes.set(id, { resolve: resolve as (v: unknown) => void, reject, timer })
    ctx.enviar(C.pedido, { id, acao, args })
  })
}

interface ProjetoDaJanela {
  caminho: string | null
  arquivo: ArquivoDoProjeto | null
}

async function projetoAberto(): Promise<{ caminho: string; arquivo: ArquivoDoProjeto }> {
  const p = await pedirAJanela<ProjetoDaJanela>('projeto')
  if (!p.arquivo || !p.arquivo.plan) throw new Error('Nenhum projeto aberto no Dangai (abra um com "abrir_projeto").')
  if (!p.caminho) throw new Error('O projeto aberto ainda nao tem arquivo .dangai (salve com Ctrl+S antes).')
  return { caminho: p.caminho, arquivo: p.arquivo }
}

const texto = (t: string): Conteudo => ({ type: 'text', text: t })
// (01/12) JSON sem recuo (~18% menos) e, quando tem caminhos, uma "pasta" so + os relativos.
const json = (v: unknown, chave = 'itens'): Conteudo => {
  const { valor, pasta } = comPasta(v, chave)
  lembrarPasta(pasta)
  return texto(JSON.stringify(valor))
}

/** O conferir em texto: o resumo, os ERROS e os avisos agrupados (o conselho comum dito uma vez). */
function conferenciaEmTexto(r: Awaited<ReturnType<typeof conferirComMedidas>>): string {
  const l = [r.resumo]
  const g = r.gancho as { fim: number; fonte: string; cenas: number; cortesPorSegundo: number }
  l.push(`gancho: ${g.cenas} cenas ate ${Math.round(g.fim * 100) / 100} s (${g.cortesPorSegundo} cortes/s; ${g.fonte}).`)
  if (r.voz) l.push(`voz no video ${r.voz.noVideo} LUFS (arquivo cru ${r.voz.arquivoCru ?? '?'}).`)
  l.push(...problemasEmTexto(r.problemas))
  if (r.ficaramDeFora.length) l.push(`nao conferido: ${r.ficaramDeFora.join('; ')}.`)
  l.push(`limites: ${r.limites}`)
  const extra = r as Record<string, unknown>
  if (extra['cenas']) l.push(`detalhes: ${JSON.stringify({ cenas: extra['cenas'], trilhas: extra['trilhas'], tempos: extra['tempos'] })}`)
  l.push(`(${r.segundos} s)`)
  return l.join('\n')
}

/** As ferramentas que recebem caminho: o relativo (pasta + relativo das respostas) vira o inteiro. */
const RECEBEM_CAMINHO = new Set(['editar', 'passos', 'ver_clipe', 'ver_varios', 'dividir_cena', 'buscar_fala'])

async function comCaminhosInteiros(nome: string, args: Record<string, unknown>): Promise<Record<string, unknown>> {
  if (!RECEBEM_CAMINHO.has(nome)) return args
  let doProjeto: string[] = []
  try {
    const { arquivo } = await projetoAberto()
    doProjeto = pastasDoProjeto(arquivo.images.map((i) => String(i['path'] ?? '')))
  } catch {
    // sem projeto: so as pastas ja ditas
  }
  return resolverArgumentos(args, doProjeto)
}

async function gravarEReabrir(caminho: string, arquivo: unknown): Promise<void> {
  const v = projectFileSchema.safeParse(arquivo)
  if (!v.success) {
    const i = v.error.issues.slice(0, 5).map((x) => `${x.path.join('.')}: ${x.message}`)
    throw new Error(`O projeto ficaria invalido, nada foi gravado:\n${i.join('\n')}`)
  }
  // O objeto (nao o parse): campos que o esquema nao conhece voltam como vieram.
  saveProjectFile(caminho, arquivo as ProjectFile)
  await pedirAJanela('abrir', { caminho })
}

/** Guarda o projeto de antes de um "editar"/"dividir_cena" para o "desfazer". */
function lembrar(caminho: string, antes: unknown): void {
  const h = historico.get(caminho) ?? []
  h.push(antes)
  if (h.length > 30) h.shift()
  historico.set(caminho, h)
}

/** Os campos do "editar" que sao um ponto do video. */
const CAMPOS_DE_INSTANTE = new Set(['em'])

function reguaDoArquivo(a: ArquivoDoProjeto): Regua {
  const palavras = ((a['transcript'] as { words?: Regua['palavras'] } | undefined)?.words ?? [])
  const cenas = a.plan.scenes as unknown as { start: number; end: number }[]
  return { palavras, cenas, duracao: Number((a['audio'] as { durationSec?: number } | undefined)?.durationSec) || (cenas.at(-1)?.end ?? 0) }
}

async function medir(lote: LoteDeMudancas, arquivo: ArquivoDoProjeto): Promise<Medidas> {
  const m: Medidas = { duracao: {}, aspecto: {} }
  const confere = (c: string): void => {
    if (!existsSync(c)) throw new Error(`Arquivo nao existe: ${c}`)
  }
  for (const caminho of [...(lote.sons?.adicionar ?? []).map((s) => s.arquivo), ...(lote.sons?.editar ?? []).flatMap((s) => (s.arquivo ? [s.arquivo] : []))]) {
    confere(caminho)
    const d = (await sondar(caminho)).duracao
    if (d) m.duracao[caminho] = d
  }
  for (const i of lote.imagens?.adicionar ?? []) {
    confere(i.arquivo)
    const a = await aspectoDe(i.arquivo)
    if (a) m.aspecto[i.arquivo] = a
    if (/\.(mp4|mov|webm|mkv|m4v)$/i.test(i.arquivo)) {
      const d = (await sondar(i.arquivo)).duracao
      if (d) m.duracao[i.arquivo] = d
    }
  }
  for (const c of lote.cenas ?? []) {
    if (c.clipe) confere(c.clipe)
    if (c.grid && typeof c.grid === 'object') confere(c.grid.clipe)
    // Camera livre: a folga depende do aspecto do clipe (o novo, se trocou).
    if (c.camera && typeof c.camera === 'object') {
      const s = arquivo.plan.scenes[Math.round(c.cena) - 1]
      const caminho = c.clipe ?? String((arquivo.images[(s?.['imageIndex'] as number) ?? -1] ?? {})['path'] ?? '')
      if (caminho && existsSync(caminho) && !m.aspecto[caminho]) {
        const a = await aspectoDe(caminho)
        if (a) m.aspecto[caminho] = a
      }
    }
  }
  return m
}

async function verCenas(arquivo: ArquivoDoProjeto, quais: number[]): Promise<Conteudo[]> {
  const cenas = arquivo.plan.scenes
  const numeros = (quais.length ? quais : cenas.map((_, k) => k + 1)).filter((n) => n >= 1 && n <= cenas.length)
  let avisoDoParallax = ''
  if (!numeros.length) throw new Error(`Nenhuma dessas cenas existe (o projeto tem ${cenas.length}).`)
  const ladrilhos: Ladrilho[] = numeros.map((n) => {
    const s = cenas[n - 1]!
    const img = arquivo.images[s['imageIndex'] as number] ?? {}
    const caminho = String(img['path'] ?? '')
    const foco = typeof img['focusX'] === 'number' ? img['focusX'] : 0.5
    const d = (s['end'] as number) - (s['start'] as number)
    const ss = typeof s['sourceStart'] === 'number' ? s['sourceStart'] : 0
    const imgB = typeof s['imageIndexB'] === 'number' ? arquivo.images[s['imageIndexB']] : undefined
    const grid = imgB ? ' grid' : ''
    // Camera livre: comeco, meio e fim do caminho (o movimento aparece); sem ela, comeco e fim.
    const livre = Boolean(s['camera']) || Boolean(imgB && s['cameraB'])
    const fracoes = livre ? [0, 0.5, 1] : [0, 1]
    const instante = (inicio: number, f: number): number => inicio + Math.min(Math.max(0.04, f * d), Math.max(0.05, d - 0.06))
    // GRID: as duas metades (1080x960 cada), cada uma com a conta dela (28/11: so desenhava a de cima, e com a conta da tela cheia).
    if (imgB) {
      const caminhoB = String(imgB['path'] ?? '')
      const focoB = typeof imgB['focusX'] === 'number' ? imgB['focusX'] : 0.5
      const ssB = typeof s['sourceStartB'] === 'number' ? s['sourceStartB'] : 0
      return {
        quadros: fracoes.map((f) => ({
          caminho,
          t: instante(ss, f),
          ...janelaDaMetade(s, foco, f, 'cima'),
          baixo: { caminho: caminhoB, t: instante(ssB, f), ...janelaDaMetade(s, focoB, f, 'baixo') },
        })),
        rotulo: `#${n} ${(s['start'] as number).toFixed(1)}s${grid}${livre ? ' cam' : ''}`,
      }
    }
    return {
      quadros: fracoes.map((f) => ({ caminho, t: instante(ss, f), ...janelaDaCena(s, foco, f) })),
      rotulo: `#${n} ${(s['start'] as number).toFixed(1)}s${grid}${livre ? ' cam' : ''}`,
    }
  })
  if (numeros.some((n) => cenas[n - 1]!['parallax'] || cenas[n - 1]!['parallaxB'])) avisoDoParallax = ' Cena em parallax: aqui aparece o clipe cru; o parallax so no ver_previa.'
  const saida: Conteudo[] = [texto(`Cenas ${numeros.join(', ')}: 1o e ultimo quadro de cada uma, no recorte 9:16 do video (grid: cima e baixo, cada metade 1080x960; linha amarela = a emenda).${avisoDoParallax}`)]
  const { colunas, porFolha } = gradeDaFolha(Math.max(...ladrilhos.map((l) => l.quadros.length)), ladrilhos.length)
  for (let g = 0; g < ladrilhos.length; g += porFolha) {
    saida.push({ type: 'image', mimeType: 'image/jpeg', data: await folha(ladrilhos.slice(g, g + porFolha), colunas) })
  }
  return saida
}

async function verClipe(caminho: string, focoX: number): Promise<Conteudo[]> {
  if (!existsSync(caminho)) throw new Error(`Arquivo nao existe: ${caminho}`)
  const dur = (await sondar(caminho)).duracao ?? 0
  if (!(dur > 0)) throw new Error('Nao consegui ler a duracao do clipe.')
  const n = 8
  const ts = Array.from({ length: n }, (_, k) => Math.min(dur - 0.05, 0.04 + (k * (dur - 0.1)) / (n - 1)))
  const cx = 0.158 + Math.min(1, Math.max(0, focoX)) * 0.684
  const ladrilhos: Ladrilho[] = ts.map((t) => ({ quadros: [{ caminho, t, cx, zoom: 1 }], rotulo: `${t.toFixed(2)}s` }))
  return [
    texto(`Clipe de ${dur.toFixed(2)} s, 8 quadros no recorte 9:16 com focoX ${focoX}.`),
    { type: 'image', mimeType: 'image/jpeg', data: await folha(ladrilhos, 8) },
  ]
}

interface ReconhecerDaJanela {
  jobId: string
  anime: string
  online: boolean
  grupos: { key: number; cenas: number; rostos: string[]; conhecido: boolean; figurante: boolean; palpite: string | null; sugestoes: string[] }[]
  elenco: { nome: string; foto: string | null }[]
}

/** reconhecer_personagens: iniciar/ver devolvem o resumo + as folhas; confirmar/cancelar, o resultado. */
async function reconhecerPersonagens(args: Record<string, unknown>): Promise<Conteudo[]> {
  const acao = String(args['acao'] ?? 'ver')
  const r = await pedirAJanela('reconhecer', args, 360_000)
  if (acao === 'confirmar' || acao === 'cancelar') return [json(r)]
  const d = r as ReconhecerDaJanela
  // A janela manda as URLs do servidor de midia local (127.0.0.1); o main baixa.
  const baixar = async (url: string | null): Promise<string | null> => {
    if (!url || !/^http:\/\/127\.0\.0\.1:\d+\//.test(url)) return null
    try {
      const resp = await fetch(url)
      return resp.ok ? Buffer.from(await resp.arrayBuffer()).toString('base64') : null
    } catch {
      return null
    }
  }
  const grupos = await Promise.all(
    d.grupos.map(async (g) => ({ ...g, rostos: (await Promise.all(g.rostos.map(baixar))).filter((x): x is string => x !== null) })),
  )
  const elenco = await Promise.all(d.elenco.map(async (e) => ({ nome: e.nome, foto: await baixar(e.foto) })))
  const imagens = await folhasDoReconhecer(grupos, elenco)
  return [
    json({
      jobId: d.jobId,
      anime: d.anime,
      elencoOnline: d.online,
      grupos: d.grupos.map((g) => ({ key: g.key, cenas: g.cenas, conhecido: g.conhecido, figurante: g.figurante, palpite: g.palpite, sugestoes: g.sugestoes })),
      elenco: d.elenco.map((e) => e.nome),
      folhas: `${imagens.length} imagens: os grupos (14 por folha) e por ultimo o elenco`,
    }),
    ...imagens.map((data) => ({ type: 'image' as const, mimeType: 'image/jpeg', data })),
  ]
}

interface ClipeDaBusca {
  caminho: string
  duracao: number
  [k: string]: unknown
}

/** A busca da janela + o MOVIMENTO de cada plano (medido aqui, com cache). */
async function buscarNaBiblioteca(args: Record<string, unknown>): Promise<unknown> {
  const limite = Math.min(200, Number(args['limite']) || 40)
  const ordenar = args['ordenar'] === 'movimento'
  const minMov = typeof args['minMovimento'] === 'number' ? args['minMovimento'] : null
  const minDur = typeof args['minDuracao'] === 'number' ? args['minDuracao'] : 0
  const medir = args['movimento'] !== false || ordenar || minMov !== null
  const filtra = ordenar || minMov !== null || minDur > 0
  const r = await pedirAJanela<{ total: number; clipes: ClipeDaBusca[] }>('biblioteca', { ...args, ...(filtra ? { ate: 3000 } : {}) }, 180_000)
  let clipes = r.clipes.filter((c) => c.duracao >= minDur)
  if (medir && movimento) {
    const v = await movimento.medir(clipes.map((c) => ({ caminho: c.caminho })))
    clipes = clipes.map((c, i) => ({ ...c, movimento: v[i] }))
  }
  if (minMov !== null) clipes = clipes.filter((c) => typeof c['movimento'] === 'number' && (c['movimento'] as number) >= minMov)
  if (ordenar) clipes.sort((a, b) => ((b['movimento'] as number | null) ?? -1) - ((a['movimento'] as number | null) ?? -1))
  // Sem o "plano" (e o nome do arquivo) e sem os campos vazios/falsos (personagens [], favorita false).
  return { total: filtra ? clipes.length : r.total, clipes: clipes.slice(0, limite).map(({ plano: _plano, ...c }) => semPadrao(c as Record<string, unknown>)) }
}

async function chamar(nome: string, argsCrus: Record<string, unknown>): Promise<Conteudo[]> {
  const args = await comCaminhosInteiros(nome, argsCrus)
  switch (nome) {
    case 'estado':
      return [json(await pedirAJanela('estado'))]
    case 'listar_cenas': {
      const { arquivo } = await projetoAberto()
      const de = typeof args['de'] === 'number' ? args['de'] : 1
      const ate = typeof args['ate'] === 'number' ? args['ate'] : Number.POSITIVE_INFINITY
      return [json(cenasEnxutas(resumoDasCenas(arquivo, de, ate)))]
    }
    case 'listar_faixas': {
      const { arquivo } = await projetoAberto()
      const r = (v: unknown): unknown => (typeof v === 'number' ? Math.round(v * 100) / 100 : v)
      return [
        json({
          sons: (arquivo.trilhas ?? []).map((t) => semPadrao({
            id: t['id'],
            arquivo: t['path'],
            faixa: `A${(t['faixa'] as number) + 1}`,
            em: r(t['at']),
            duracao: r(t['usarSec'] ?? (t['durationSec'] as number) - ((t['inicioSec'] as number) ?? 0)),
            arquivoDura: r(t['durationSec']),
            inicioSec: r(t['inicioSec'] ?? 0),
            usarSec: r(t['usarSec'] ?? null),
            ganhoDb: t['gainDb'],
            fadeInSec: r(t['fadeInSec'] ?? 0),
            fadeOutSec: r(t['fadeOutSec'] ?? 0),
            ducking: t['ducking'] ?? false,
            ...(((t['modulos'] as { recap?: { papel?: string } } | undefined)?.recap?.papel) ? { papel: (t['modulos'] as { recap: { papel: string } }).recap.papel } : {}),
          }, { inicioSec: 0, fadeInSec: 0, fadeOutSec: 0 })),
          imagens: (arquivo.sobreposicoes ?? []).map((o) => semPadrao({
            id: o['id'],
            arquivo: o['path'],
            tipo: o['tipo'],
            faixa: `V${(o['faixa'] as number) + 1}`,
            em: r(o['at']),
            duracao: r(o['usarSec'] ?? o['durationSec']),
            x: o['x'],
            y: o['y'],
            escala: o['escala'],
            rotacao: o['rotacao'],
            opacidade: o['opacidade'],
            fadeEntrada: o['fadeInSec'],
            fadeSaida: o['fadeOutSec'],
            efeito: o['efeito'],
            ...(o['cartao'] ? { cartao: o['cartao'] } : {}),
          }, { rotacao: 0, opacidade: 1, fadeEntrada: 0, fadeSaida: 0, efeito: 'nenhum' })),
        }),
      ]
    }
    case 'ver_cenas': {
      const { arquivo } = await projetoAberto()
      const quais = Array.isArray(args['cenas']) ? (args['cenas'] as unknown[]).map(Number).filter(Number.isFinite) : []
      return verCenas(arquivo, quais)
    }
    case 'ver_varios': {
      const caminhos = (Array.isArray(args['caminhos']) ? (args['caminhos'] as unknown[]).map(String) : []).slice(0, 48)
      if (!caminhos.length) throw new Error('Mande os caminhos dos clipes (ate 48).')
      const faltam = caminhos.filter((c) => !existsSync(c))
      if (faltam.length) throw new Error(`Nao existem: ${faltam.slice(0, 3).join(', ')}`)
      const momento = typeof args['momento'] === 'number' ? Math.min(1, Math.max(0, args['momento'])) : 0.5
      const duracoes = await Promise.all(caminhos.map(async (c) => (await sondar(c)).duracao))
      return [
        texto(`${caminhos.length} clipes, o quadro inteiro (16:9) em ${Math.round(momento * 100)}% de cada um. Numero = a posicao na lista.`),
        { type: 'image', mimeType: 'image/jpeg', data: await folhaDeVarios(caminhos, momento, duracoes) },
      ]
    }
    case 'ver_clipe':
      return verClipe(String(args['caminho'] ?? ''), typeof args['focoX'] === 'number' ? args['focoX'] : 0.5)
    case 'editar': {
      const { caminho, arquivo } = await projetoAberto()
      // "em" pode vir com as palavras que ele diz ali, como nos passos.
      const lote = ondesEmSegundos(args as LoteDeMudancas, CAMPOS_DE_INSTANTE, reguaDoArquivo(arquivo))
      const { arquivo: novo, feito } = aplicarLote(arquivo, lote, await medir(lote, arquivo))
      if (!feito.length) return [texto('Nada para mudar.')]
      await gravarEReabrir(caminho, novo)
      lembrar(caminho, arquivo)
      return [texto(`Feito e reaberto:\n- ${feito.join('\n- ')}`)]
    }
    case 'conferir': {
      const { caminho, arquivo } = await projetoAberto()
      const pular = Array.isArray(args['pular']) ? (args['pular'] as unknown[]).map(String) : []
      let personagens: Record<string, string[]> | undefined
      if (!pular.includes('personagens')) {
        const caminhos = arquivo.plan.scenes.flatMap((s) => [s['imageIndex'], s['imageIndexB']]).flatMap((i) => (typeof i === 'number' && arquivo.images[i] ? [String(arquivo.images[i]!['path'])] : []))
        const r = await pedirAJanela<{ biblioteca: boolean; personagens: Record<string, string[]> }>('personagens', { caminhos }, 180_000).catch(() => null)
        if (r?.biblioteca) personagens = r.personagens
      }
      const conferido = conferenciaEmTexto(await conferirComMedidas(arquivo, caminho, { pular, detalhes: args['detalhes'] === true, personagens, movimento, volume }))
      const curto = avisoDeVideoCurto(Number(arquivo.plan.scenes.at(-1)?.['end'] ?? 0), arquivo['formato'] === 'long' ? 'long' : 'short')
      return [texto(curto ? `ERRO: ${curto}.\n${conferido}` : conferido)]
    }
    case 'mescla': {
      const passos = Array.isArray(args['passos']) ? (args['passos'] as Record<string, unknown>[]) : []
      const muda = passos.some((p) => p['ver'] !== true)
      const antes = muda ? await projetoAberto() : null
      const r = await pedirAJanela<{ feitos: { ok: boolean }[] }>('mescla', { passos }, 600_000)
      if (antes && r.feitos.some((f) => f.ok)) lembrar(antes.caminho, antes.arquivo)
      return [json(r)]
    }
    case 'passos': {
      // As acoes do editor, sem reabrir (shared/passos.ts): falhou um, nada muda.
      const antes = await projetoAberto()
      const r = await pedirAJanela<{ feitos: { tipo: string; detalhe: string }[]; avisos: string[]; equilibrio: unknown }>('passos', args, 900_000)
      lembrar(antes.caminho, antes.arquivo)
      return [texto([...r.feitos.map((f, i) => `${i + 1}. ${f.detalhe}`), ...(r.avisos.length ? ['AVISOS:', ...r.avisos.map((a) => `- ${a}`)] : []), `equilibrio: ${JSON.stringify(r.equilibrio)}`].join('\n'))]
    }
    case 'ver_previa': {
      const tamanho = (args['tamanho'] === 'grande' || args['tamanho'] === 'inteiro' ? args['tamanho'] : 'folha') as TamanhoDaPrevia
      const deitado = (await projetoAberto()).arquivo['formato'] === 'long'
      const g = gradeDaPrevia(tamanho, deitado)
      const em = args['em'] === undefined ? [] : Array.isArray(args['em']) ? args['em'] : [args['em']]
      const escala = Math.min(1, g.largura / (deitado ? 1920 : 1080))
      const r = await pedirAJanela<{ quadros: { t: number; cena: number; fala: string; jpeg: Uint8Array }[] }>('previa', { ...args, em, escala }, 300_000)
      const folhas = await folhasDaPrevia(r.quadros.map((q) => ({ jpeg: q.jpeg, rotulo: `${q.t.toFixed(2)} s  c${q.cena}${q.fala ? `  ${q.fala}` : ''}` })), tamanho, deitado)
      return [texto(`${r.quadros.length} quadros finais, como no MP4 (instante, cena, o que ele diz ali).`), ...folhas.map((data): Conteudo => ({ type: 'image', mimeType: 'image/jpeg', data }))]
    }
    case 'pecas': {
      const r = await pedirAJanela<{
        imagem: { placa: string; recorte: string; contorno: string; caixa: unknown; toca: unknown; rosto: unknown; largura: number; altura: number } | null
        fundo: string | null
        seguido: { pontos: { t: number; x: number; y: number; confianca: number }[]; confianca: number; perdeuEm: number | null } | null
        avisos: string[]
      }>('pecas', args, 300_000)
      const avisos = r.avisos.length ? `\nAVISOS:\n- ${r.avisos.join('\n- ')}` : ''
      if (r.seguido) {
        const { pontos, confianca } = r.seguido
        const deitado = (await projetoAberto()).arquivo['formato'] === 'long'
        const marcos = [...new Set([0, 0.2, 0.4, 0.6, 0.8, 1].map((f) => pontos[Math.round(f * (pontos.length - 1))]!))]
        const v = await pedirAJanela<{ quadros: { t: number; jpeg: Uint8Array }[] }>('previa', { em: marcos.map((m) => m.t), escala: gradeDaPrevia('folha', deitado).largura / (deitado ? 1920 : 1080) }, 300_000)
        const vistos = await Promise.all(v.quadros.map(async (q, i) => ({ jpeg: await comMira(q.jpeg, marcos[i]?.x ?? 0, marcos[i]?.y ?? 0), rotulo: `${q.t.toFixed(2)} s  ${Math.round((marcos[i]?.confianca ?? 0) * 100)}%` })))
        return [
          texto(`Seguido de ${pontos[0]!.t} a ${pontos.at(-1)!.t} s, confianca minima ${confianca}.${avisos}\n[t do video, x, y na tela, confianca]:\n${JSON.stringify(pontos.map((q) => [q.t, q.x, q.y, q.confianca]))}`),
          ...(await folhasDaPrevia(vistos, 'folha', deitado)).map((data): Conteudo => ({ type: 'image', mimeType: 'image/jpeg', data })),
        ]
      }
      const i = r.imagem!
      const { placa, recorte, contorno, caixa, toca, rosto, largura, altura } = i
      const data = await folhaDasPecas([{ caminho: placa, rotulo: 'a cena parada' }, ...(recorte ? [{ caminho: recorte, rotulo: 'o personagem' }] : []), ...(r.fundo ? [{ caminho: r.fundo, rotulo: 'o fundo sem ele' }] : [])])
      return [texto(`${JSON.stringify({ placa, recorte, contorno, fundo: r.fundo, caixa, toca, rosto, largura, altura }, null, 1)}${avisos}`), { type: 'image', mimeType: 'image/jpeg', data }]
    }
    case 'desenho': {
      const deitado = (await projetoAberto()).arquivo['formato'] === 'long'
      const tamanho: TamanhoDaPrevia = args['tamanho'] === 'grande' ? 'grande' : 'folha'
      const r = await pedirAJanela<{
        fotos: { t: number; jpeg: Uint8Array; fala: string }[]
        momentos: Record<string, number>
        trechos: { de: number; ate: number }[]
        avisos: string[]
        gravados: string[]
        feito: { feitos: { tipo: string; detalhe: string }[] } | null
      }>('desenho', { ...args, escala: gradeDaPrevia(tamanho, deitado).largura / (deitado ? 1920 : 1080) }, 600_000)
      const onde = r.trechos.length ? `Trecho: ${r.trechos.map((t) => `${t.de.toFixed(2)}-${t.ate.toFixed(2)} s`).join(', ')}. em = ${JSON.stringify(r.momentos)}` : ''
      const avisos = r.avisos.length ? `\nAVISOS:\n- ${r.avisos.join('\n- ')}` : ''
      if (r.fotos.length > 0) {
        const folhas = await folhasDaPrevia(r.fotos.map((f) => ({ jpeg: f.jpeg, rotulo: `${f.t.toFixed(2)} s${f.fala ? `  ${f.fala}` : ''}` })), tamanho, deitado)
        return [texto(`Fotos do desenho (nada foi gravado). ${onde}${avisos}`), ...folhas.map((data): Conteudo => ({ type: 'image', mimeType: 'image/jpeg', data }))]
      }
      return [texto(`${r.gravados.length ? `Gravado e no vídeo, num Ctrl+Z: ${r.gravados.join(' | ')}` : 'Nada foi gravado.'} ${onde}${r.feito ? `\n- ${r.feito.feitos.map((f) => f.detalhe).join('\n- ')}` : ''}${avisos}`)]
    }
    case 'palavras':
      return [texto(await pedirAJanela<string>('palavras', args, 600_000))]
    case 'dividir_cena': {
      const pedido = args as unknown as PedidoDeDivisao
      if (typeof pedido.cena !== 'number' || (typeof pedido.em !== 'number' && typeof pedido.em !== 'string')) {
        throw new Error('Mande {cena, em} (em = segundos no video ou a palavra).')
      }
      if (pedido.clipe && !existsSync(pedido.clipe)) throw new Error(`Arquivo nao existe: ${pedido.clipe}`)
      const { caminho, arquivo } = await projetoAberto()
      const r = dividirCena(arquivo, pedido)
      await gravarEReabrir(caminho, r.arquivo)
      lembrar(caminho, arquivo)
      return [texto(`Feito e reaberto: ${r.feito}${r.avisos.length ? `\n- ${r.avisos.join('\n- ')}` : ''}`)]
    }
    case 'desfazer': {
      const { caminho } = await projetoAberto()
      const h = historico.get(caminho)
      const antes = h?.pop()
      if (!antes) throw new Error('Nada para desfazer (o desfazer guarda os "editar" desde que o Dangai abriu).')
      await gravarEReabrir(caminho, antes)
      return [texto(`Desfeito. Restam ${h!.length} passos.`)]
    }
    case 'buscar_na_biblioteca':
      return [json(await buscarNaBiblioteca(args))]
    case 'presets_de_legenda':
      return [json(await pedirAJanela('legenda', args))]
    case 'buscar_fala': {
      const texto = String(args['texto'] ?? '').trim()
      if (!texto) throw new Error('Diga as palavras da fala (texto).')
      const lista = arquivosDaBusca(
        Array.isArray(args['arquivos']) ? (args['arquivos'] as unknown[]).map(String) : [],
        typeof args['pasta'] === 'string' && args['pasta'] ? args['pasta'] : null,
      )
      if (!lista.length) throw new Error('Mande os episodios (.mkv) ou as legendas (.ass/.srt) em "arquivos", ou uma "pasta".')
      const idioma = typeof args['idioma'] === 'string' ? args['idioma'] : undefined
      const achados = []
      const semLegenda: string[] = []
      for (const arq of lista) {
        if (!existsSync(arq)) throw new Error(`Nao achei: ${arq}`)
        const falas = await falasDoArquivo(arq, idioma)
        if (!falas.length) semLegenda.push(arq)
        achados.push(...procurarNasFalas(arq, falas, texto))
      }
      const limite = typeof args['limite'] === 'number' ? args['limite'] : 30
      return [json({ total: achados.length, achados: achados.slice(0, limite), semLegenda })]
    }
    case 'listar_episodios':
      return [json(await pedirAJanela('episodios'))]
    case 'reconhecer_personagens':
      return reconhecerPersonagens(args)
    case 'episodios_extras':
      return [json(await pedirAJanela('recap', { ...args, op: 'extras' }))]
    case 'cenas_do_recap':
      return [json(await pedirAJanela('recap', { ...args, op: 'ver' }))]
    case 'escolher_cenas_do_recap':
      return [json(await pedirAJanela('recap', { ...args, op: 'escolher' }))]
    case 'abrir_projeto': {
      const caminho = String(args['caminho'] ?? '')
      if (!/\.dangai$/i.test(caminho) || !existsSync(caminho)) throw new Error(`Nao achei o projeto: ${caminho}`)
      await pedirAJanela('abrir', { caminho })
      return [json(await pedirAJanela('estado'))]
    }
    default:
      throw new Error(`Ferramenta desconhecida: ${nome}`)
  }
}

async function ligar(ctx: ContextoDoModulo): Promise<void> {
  if (servidor) return
  erroAoSubir = null
  const cfg = ctx.config().modulo as ConfigDoClaude
  try {
    senha(ctx)
    servidor = await subirServidor(cfg.porta, () => ctx.chave('senha'), ctx.versaoDoApp, chamar)
  } catch (e) {
    erroAoSubir = e instanceof Error ? e.message : String(e)
  }
  ctx.enviar(C.estado, estado(ctx))
}

async function desligar(ctx: ContextoDoModulo): Promise<void> {
  movimento?.gravar()
  volume?.gravar()
  const s = servidor
  servidor = null
  for (const [id, p] of pendentes) {
    clearTimeout(p.timer)
    p.reject(new Error('O modulo Claude foi desligado.'))
    pendentes.delete(id)
  }
  if (s) await s.fechar()
  ctx.enviar(C.estado, estado(ctx))
}

export const claude: ModuloDoMain = {
  id: 'claude',
  nome: 'Claude (MCP)',
  descricao: 'Deixa o Claude Code editar o projeto aberto: ler as cenas, ver o recorte 9:16 e mudar enquadramento, entrada, efeito, sons e setas.',
  beta: true,
  ligadoPorPadrao: false,
  camposDeChave: ['senha'],
  config: {
    padrao: configSchema.parse({}),
    coerce: (raw) => configSchema.parse(raw ?? {}),
    paraRenderer: (c) => c,
    validarPatch: (patch, atual) => configSchema.parse({ ...(atual as ConfigDoClaude), ...((patch ?? {}) as object) }),
  },

  configurar(ctx) {
    ctxGuardado = ctx
    carregarPastas(ctx.pasta('dados'))
    movimento = CacheDeMovimento.na(ctx.pasta('dados'))
    volume = cacheDeVolume(ctx.pasta('dados'))
  },

  registrarIpc(ctx) {
    ctx.handle<[RespostaDoClaude], null>(C.resposta, async (r) => {
      const p = pendentes.get(r.id)
      if (p) {
        clearTimeout(p.timer)
        pendentes.delete(r.id)
        if (r.ok) p.resolve(r.resultado)
        else p.reject(new Error(r.erro ?? 'erro na janela'))
      }
      return null
    })
    ctx.handle<[], EstadoDoServidor>(C.estado, async () => estado(ctx))
    ctx.handle<[], EstadoDoServidor>(C.novaSenha, async () => {
      ctx.salvarChave('senha', randomBytes(18).toString('base64url'))
      return estado(ctx)
    })
  },

  ligar,
  desligar,

  async antesDeSair() {
    movimento?.gravar()
    volume?.gravar()
    if (servidor) await servidor.fechar()
    servidor = null
  },
}
