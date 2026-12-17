import { useEffect, useRef } from 'react'
import { AlignCenter, AlignLeft, AlignRight, CaseUpper } from 'lucide-react'
import { TEXTO_PADRAO, type SobreposicaoSalva, type TextoDoClipe } from '@shared/contract'
import { useProject } from '@/store/project'
import { resolverFonte } from '@/store/projeto/estilo'
import { Botaozinho, Coluna, Deslizante, Grupo, Linha, Segmentos } from './painel'
import { EscolherFonte } from './EscolherFonte'
import { SeletorDeCor } from './SeletorDeCor'

/**
 * (2.21) O PAINEL DO TEXTO LIVRE: o que esta escrito, a letra, a cor, o
 * contorno, a tarja de fundo e como ele aparece. A posicao, o tamanho, o giro,
 * os fades e as transicoes sao os do clipe (as outras colunas do inspetor).
 *
 * Os ESTILOS PRONTOS sao os que mais aparecem em recap: branco com contorno,
 * amarelo de destaque, tarja preta, tarja branca, vermelho de alerta.
 */
const ESTILOS: { nome: string; patch: Partial<TextoDoClipe>; amostra: { cor: string; fundo?: string; contorno?: string } }[] = [
  {
    nome: 'Clássico',
    patch: { cor: '#ffffff', contorno: 8, corDoContorno: '#000000', sombra: 0.5, fundo: false },
    amostra: { cor: '#ffffff', contorno: '#000000' },
  },
  {
    nome: 'Destaque',
    patch: { cor: '#ffd400', contorno: 8, corDoContorno: '#000000', sombra: 0.5, fundo: false },
    amostra: { cor: '#ffd400', contorno: '#000000' },
  },
  {
    nome: 'Tarja preta',
    patch: { cor: '#ffffff', contorno: 0, sombra: 0, fundo: true, corDoFundo: '#000000', opacidadeDoFundo: 0.78 },
    amostra: { cor: '#ffffff', fundo: '#000000' },
  },
  {
    nome: 'Tarja branca',
    patch: { cor: '#111111', contorno: 0, sombra: 0, fundo: true, corDoFundo: '#ffffff', opacidadeDoFundo: 0.95 },
    amostra: { cor: '#111111', fundo: '#ffffff' },
  },
  {
    nome: 'Alerta',
    patch: { cor: '#ff2d3a', contorno: 8, corDoContorno: '#ffffff', sombra: 0.6, fundo: false },
    amostra: { cor: '#ff2d3a', contorno: '#ffffff' },
  },
]

