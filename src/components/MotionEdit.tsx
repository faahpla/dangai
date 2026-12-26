import { useEffect, useMemo, useRef } from 'react'
import { CaseUpper, Dices, Feather, MessageSquareText, Pipette, Play, ScanFace, Shuffle } from 'lucide-react'
import { tocaDaSobreposicao, type SobreposicaoSalva } from '@shared/contract'
import { falaDoMotion, INFO_DO_MODELO, MODELOS_DE_MOTION, novoMotion, temBotaoProprio, type MotionDoClipe } from '@shared/motion'
import {
  ACABAMENTOS,
  COMPOSICOES,
  ENTRADAS,
  ESTILOS,
  estiloDe,
  FUNDOS,
  MARCAS,
  NOMES_DO_ESTILO,
  novaSemente,
  outroEstilo,
} from '@shared/estilo-do-motion'
import { corDaCenaEm, deixarClean, falaEntre, lembrarJeito, lugarDoMotion, nomeDoMotion, rostoEm } from '@/store/motion'
import { ehDeAnime } from '@shared/anime'
import { ehClean } from '@shared/clean'
import { versaoClean } from '@shared/equilibrio'
import { useProject } from '@/store/project'
import { resolverFonte } from '@/store/projeto/estilo'
import { EscolherFonte } from './EscolherFonte'
import { Botaozinho, Coluna, Deslizante, Grupo, Linha, Segmentos } from './painel'
import { SeletorDeCor } from './SeletorDeCor'

/**
 * (2.24) O PAINEL DA CENA DE MOTION: o que esta escrito, a letra, as cores e o
 * ritmo. A posicao, o tamanho e os quadros-chave sao os do clipe (as outras
 * colunas do inspetor), como no texto livre.
 */
const campo =
  'w-full resize-y rounded-sm border border-line bg-elevated px-2 py-1.5 text-[13px] leading-snug text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none'
const bolinha = 'size-6 shrink-0 rounded-full border border-line-strong'

/** Toca o clipe desde o comeco dele: e como se ve uma entrada. */
export function VerAnimacao({ o }: { o: SobreposicaoSalva }) {
  return (
    <Botaozinho
      onClick={() => {
        const s = useProject.getState()
        s.setPlayhead(o.at)
        s.setPlaying(true)
      }}
      title="Toca o vídeo a partir do começo deste clipe"
    >
      <Play size={11} strokeWidth={1.75} />
      Ver a animação
    </Botaozinho>
  )
}

/** (2.26) A cena forte vira a versao pequena dela, com o mesmo texto. */
export function DeixarClean({ o }: { o: SobreposicaoSalva }) {
  if (!o.motion || !versaoClean(o.motion)) return null
  return (
    <Botaozinho onClick={() => void deixarClean(o.id)} title="O mesmo texto na versão leve, e o vídeo continua. Ctrl+Z volta.">
      <Feather size={11} strokeWidth={1.75} />
      Deixar leve
    </Botaozinho>
  )
}

/** A legenda mora no meio da tela: por padrao ela sai enquanto o motion ou o cartao aparece. */
export function LegendaDoClipe({ valor, onChange }: { valor: boolean; onChange: (v: boolean) => void }) {
  return (
    <Botaozinho active={valor} onClick={() => onChange(!valor)} title="A legenda some enquanto isto está na tela e volta depois">
      {valor ? 'Sai enquanto isto aparece' : 'Continua na tela'}
    </Botaozinho>
  )
}

