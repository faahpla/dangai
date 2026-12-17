import { useEffect, useRef } from 'react'
import { MessageSquareText, PanelLeft, PanelRight } from 'lucide-react'
import { cleanSemLegenda, cleanTemLado, ehClean, lugarDoClean, MODELOS_CLEAN, type ModeloClean } from '@shared/clean'
import { tocaDaSobreposicao, type SobreposicaoSalva } from '@shared/contract'
import { INFO_DO_MODELO, type MotionDoClipe } from '@shared/motion'
import { falaEntre, lembrarClean, nomeDoMotion } from '@/store/motion'
import { useProject } from '@/store/project'
import { LegendaDoClipe, VerAnimacao } from './MotionEdit'
import { Botaozinho, Coluna, Deslizante, Grupo, Linha, Segmentos } from './painel'
import { SeletorDeCor } from './SeletorDeCor'

/**
 * (2.26) O PAINEL DE UM CLEAN. Curto de proposito: o texto, a pagina e a cor.
 * Nao ha estilo, entrada nem ritmo para escolher -- o movimento e de cada peca,
 * e e isso que faz o video parecer de um editor so.
 */
const campo =
  'w-full resize-y rounded-sm border border-line bg-elevated px-2 py-1.5 text-[13px] leading-snug text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none'
const bolinha = 'size-6 shrink-0 rounded-full border border-line-strong'

