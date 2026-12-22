import { Type, VolumeX, Volume2 } from 'lucide-react'
import { JEITOS_DO_TEXTO, type IdDoJeito } from '@shared/texto'
import { dicaDoAtalho } from '@/store/atalhos'
import { alternarMusica, daMusica } from '@/store/musica'
import { useProject } from '@/store/project'
import { porTextoNaPalavra } from '@/store/texto-na-palavra'
import { botaoDaBarra } from './barra'
import { MenuDaBarra } from './MenuDaBarra'

/** (2.31) Os botoes da linha do tempo que nasceram da mescla do Long Form: o texto na palavra e a musica que para. */

/** Cada jeito em miniatura, com a cara que ele tem no video. */
export const AMOSTRA_DO_JEITO: Readonly<Record<IdDoJeito, React.ReactNode>> = {
  gigante: <span className="block origin-center scale-y-[2.1] text-[12px] font-black leading-none text-white">ASTA</span>,
  brilho: (
    <span className="text-[10px] font-extrabold tracking-tight text-white" style={{ textShadow: '0 0 5px #fff, 0 0 12px #ffffffaa' }}>
      o <span style={{ color: '#ffd400', textShadow: '0 0 5px #ffd400, 0 0 12px #ffd400aa' }}>poder</span>
    </span>
  ),
  preto: <span className="grid size-full place-items-center bg-black text-[9px] font-extrabold text-white">e aí...</span>,
  maquina: <span className="grid size-full place-items-center bg-black font-mono text-[9px] text-white">sozin▌</span>,
}

export function BotaoDoTexto() {
  const add = useProject((s) => s.addTexto)
  const pode = useProject((s) => s.audio !== null && s.render === null)
  const dica = dicaDoAtalho('texto')
  return (
    <MenuDaBarra
      id="texto"
      nome="Texto"
      disabled={!pode}
      dica="Texto por cima do vídeo: simples, ou a palavra que está sendo dita na agulha"
      icone={<Type size={14} strokeWidth={1.5} />}
      itens={[
        { id: 'simples', nome: 'Texto simples', dica: 'Um título ou destaque, na agulha', atalho: dica || undefined, amostra: <span className="text-[13px] font-bold text-white">Aa</span>, fazer: () => add() },
        ...JEITOS_DO_TEXTO.map((j) => ({ id: j.id, nome: j.nome, dica: j.dica, amostra: AMOSTRA_DO_JEITO[j.id], fazer: () => void porTextoNaPalavra(j.id) })),
      ]}
    />
  )
}

export function BotaoDaMusica() {
  // So muda quando a agulha entra ou sai de um silencio: a linha do tempo nao se redesenha a cada quadro.
  const estado = useProject(daMusica)
  const pode = useProject((s) => s.audio !== null && s.render === null)
  const dica = dicaDoAtalho('pararMusica')
  const voltar = estado === 'voltar'
  return (
    <button
      type="button"
      data-botao="musica"
      disabled={!pode || estado === 'nada'}
      onClick={alternarMusica}
      aria-label={voltar ? 'Voltar a música' : 'Parar a música'}
      title={
        (voltar ? 'Voltar a música: fecha este silêncio' : 'Parar a música: silêncio da agulha até a frase acabar, e ela volta sozinha no ponto certo. Puxe as bordas para mudar o tamanho.') +
        (dica ? ` (${dica})` : '')
      }
      className={botaoDaBarra(voltar ? 'ligado' : 'normal')}
    >
      {voltar ? <Volume2 size={14} strokeWidth={1.5} /> : <VolumeX size={14} strokeWidth={1.5} />}
      <span className="nome-do-botao">{voltar ? 'Voltar música' : 'Parar música'}</span>
    </button>
  )
}