export function MotionEdit({ o, alvos }: { o: SobreposicaoSalva; alvos: readonly string[] }) {
  const ajustarUm = useProject((s) => s.ajustarSobreposicao)
  const fontes = useProject((s) => s.fontes)
  const fontesDoPc = useProject((s) => s.fontesDoPc)
  /*
   * A AGULHA NA ENTRADA: o texto ainda nao apareceu, e com o video parado a
   * tela fica vazia enquanto ele escreve. O painel diz isso e oferece o pulo;
   * quem move a agulha e o clique dele.
   */
  const cedo = useProject((s) => !s.playing && s.playhead >= o.at - 0.02 && s.playhead < o.at + Math.min(1, tocaDaSobreposicao(o) * 0.4))
  const titulo = useRef<HTMLTextAreaElement | null>(null)
  const m = o.motion ?? novoMotion('titulo')
  const info = INFO_DO_MODELO[m.modelo]

  // Motion novo ja pede a escrita: o exemplo fica escolhido, e so digitar por cima.
  useEffect(() => {
    const el = titulo.current
    if (!el || m.titulo !== info.exemplo.titulo) return
    el.focus()
    el.select()
    // So quando troca de clipe: escrever nao pode roubar a selecao do campo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [o.id])

  /** Aparencia vale para todos os motions escolhidos; o texto e o modelo, so para o principal. */
  const mudar = (patch: Partial<MotionDoClipe>): void => {
    const soDele = patch.titulo !== undefined || patch.apoio !== undefined || patch.extra !== undefined || patch.modelo !== undefined
    const todos = useProject.getState().sobreposicoes
    for (const id of soDele || alvos.length === 0 ? [o.id] : alvos) {
      const x = todos.find((y) => y.id === id)
      if (x?.tipo !== 'motion') continue
      const novo = { ...(x.motion ?? m), ...patch }
      ajustarUm(id, { motion: novo, fileName: nomeDoMotion(novo) })
    }
    lembrarJeito(patch)
  }

  const usaPalavras = m.modelo !== 'numero' && m.modelo !== 'versus' && m.modelo !== 'lugar'
  const toca = tocaDaSobreposicao(o)
  const palavras = useProject((s) => s.transcript?.words)
  const casou = useMemo(() => falaDoMotion({ ...m, naFala: true }, o.at, toca, palavras ?? []) !== null, [m, o.at, toca, palavras])
  const temRosto = useProject((s) => s.rosto !== null)
  const estilo = estiloDe(m)

  /** Um chip por opcao, com o nome e a dica de cada uma. */
  const escolher = <K extends 'composicao' | 'entrada' | 'acabamento' | 'marca' | 'fundo'>(campoDele: K, rotulo: string, opcoes: readonly MotionDoClipe[K][]): React.ReactNode => (
    <Linha label={rotulo}>
      <div className="flex min-w-0 flex-1 flex-wrap gap-1">
        {opcoes.map((x) => {
          const n = (NOMES_DO_ESTILO[campoDele] as Record<string, { nome: string; dica: string }>)[x]!
          return (
            <Botaozinho key={x} active={m[campoDele] === x} onClick={() => mudar({ [campoDele]: x } as Partial<MotionDoClipe>)} title={n.dica}>
              {n.nome}
            </Botaozinho>
          )
        })}
      </div>
    </Linha>
  )

  const fonte = m.fonte ? resolverFonte(m.fonte, fontes, fontesDoPc) : null
  const escrever = (chave: 'titulo' | 'apoio' | 'extra', rotulo: string, linhas: number): React.ReactNode => (
    <label className="flex flex-col gap-1">
      <span className="text-[11px] text-ink-3">{rotulo}</span>
      <textarea
        ref={chave === 'titulo' ? titulo : undefined}
        value={m[chave]}
        onChange={(e) => mudar({ [chave]: e.target.value })}
        onKeyDown={(e) => {
          if (e.key === 'Escape') e.currentTarget.blur()
        }}
        rows={linhas}
        maxLength={chave === 'extra' ? 40 : chave === 'titulo' ? 400 : 1000}
        spellCheck={false}
        aria-label={rotulo}
        className={campo}
      />
    </label>
  )

  return (
    <>
      <Coluna>
        <Grupo titulo={info.nome} acao={<span className="flex gap-1"><DeixarClean o={o} /><VerAnimacao o={o} /></span>}>
          {cedo && (
            <div className="flex items-center justify-between gap-2 rounded-sm bg-elevated px-2 py-1.5">
              <span className="text-[11px] leading-snug text-ink-2">A agulha está na entrada: o texto ainda está aparecendo.</span>
              <Botaozinho
                onClick={() => useProject.getState().setPlayhead(o.at + tocaDaSobreposicao(o) * 0.7)}
                title="Leva a agulha até o texto inteiro na tela"
              >
                Ir ao texto pronto
              </Botaozinho>
            </div>
          )}
          {info.campos.extra && escrever('extra', info.campos.extra, 1)}
          {escrever('titulo', info.campos.titulo, m.modelo === 'citacao' ? 4 : 2)}
          {info.campos.apoio && escrever('apoio', info.campos.apoio, m.modelo === 'lista' ? 5 : 2)}
          {usaPalavras && palavras && palavras.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              <Botaozinho
                onClick={() => {
                  const fala = falaEntre(o.at, o.at + toca)
                  if (fala) mudar(m.modelo === 'lista' ? { apoio: fala.split(/(?<=[.,;:!?])\s+/).join('\n'), naFala: true } : { titulo: fala, naFala: true })
                }}
                title="Escreve aqui o que você fala enquanto este clipe toca, e cada palavra entra na hora da voz"
              >
                <MessageSquareText size={11} strokeWidth={1.75} /> Escrever o que eu falo aqui
              </Botaozinho>
              <Botaozinho active={m.naFala} onClick={() => mudar({ naFala: !m.naFala })} title="Cada palavra aparece quando você a diz">
                Entrar junto com a voz
              </Botaozinho>
            </div>
          )}
          {usaPalavras && m.naFala && !casou && (
            <p className="text-[11px] leading-snug text-ink-3">Você não diz isto neste trecho: as palavras entram em fila, sem esperar a voz.</p>
          )}
          {m.modelo !== 'numero' && (
            <p className="text-[11px] leading-snug text-ink-3">Ponha *entre asteriscos* a palavra que deve sair na cor de destaque.</p>
          )}
        </Grupo>
        <Grupo titulo="Trocar o modelo" dica="O que está escrito continua; só o desenho e o movimento mudam.">
          <div className="flex flex-wrap gap-1">
            {MODELOS_DE_MOTION.filter((x) => !ehDeAnime(x) && !ehClean(x) && !temBotaoProprio(x)).map((x) => (
              <Botaozinho key={x} active={m.modelo === x} onClick={() => mudar({ modelo: x })} title={INFO_DO_MODELO[x].dica}>
                {INFO_DO_MODELO[x].nome}
              </Botaozinho>
            ))}
          </div>
        </Grupo>
      </Coluna>

      <Coluna>
        <Grupo
          titulo="Estilo"
          dica="Um clique muda a letra, a entrada e o desenho juntos. Dá para misturar: mude qualquer linha depois."
          acao={
            <span className="flex gap-1">
              <Botaozinho onClick={() => mudar({ ...outroEstilo(estilo ? [estilo] : [], Math.random()).estilo, semente: novaSemente() })} title="Troca por outro estilo">
                <Shuffle size={11} strokeWidth={1.75} /> Outro
              </Botaozinho>
              <Botaozinho onClick={() => mudar({ semente: novaSemente() })} title="O mesmo estilo com outro desenho: inclinação, traços e ordem diferentes">
                <Dices size={11} strokeWidth={1.75} /> Variar
              </Botaozinho>
            </span>
          }
        >
          <div className="flex flex-wrap gap-1">
            {ESTILOS.map((e) => (
              <Botaozinho key={e.id} active={estilo === e.id} onClick={() => mudar(e.estilo)} title={e.dica}>
                {e.nome}
              </Botaozinho>
            ))}
          </div>
          {m.modelo !== 'versus' && escolher('composicao', 'Lugar', m.modelo === 'titulo' || m.modelo === 'capitulo' ? COMPOSICOES : COMPOSICOES.filter((x) => x !== 'solta'))}
          {usaPalavras && escolher('entrada', 'Entrada', ENTRADAS)}
          {escolher('acabamento', 'Letra', usaPalavras ? ACABAMENTOS : ACABAMENTOS.filter((x) => x !== 'papel'))}
          {usaPalavras && escolher('marca', 'Destaque', MARCAS)}
          {escolher('fundo', 'Fundo', FUNDOS)}
          <Linha label="Desenho" title="Anime é desenhado de 2 em 2 ou de 3 em 3 quadros. Liso parece computador.">
            <Segmentos
              opcoes={[
                { valor: 1, rotulo: 'Liso', title: 'Um desenho por quadro, com rastro de movimento' },
                { valor: 2, rotulo: 'Anime', title: 'Um desenho a cada 2 quadros' },
                { valor: 3, rotulo: 'Recortado', title: 'Um desenho a cada 3 quadros' },
              ]}
              ativo={(v) => m.passos === v}
              onChange={(passos) => mudar({ passos })}
            />
          </Linha>
          {temRosto && (
            <Botaozinho
              onClick={() => {
                const t = useProject.getState().playhead
                const em = t >= o.at && t < o.at + toca ? t : o.at + 0.01
                const l = lugarDoMotion(m.modelo, em)
                ajustarUm(o.id, { x: l.x, y: l.y, motion: { ...m, largura: l.largura, ...(l.composicao ? { composicao: l.composicao } : {}), ...(l.tamanho ? { tamanho: Math.min(m.tamanho, l.tamanho) } : {}) } })
              }}
              title={(rostoEm(o.at + 0.01) ?? 'nenhum') === 'nenhum' ? 'Volta o motion para o lugar dele' : 'Põe o motion onde ele não tampa o seu rosto neste bloco'}
            >
              <ScanFace size={11} strokeWidth={1.75} /> Tirar de cima do meu rosto
            </Botaozinho>
          )}
        </Grupo>
      </Coluna>

      <Coluna>
        <Grupo titulo="Aparência" dica="As cores, a letra e o ritmo que você escolher viram os do próximo motion.">
          <Linha label="Texto">
            <SeletorDeCor cor={m.cor} onChange={(cor) => mudar({ cor })} titulo="Cor do texto" className={bolinha} style={{ background: m.cor }} />
            <span className="flex-1" />
            <Botaozinho active={m.maiusculas} onClick={() => mudar({ maiusculas: !m.maiusculas })} title="Tudo em maiúsculas">
              <CaseUpper size={13} strokeWidth={1.5} />
            </Botaozinho>
          </Linha>
          <Linha label="Destaque">
            <SeletorDeCor
              cor={m.corDeDestaque}
              onChange={(corDeDestaque) => mudar({ corDeDestaque })}
              titulo="Cor de destaque"
              className={bolinha}
              style={{ background: m.corDeDestaque }}
            />
            <Botaozinho
              onClick={() => void corDaCenaEm(o.at + Math.min(0.3, toca / 2)).then((cor) => cor && mudar({ corDeDestaque: cor }))}
              title="A cor mais viva da cena que toca atrás"
            >
              <Pipette size={11} strokeWidth={1.75} /> Da cena
            </Botaozinho>
            {(m.modelo === 'capitulo' || m.acabamento === 'contorno' || m.acabamento === 'papel' || m.fundo === 'reticula') && (
              <>
                <span className="ml-3 text-[11px] text-ink-3">{m.modelo === 'capitulo' ? 'Painel' : 'Fundo'}</span>
                <SeletorDeCor
                  cor={m.corDoFundo}
                  onChange={(corDoFundo) => mudar({ corDoFundo })}
                  titulo="Cor do fundo"
                  className={bolinha}
                  style={{ background: m.corDoFundo }}
                />
              </>
            )}
          </Linha>
          <EscolherFonte
            de={{
              fonte,
              padrao: 'Inter (a do Dangai)',
              estilo: { negrito: m.negrito, italico: m.italico, forcarNegrito: false },
              escolher: (nome) => mudar({ fonte: nome ?? '' }),
              mudarEstilo: (p) =>
                mudar({ ...(p.negrito !== undefined ? { negrito: p.negrito } : {}), ...(p.italico !== undefined ? { italico: p.italico } : {}) }),
              semForcar: true,
            }}
          />
          <Linha label="Tamanho" title="O tamanho da letra dentro do modelo">
            <Deslizante
              valor={m.tamanho}
              min={0.5}
              max={1.8}
              step={0.01}
              padrao={1}
              texto={`${Math.round(m.tamanho * 100)}%`}
              onChange={(tamanho) => mudar({ tamanho })}
            />
          </Linha>
          {m.modelo !== 'capitulo' && (
            <Linha label="Escurecer" title="Quanto o vídeo atrás escurece, para o texto ler bem">
              <Deslizante
                valor={m.escurecer}
                min={0}
                max={1}
                step={0.01}
                padrao={info.exemplo.escurecer ?? 0.35}
                texto={`${Math.round(m.escurecer * 100)}%`}
                onChange={(escurecer) => mudar({ escurecer })}
              />
            </Linha>
          )}
        </Grupo>
        <Grupo titulo="Movimento do texto">
          <Linha label="Legenda">
            <LegendaDoClipe
              valor={o.semLegenda ?? false}
              onChange={(semLegenda) => {
                for (const id of alvos.length > 0 ? alvos : [o.id]) ajustarUm(id, { semLegenda })
              }}
            />
          </Linha>
          <Linha label="Ritmo" title="A pressa da entrada: 1x é o normal">
            <Deslizante
              valor={m.ritmo}
              min={0.5}
              max={2}
              step={0.05}
              padrao={1}
              texto={`${m.ritmo.toFixed(2).replace('.', ',')}x`}
              onChange={(ritmo) => mudar({ ritmo })}
            />
          </Linha>
          {m.modelo !== 'capitulo' && (
            <Linha label="Saída">
              <Botaozinho active={m.sair} onClick={() => mudar({ sair: !m.sair })} title="Desligado, o texto some no corte">
                {m.sair ? 'Sai animado' : 'Some no corte'}
              </Botaozinho>
            </Linha>
          )}
        </Grupo>
      </Coluna>
    </>
  )
}