export function CleanEdit({ o, motion: m, alvos }: { o: SobreposicaoSalva; motion: MotionDoClipe; alvos: readonly string[] }) {
  const ajustarUm = useProject((s) => s.ajustarSobreposicao)
  const temFala = useProject((s) => (s.transcript?.words.length ?? 0) > 0)
  const titulo = useRef<HTMLTextAreaElement | null>(null)
  const modelo = m.modelo as ModeloClean
  const info = INFO_DO_MODELO[modelo]
  const toca = tocaDaSobreposicao(o)

  // Clean novo ja pede a escrita: o exemplo fica escolhido, e so digitar por cima.
  useEffect(() => {
    const el = titulo.current
    if (!el || m.titulo !== info.exemplo.titulo) return
    el.focus()
    el.select()
    // So quando troca de clipe: escrever nao pode roubar a selecao do campo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [o.id])

  const mudar = (patch: Partial<MotionDoClipe>): void => {
    const soDele = patch.titulo !== undefined || patch.apoio !== undefined || patch.extra !== undefined
    const todos = useProject.getState().sobreposicoes
    for (const id of soDele || alvos.length === 0 ? [o.id] : alvos) {
      const x = todos.find((y) => y.id === id)
      if (x?.tipo !== 'motion' || !x.motion || !ehClean(x.motion.modelo)) continue
      const novo = { ...x.motion, ...patch }
      ajustarUm(id, { motion: novo, fileName: nomeDoMotion(novo) })
    }
    lembrarClean(patch)
  }

  const escrever = (chave: 'titulo' | 'apoio' | 'extra', rotulo: string): React.ReactNode => (
    <label className="flex flex-col gap-1">
      <span className="text-[11px] text-ink-3">{rotulo}</span>
      <textarea
        ref={chave === 'titulo' ? titulo : undefined}
        value={m[chave]}
        onChange={(e) => mudar({ [chave]: e.target.value })}
        onKeyDown={(e) => {
          if (e.key === 'Escape') e.currentTarget.blur()
        }}
        rows={1}
        maxLength={chave === 'extra' ? 40 : 200}
        spellCheck={false}
        aria-label={rotulo}
        className={campo}
      />
    </label>
  )

  /** Outro clean com o mesmo texto, no mesmo instante. */
  const trocar = (novo: ModeloClean): void => {
    const motion: MotionDoClipe = { ...m, modelo: novo, ...(novo === 'passo' && m.extra.trim() === '' ? { extra: '1/3' } : {}) }
    ajustarUm(o.id, { motion, fileName: nomeDoMotion(motion), semLegenda: cleanSemLegenda(novo), x: 0, y: lugarDoClean(novo) })
  }

  return (
    <>
      <Coluna>
        <Grupo titulo={info.nome} acao={<VerAnimacao o={o} />}>
          {escrever('titulo', info.campos.titulo)}
          {info.campos.apoio && escrever('apoio', info.campos.apoio)}
          {info.campos.extra && escrever('extra', info.campos.extra)}
          {modelo === 'palavra' && temFala && (
            <div className="flex">
              <Botaozinho
                onClick={() => {
                  const fala = falaEntre(o.at, o.at + toca)
                  if (fala) mudar({ titulo: fala })
                }}
                title="Escreve aqui o que você fala enquanto este clipe toca"
              >
                <MessageSquareText size={11} strokeWidth={1.75} /> Escrever o que eu falo aqui
              </Botaozinho>
            </div>
          )}
          <p className="text-[11px] leading-snug text-ink-3">
            {modelo === 'apontar'
              ? 'Arraste o círculo na prévia até o detalhe: a câmera vai junto.'
              : modelo === 'palavra'
                ? 'Com uma troca de cena perto do fim do clipe, a câmera entra na letra numa cena e sai na outra.'
                : modelo === 'nome'
                  ? 'Ponha *entre asteriscos* a palavra que deve sair na cor da cena.'
                  : info.dica}
          </p>
        </Grupo>
        <Grupo titulo="Trocar por" dica="O texto continua; muda o movimento.">
          <div className="flex flex-wrap gap-1">
            {MODELOS_CLEAN.map((x) => (
              <Botaozinho key={x} active={modelo === x} onClick={() => x !== modelo && trocar(x)} title={INFO_DO_MODELO[x].dica}>
                {INFO_DO_MODELO[x].nome}
              </Botaozinho>
            ))}
          </div>
        </Grupo>
      </Coluna>

      <Coluna>
        <Grupo titulo="Aparência" dica="A página clara ou escura vale para os próximos também. A cor sai de cada cena.">
          {modelo !== 'apontar' && (
            <Linha label="Página">
              <Segmentos
                opcoes={[
                  { valor: 'clara' as const, rotulo: 'Clara' },
                  { valor: 'escura' as const, rotulo: 'Escura' },
                ]}
                ativo={(v) => (m.pagina ?? 'clara') === v}
                onChange={(pagina) => mudar({ pagina })}
              />
            </Linha>
          )}
          <Linha label="Cores">
            <SeletorDeCor cor={m.corDeDestaque} onChange={(corDeDestaque) => mudar({ corDeDestaque })} titulo="Cor de destaque" className={bolinha} style={{ background: m.corDeDestaque }} />
            {modelo !== 'apontar' && (
              <>
                <SeletorDeCor cor={m.cor} onChange={(cor) => mudar({ cor })} titulo="O claro: a página, ou a letra na página escura" className={bolinha} style={{ background: m.cor }} />
                <SeletorDeCor cor={m.corDoFundo} onChange={(corDoFundo) => mudar({ corDoFundo })} titulo="O escuro: a letra, ou a página escura" className={bolinha} style={{ background: m.corDoFundo }} />
              </>
            )}
          </Linha>
          <Linha label={modelo === 'apontar' ? 'Círculo' : 'Abertura'}>
            <Deslizante valor={m.tamanho} min={0.6} max={1.5} step={0.01} padrao={1} texto={`${Math.round(m.tamanho * 100)}%`} onChange={(tamanho) => mudar({ tamanho })} />
          </Linha>
          {cleanTemLado(modelo) && (
            <Linha label="Lado">
              <Segmentos
                opcoes={[
                  { valor: 'esquerda' as const, rotulo: <PanelLeft size={12} strokeWidth={1.75} />, title: 'Abre na esquerda' },
                  { valor: 'direita' as const, rotulo: <PanelRight size={12} strokeWidth={1.75} />, title: 'Abre na direita (no celular, é o lado dos botões)' },
                ]}
                ativo={(v) => (m.composicao === 'direita' ? 'direita' : 'esquerda') === v}
                onChange={(composicao) => mudar({ composicao })}
              />
            </Linha>
          )}
          <Linha label="Legenda">
            <LegendaDoClipe
              valor={o.semLegenda ?? false}
              onChange={(semLegenda) => {
                for (const id of alvos.length > 0 ? alvos : [o.id]) ajustarUm(id, { semLegenda })
              }}
            />
          </Linha>
        </Grupo>
      </Coluna>
    </>
  )
}