export function TextoEdit({ o, alvos }: { o: SobreposicaoSalva; alvos: readonly string[] }) {
  const ajustarUm = useProject((s) => s.ajustarSobreposicao)
  const fontes = useProject((s) => s.fontes)
  const fontesDoPc = useProject((s) => s.fontesDoPc)
  const t = o.texto ?? TEXTO_PADRAO
  const campo = useRef<HTMLTextAreaElement | null>(null)

  /*
   * TEXTO NOVO JA PEDE A ESCRITA: o "Texto" que ele nasce com fica todo
   * escolhido no campo, entao e so digitar por cima.
   */
  useEffect(() => {
    const el = campo.current
    if (!el || t.conteudo !== TEXTO_PADRAO.conteudo) return
    el.focus()
    el.select()
    // So quando troca de clipe: escrever nao pode roubar a selecao do campo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [o.id])

  /** A mudanca vale para todos os TEXTOS escolhidos (os outros clipes ficam de fora). */
  const mudar = (patch: Partial<TextoDoClipe>): void => {
    const todos = useProject.getState().sobreposicoes
    const ids = alvos.length > 0 ? alvos : [o.id]
    for (const id of ids) {
      const x = todos.find((y) => y.id === id)
      if (!x || x.tipo !== 'texto') continue
      // O conteudo e de cada um: so o principal muda o que esta escrito.
      if (patch.conteudo !== undefined && id !== o.id) continue
      const novo = { ...(x.texto ?? TEXTO_PADRAO), ...patch }
      ajustarUm(id, {
        texto: novo,
        ...(patch.conteudo !== undefined
          ? { fileName: novo.conteudo.split(/\r?\n/)[0]?.slice(0, 40) || 'Texto' }
          : {}),
      })
    }
  }

  const fonte = t.fonte ? resolverFonte(t.fonte, fontes, fontesDoPc) : null
  const bolinha = 'size-6 shrink-0 rounded-full border border-line-strong'

  return (
    <>
      <Coluna>
        <Grupo titulo="Texto">
          <textarea
            ref={campo}
            value={t.conteudo}
            onChange={(e) => mudar({ conteudo: e.target.value })}
            onKeyDown={(e) => {
              // Esc sai do campo (e o proximo Esc solta o clipe, como sempre).
              if (e.key === 'Escape') e.currentTarget.blur()
            }}
            rows={3}
            spellCheck={false}
            placeholder="Escreva o texto"
            aria-label="O texto"
            className="w-full resize-y rounded-sm border border-line bg-elevated px-2 py-1.5 text-[13px] leading-snug text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
          />
          <EscolherFonte
            de={{
              fonte,
              estilo: { negrito: t.negrito, italico: t.italico, forcarNegrito: false },
              escolher: (nome) => mudar({ fonte: nome ?? '' }),
              mudarEstilo: (p) =>
                mudar({ ...(p.negrito !== undefined ? { negrito: p.negrito } : {}), ...(p.italico !== undefined ? { italico: p.italico } : {}) }),
              semForcar: true,
            }}
          />
          <Linha label="Tamanho">
            <Deslizante
              valor={t.tamanho}
              min={20}
              max={320}
              step={1}
              padrao={TEXTO_PADRAO.tamanho}
              texto={`${Math.round(t.tamanho)}`}
              onChange={(v) => mudar({ tamanho: v })}
              digitar={{ numero: Math.round(t.tamanho), aplicar: (n) => mudar({ tamanho: Math.min(600, Math.max(8, n)) }) }}
            />
          </Linha>
          <Linha label="Cor">
            <SeletorDeCor cor={t.cor} onChange={(cor) => mudar({ cor })} titulo="Cor do texto" className={bolinha} style={{ background: t.cor }} />
            <div className="flex flex-1 justify-end gap-1">
              <Segmentos
                opcoes={[
                  { valor: 'esquerda' as const, rotulo: <AlignLeft size={12} strokeWidth={1.75} />, title: 'Alinhar à esquerda' },
                  { valor: 'centro' as const, rotulo: <AlignCenter size={12} strokeWidth={1.75} />, title: 'Centralizar' },
                  { valor: 'direita' as const, rotulo: <AlignRight size={12} strokeWidth={1.75} />, title: 'Alinhar à direita' },
                ]}
                ativo={(v) => t.alinhar === v}
                onChange={(alinhar) => mudar({ alinhar })}
              />
              <Botaozinho active={t.maiusculas} onClick={() => mudar({ maiusculas: !t.maiusculas })} title="Tudo em maiúsculas">
                <CaseUpper size={13} strokeWidth={1.5} />
              </Botaozinho>
            </div>
          </Linha>
          <Linha label="Largura" title="Até onde a linha vai antes de quebrar, em % da largura do vídeo">
            <Deslizante
              valor={t.largura}
              min={0.2}
              max={1}
              step={0.01}
              padrao={TEXTO_PADRAO.largura}
              texto={`${Math.round(t.largura * 100)}%`}
              onChange={(v) => mudar({ largura: v })}
            />
          </Linha>
          <Linha label="Entrelinha">
            <Deslizante
              valor={t.entrelinha}
              min={0.8}
              max={1.8}
              step={0.05}
              padrao={TEXTO_PADRAO.entrelinha}
              texto={t.entrelinha.toFixed(2)}
              onChange={(v) => mudar({ entrelinha: v })}
            />
          </Linha>
        </Grupo>
      </Coluna>

      <Coluna>
        <Grupo titulo="Estilos prontos">
          <div className="grid grid-cols-3 gap-1.5">
            {ESTILOS.map((e) => (
              <button
                key={e.nome}
                type="button"
                onClick={() => mudar(e.patch)}
                title={`Estilo ${e.nome}`}
                className="flex h-12 flex-col items-center justify-center gap-0.5 rounded-sm border border-line bg-[#2a2a2e] hover:border-line-strong"
              >
                <span
                  className="rounded-[3px] px-1.5 text-[15px] font-black leading-tight"
                  style={{
                    color: e.amostra.cor,
                    background: e.amostra.fundo,
                    WebkitTextStroke: e.amostra.contorno ? `3px ${e.amostra.contorno}` : undefined,
                    paintOrder: 'stroke fill',
                  }}
                >
                  Aa
                </span>
                <span className="text-[9px] text-ink-3">{e.nome}</span>
              </button>
            ))}
          </div>
        </Grupo>
      </Coluna>
      <Coluna>
        <Grupo titulo="Contorno e sombra">
          <Linha label="Contorno">
            <SeletorDeCor
              cor={t.corDoContorno}
              onChange={(corDoContorno) => mudar({ corDoContorno })}
              titulo="Cor do contorno"
              className={bolinha}
              style={{ background: t.corDoContorno }}
            />
            <Deslizante
              valor={t.contorno}
              min={0}
              max={24}
              step={0.5}
              padrao={TEXTO_PADRAO.contorno}
              texto={t.contorno > 0 ? `${t.contorno}` : 'sem'}
              onChange={(v) => mudar({ contorno: v })}
            />
          </Linha>
          <Linha label="Sombra">
            <Deslizante
              valor={t.sombra}
              min={0}
              max={1}
              step={0.05}
              padrao={TEXTO_PADRAO.sombra}
              texto={t.sombra > 0 ? `${Math.round(t.sombra * 100)}%` : 'sem'}
              onChange={(v) => mudar({ sombra: v })}
            />
          </Linha>
        </Grupo>
        <Grupo titulo="Fundo">
          <Linha label="Tarja" title="Uma faixa atrás de cada linha do texto">
            <Botaozinho active={t.fundo} onClick={() => mudar({ fundo: !t.fundo })}>
              {t.fundo ? 'Com tarja' : 'Sem tarja'}
            </Botaozinho>
            {t.fundo && (
              <SeletorDeCor
                cor={t.corDoFundo}
                onChange={(corDoFundo) => mudar({ corDoFundo })}
                titulo="Cor da tarja"
                className={bolinha}
                style={{ background: t.corDoFundo }}
              />
            )}
          </Linha>
          {t.fundo && (
            <Linha label="Opacidade">
              <Deslizante
                valor={t.opacidadeDoFundo}
                min={0.1}
                max={1}
                step={0.05}
                padrao={TEXTO_PADRAO.opacidadeDoFundo}
                texto={`${Math.round(t.opacidadeDoFundo * 100)}%`}
                onChange={(v) => mudar({ opacidadeDoFundo: v })}
              />
            </Linha>
          )}
        </Grupo>
        <Grupo titulo="Animação do texto">
          <Segmentos
            opcoes={[
              { valor: 'nenhuma' as const, rotulo: 'Nenhuma', title: 'Aparece de uma vez' },
              { valor: 'digitar' as const, rotulo: 'Digitando', title: 'Letra a letra, como se alguém digitasse' },
              { valor: 'palavras' as const, rotulo: 'Palavras', title: 'Uma palavra de cada vez' },
              { valor: 'pop' as const, rotulo: 'Pop', title: 'Cresce com um pulinho' },
            ]}
            ativo={(v) => t.animacao === v}
            onChange={(animacao) => mudar({ animacao })}
          />
        </Grupo>
      </Coluna>
    </>
  )
}
