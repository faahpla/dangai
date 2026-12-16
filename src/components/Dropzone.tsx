import { motion } from "motion/react";
import {
  ArrowDownToLine,
  ArrowRight,
  AudioWaveform,
  BookOpen,
  Captions,
  Clapperboard,
  Combine,
  Download,
  FolderOpen,
  History,
  Library as LibraryIcon,
  Loader2,
  Puzzle,
  RectangleHorizontal,
  RectangleVertical,
  ScanFace,
  Scissors,
  Sparkles,
  Tv,
  X,
} from "lucide-react";
import { Fragment, useEffect, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { BotoesDosModulosNaTelaInicial, useModulosLigados } from "@/modulos";
import { useProject } from "@/store/project";
import { classifyFile } from "@shared/channels";
import { useRecentes } from "@/store/recentes";
import { FORMATOS, medidasDo, type Formato } from "@shared/contract";
import { CartaoRecente, rotulosDoRecente } from "./CartaoRecente";
import { PrepararODangai } from "./PrepararODangai";
import { useResumoDeManga } from "@/store/resumo-de-manga";
import { useJuntar } from "@/store/juntar-projetos";
import { useCortar } from "@/store/cortar-episodios";
import { abrirAcervo } from "@/components/acervo/Acervo";

interface DropzoneProps {
  isDragging: boolean;
}

/**
 * A TELA INICIAL. "Tem como melhorar essa interface de inicio do programa?
 * Talvez separar as coisas por nichos e deixar mais intuitivo, com uma
 * hierarquia melhor... to sentindo muito confuso e atropelado."
 *
 * A hierarquia, de cima para baixo:
 * 1. a acao principal -- soltar a narracao (a janela inteira aceita o arquivo;
 *    a area grande so mostra onde). E o comeco de anime E de manga;
 * 2. os NICHOS, cada um no seu cartao, com o que so ele tem: Anime (a
 *    Biblioteca), Corte de Cenas (o AnCut), Vídeo pronto (legendar, upscale) e
 *    os Módulos ligados;
 * 3. os projetos recentes.
 * O formato (Short ou Long form) fica no cabecalho: e uma escolha de antes de
 * comecar, que vale para qualquer nicho.
 */
export function Dropzone({ isDragging }: DropzoneProps) {
  const busy = useProject((s) => s.busy);
  // Um botao de modulo (o "Gerar recap") com o arquivo em cima dele: a area
  // de soltar do nucleo se apaga, para nao parecer que vai cair nela.
  const [alvoDeModulo, setAlvoDeModulo] = useState(false);
  /*
   * O CARTAO DE NICHO com o arquivo em cima (Anime, Mangá, Vídeo pronto).
   * "Quero poder usar o drag e drop na categoria que eu for fazer": a janela
   * inteira ja aceitava o arquivo, mas so a area de cima acendia, e soltar no
   * cartao parecia nao valer. Agora o cartao acende e diz o que vai acontecer,
   * e a area de cima se apaga enquanto isso.
   */
  const [cartao, setCartao] = useState<Cartao | null>(null);
  const destaque = isDragging && !alvoDeModulo && cartao === null;
  useEffect(() => {
    if (!isDragging) {
      setAlvoDeModulo(false);
      setCartao(null);
    }
  }, [isDragging]);
  const alvo: PropsDoAlvo = { arrastando: isDragging, cartao, definirCartao: setCartao };

  return (
    <div className="relative h-full w-full">
      <div className="h-full w-full overflow-y-auto">
        <div className="mx-auto flex min-h-full w-full max-w-[1200px] flex-col gap-6 pb-2">
          <header className="flex shrink-0 items-center gap-4">
            <div className="flex min-w-0 flex-col">
              <span className="text-[20px] font-semibold tracking-tight text-ink">Dangai</span>
              <span className="text-[12px] text-ink-3">Do material bruto ao vídeo pronto</span>
            </div>
            <span className="flex-1" />
            {busy === null && <EscolhaDeFormato />}
          </header>

          <Recuperar />

          <AreaDeSoltar destaque={destaque} />

          {busy === null && (
            <section className="enter flex shrink-0 flex-col gap-3">
              <h2 className="text-[11px] font-medium uppercase tracking-wide text-ink-3">Por onde começar</h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <NichoAnime {...alvo} />
                <NichoCorteDeCenas {...alvo} />
                <NichoVideoPronto {...alvo} />
                <NichoModulos arrastando={isDragging} definirAlvo={setAlvoDeModulo} />
              </div>
              <MangaDiscreto />
            </section>
          )}

          <Recentes />
        </div>
      </div>
      <PrepararODangai />
    </div>
  );
}

/** Os cartoes de nicho que aceitam arquivo solto em cima. */
type Cartao = "anime" | "cortes" | "video";

interface PropsDoAlvo {
  /** Algo sendo arrastado por cima da janela (o useFileDrop). */
  arrastando: boolean;
  /** O cartao com o arquivo em cima agora. */
  cartao: Cartao | null;
  definirCartao: Dispatch<SetStateAction<Cartao | null>>;
}

type ManipuladoresDeSoltar = Pick<
  React.HTMLAttributes<HTMLElement>,
  "onDragEnter" | "onDragLeave" | "onDragOver" | "onDrop"
>;

/**
 * UM LUGAR DE SOLTAR ARQUIVO: acende quando o arquivo entra e chama `aoSoltar`
 * com os caminhos. Se `aoSoltar` devolver true, o arquivo e dele e nao desce
 * para o soltar da janela inteira (que comecaria um projeto com ele); false
 * deixa descer.
 *
 * Entrar num filho (icone, botao) dispara leave no pai: conta a profundidade.
 * O arraste cancelado fora da janela zera tudo pelo `arrastando`.
 */
function useSoltar(
  arrastando: boolean,
  aoAcender: (aceso: boolean) => void,
  aoSoltar: (caminhos: string[]) => boolean,
): ManipuladoresDeSoltar {
  const profundidade = useRef(0);
  useEffect(() => {
    if (!arrastando) profundidade.current = 0;
  }, [arrastando]);
  return {
    onDragEnter: (event) => {
      if (!event.dataTransfer.types.includes("Files")) return;
      profundidade.current += 1;
      if (profundidade.current === 1) aoAcender(true);
    },
    onDragLeave: () => {
      if (profundidade.current === 0) return;
      profundidade.current -= 1;
      if (profundidade.current === 0) aoAcender(false);
    },
    onDragOver: (event) => {
      if (!event.dataTransfer.types.includes("Files")) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "copy";
    },
    onDrop: (event) => {
      profundidade.current = 0;
      aoAcender(false);
      const caminhos = Array.from(event.dataTransfer.files)
        .map((f) => window.dangai.pathForFile(f))
        .filter((p): p is string => Boolean(p));
      if (caminhos.length === 0) return;
      if (aoSoltar(caminhos)) {
        event.preventDefault();
        event.stopPropagation();
      }
    },
  };
}

/** O cartao inteiro como lugar de soltar: acende com ele, apaga sem tirar o de outro. */
function useCartaoDeSoltar(
  id: Cartao,
  { arrastando, cartao, definirCartao }: PropsDoAlvo,
  aoSoltar: (caminhos: string[]) => boolean,
): { aceso: boolean; manipuladores: ManipuladoresDeSoltar } {
  const manipuladores = useSoltar(
    arrastando,
    // Ao passar de um cartao para o outro, o "entrou" do novo chega antes do
    // "saiu" do velho: apagar so se ainda for este.
    (aceso) => definirCartao((atual) => (aceso ? id : atual === id ? null : atual)),
    aoSoltar,
  );
  return { aceso: arrastando && cartao === id, manipuladores };
}

/** As etapas do caminho de sempre, para ele saber o que vem depois de soltar. */
const ETAPAS = ["Áudio", "Roteiro", "Cenas", "Edição"] as const;

/**
 * A ACAO PRINCIPAL: soltar a narracao. Clicar abre o dialogo; soltar em
 * qualquer lugar da janela tambem vale (useFileDrop) -- aqui so se mostra onde.
 */
function AreaDeSoltar({ destaque }: { destaque: boolean }) {
  const ingest = useProject((s) => s.ingest);
  const busy = useProject((s) => s.busy);

  const pick = async () => {
    const result = await window.dangai.pickFiles();
    if (result.ok && result.value.length > 0) await ingest(result.value, undefined, "dialogo");
  };

  return (
    <button
      type="button"
      onClick={pick}
      disabled={busy !== null}
      className={[
        "group relative flex min-h-[200px] w-full shrink-0 flex-col items-center justify-center gap-4 overflow-hidden rounded-lg px-6 py-8",
        "border border-dashed transition-colors duration-200 ease-dangai",
        destaque ? "border-accent bg-accent-dim" : "border-line-strong bg-surface hover:border-accent/50",
        busy !== null ? "flex-1" : "",
      ].join(" ")}
    >
      {/* O brilho do fundo: o que puxa o olho primeiro na tela. */}
      <span
        aria-hidden
        className={[
          "pointer-events-none absolute -top-24 left-1/2 h-64 w-[640px] -translate-x-1/2 rounded-full blur-3xl transition-opacity duration-300",
          destaque ? "opacity-100" : "opacity-60 group-hover:opacity-90",
        ].join(" ")}
        style={{ background: "radial-gradient(closest-side, var(--color-accent-glow), transparent)" }}
      />
      <motion.div
        animate={{ scale: destaque ? 1.03 : 1 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        className="relative flex flex-col items-center gap-4"
      >
        {busy !== null ? (
          <span className="flex items-center gap-3 text-[20px] font-medium text-ink">
            <Loader2 size={20} className="animate-spin text-accent" />
            {busy}
          </span>
        ) : (
          <>
            <span
              className={[
                "grid size-12 place-items-center rounded-full border transition-colors duration-200",
                destaque ? "border-accent bg-accent text-white" : "border-accent/40 bg-accent-dim text-accent",
              ].join(" ")}
            >
              <AudioWaveform size={22} strokeWidth={1.75} />
            </span>
            <span className="flex flex-col items-center gap-1.5">
              <span className={["text-[26px] font-semibold tracking-tight transition-colors", destaque ? "text-accent" : "text-ink"].join(" ")}>
                {destaque ? "Pode soltar" : "Solte a narração para começar"}
              </span>
              <span className="text-[13px] text-ink-3">
                Ou clique para escolher. Imagens, clipes e o roteiro (.txt) também entram por aqui.
              </span>
            </span>
            <span className="flex items-center gap-1.5">
              {ETAPAS.map((e, i) => (
                <Fragment key={e}>
                  {i > 0 && <ArrowRight size={11} strokeWidth={1.75} className="text-ink-3/60" />}
                  <span className="rounded-full border border-line bg-elevated px-2.5 py-0.5 text-[11px] text-ink-2">
                    {i + 1}. {e}
                  </span>
                </Fragment>
              ))}
            </span>
          </>
        )}
      </motion.div>
    </button>
  );
}

/** O dialogo de escolher arquivos, com o mesmo caminho de soltar (a narracao abre a etapa de Audio). */
function useEscolherNarracao(): () => Promise<void> {
  const ingest = useProject((s) => s.ingest);
  return async () => {
    const result = await window.dangai.pickFiles();
    if (result.ok && result.value.length > 0) await ingest(result.value, undefined, "dialogo");
  };
}

/** Um nicho: o icone com a cor dele, o nome, para que serve e o que da para fazer. */
function Nicho({
  icone: Icone,
  cor,
  titulo,
  subtitulo,
  children,
  rodape,
  soltar,
}: {
  icone: typeof Tv;
  /** Classes de cor do icone (texto e fundo). */
  cor: string;
  titulo: string;
  subtitulo: string;
  children: ReactNode;
  rodape?: ReactNode;
  /**
   * O cartao aceita arquivo solto em cima. Com `dica`, ele se cobre com o
   * recado do que vai acontecer; sem, quem mostra sao os proprios botoes (o
   * Vídeo pronto, que tem dois destinos).
   */
  soltar?: { aceso: boolean; manipuladores: ManipuladoresDeSoltar; dica?: string };
}) {
  const aceso = soltar?.aceso === true;
  return (
    <div
      {...soltar?.manipuladores}
      className={[
        "relative flex min-w-0 flex-col gap-3 rounded-lg border bg-surface p-4 transition-colors",
        aceso ? "border-accent" : "border-line hover:border-line-strong",
      ].join(" ")}
    >
      <div className="flex items-center gap-3">
        <span className={["grid size-9 shrink-0 place-items-center rounded-md", cor].join(" ")}>
          <Icone size={17} strokeWidth={1.75} />
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="text-[14px] font-semibold text-ink">{titulo}</span>
          <span className="truncate text-[12px] text-ink-3">{subtitulo}</span>
        </span>
      </div>
      <div className="flex flex-col gap-1.5">{children}</div>
      {rodape && <p className="mt-auto text-[11px] leading-snug text-ink-3">{rodape}</p>}
      {aceso && soltar?.dica && (
        /*
         * O RECADO POR CIMA DO CARTAO, sem pegar o mouse: o arraste continua
         * sendo do cartao, e o recado so diz o que acontece ao soltar.
         */
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-lg bg-surface/[0.97] px-5 text-center">
          <span className="grid size-10 place-items-center rounded-full bg-accent text-white">
            <ArrowDownToLine size={18} strokeWidth={1.75} />
          </span>
          <span className="text-[14px] font-semibold text-accent">Solte aqui: {titulo}</span>
          <span className="text-[12px] leading-snug text-ink-2">{soltar.dica}</span>
        </div>
      )}
    </div>
  );
}

/** Um botao de dentro do cartao: o principal (cheio) ou os outros. */
function Acao({
  icone: Icone,
  principal = false,
  aceso = false,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  icone: typeof Tv;
  principal?: boolean;
  /** O arquivo arrastado esta em cima dele: soltar faz o que ele faz. */
  aceso?: boolean;
}) {
  return (
    <button
      type="button"
      {...props}
      className={[
        "flex w-full items-center gap-2 rounded-sm border px-3 py-2 text-left text-[12px] transition-colors duration-150 disabled:opacity-40",
        aceso
          ? "border-accent bg-accent font-medium text-white"
          : principal
            ? "border-accent/60 bg-accent-dim text-ink hover:bg-accent/20"
            : "border-line bg-elevated text-ink-2 hover:border-line-strong hover:text-ink",
      ].join(" ")}
    >
      <Icone
        size={14}
        strokeWidth={1.5}
        className={aceso ? "shrink-0 text-white" : principal ? "shrink-0 text-accent" : "shrink-0 text-ink-3"}
      />
      <span className="flex min-w-0 flex-1 items-center gap-2">{children}</span>
    </button>
  );
}

/** ANIME: curiosidades e recaps -- a narracao dele com as cenas da Biblioteca. */
function NichoAnime(alvo: PropsDoAlvo) {
  const comecarComRosto = useProject((s) => s.comecarComRosto);
  const openLibrary = useProject((s) => s.openLibrary);
  const ingest = useProject((s) => s.ingest);
  const escolher = useEscolherNarracao();
  // O mesmo caminho de soltar na area de cima: a narracao abre a etapa de Audio.
  const soltar = useCartaoDeSoltar("anime", alvo, (caminhos) => {
    void ingest(caminhos, undefined, "soltar");
    return true;
  });
  return (
    <Nicho
      icone={Tv}
      cor="bg-accent-dim text-accent"
      titulo="Anime"
      subtitulo="Curiosidades e recaps"
      rodape="Você edita o áudio, sincroniza o roteiro e escolhe as cenas de cada frase."
      soltar={{ ...soltar, dica: "A narração abre no Áudio. Depois vêm o roteiro e as cenas da Biblioteca." }}
    >
      <Acao icone={FolderOpen} principal onClick={() => void escolher()} title="Escolher a narração (e, se quiser, o roteiro .txt). Também dá para soltar o arquivo em cima deste cartão.">
        Começar com a narração
      </Acao>
      <Acao
        icone={ScanFace}
        onClick={() => void comecarComRosto()}
        title="Você se filmou falando o roteiro: os cortes do áudio cortam o vídeo junto, e depois você escolhe onde aparece você e onde aparece o anime"
      >
        Começar com o meu rosto
      </Acao>
      <Acao icone={LibraryIcon} onClick={() => void openLibrary(true)} title="Procurar cenas na biblioteca (Ctrl+B)">
        Biblioteca de cenas
      </Acao>
    </Nicho>
  );
}

/**
 * (2.23) CORTE DE CENAS: o AnCut dentro do Dangai, num cartao proprio. "Separa
 * o cortar episodio do anime... nao se resume so a anime, tem filmes tbm." O
 * video (episodio, filme, serie) vira as cenas da Biblioteca; o Acervo mostra o
 * que ja foi cortado e quem aparece. Soltar videos aqui ja os poe na fila.
 */
function NichoCorteDeCenas(alvo: PropsDoAlvo) {
  const soltar = useCartaoDeSoltar("cortes", alvo, (caminhos) => {
    const videos = caminhos.filter((p) => classifyFile(p) === "video");
    if (videos.length === 0) return false;
    const cortar = useCortar.getState();
    cortar.abrir("arquivos");
    void cortar.adicionar(videos);
    return true;
  });
  return (
    <Nicho
      icone={Scissors}
      cor="bg-violet-400/10 text-violet-300"
      titulo="Corte de Cenas"
      subtitulo="Episódios, filmes e séries"
      rodape="O vídeo vira cenas na Biblioteca, com os personagens marcados — o mesmo corte do AnCut."
      soltar={{ ...soltar, dica: "Os vídeos entram na fila para cortar em cenas." }}
    >
      <Acao icone={Scissors} principal onClick={() => useCortar.getState().abrir("arquivos")} title="Escolher episódios ou filmes para cortar em cenas (ou solte os vídeos em cima deste cartão)">
        Cortar episódios e filmes
      </Acao>
      <Acao icone={Download} onClick={() => useCortar.getState().abrir("link")} title="Baixar um vídeo por link (YouTube etc.) e cortar como B-roll">
        Baixar B-roll por link
      </Acao>
      <Acao icone={LibraryIcon} onClick={() => abrirAcervo("animes")} title="O que você já cortou, o que falta cortar, os personagens e o pacote de elenco (a Biblioteca do AnCut)">
        Acervo e personagens
      </Acao>
    </Nicho>
  );
}

/**
 * MANGA, DISCRETO (2.23): "deixa esse de mangá sem tanto destaque, é uma função
 * que não uso no momento". Uma linha so embaixo dos cartoes, com o Resumo com
 * IA a um clique. Para quem ja gravou, o caminho e o de sempre (soltar a
 * narracao; a etapa do Roteiro reconhece o .txt do resumo).
 */
function MangaDiscreto() {
  const abrir = useResumoDeManga((s) => s.abrir);
  const temRascunho = useResumoDeManga((s) => s.resumo !== null);
  return (
    <div className="flex items-center gap-2 text-[12px] text-ink-3">
      <BookOpen size={13} strokeWidth={1.5} className="shrink-0" />
      <span>Mangá:</span>
      <button
        type="button"
        onClick={() => void abrir()}
        title={temRascunho ? "Continuar o resumo de mangá que ficou no meio" : "A IA lê os capítulos e escreve o roteiro, com os quadrinhos de cada frase"}
        className="flex items-center gap-1.5 rounded-sm px-1.5 py-0.5 text-ink-2 hover:bg-white/5 hover:text-ink"
      >
        <Sparkles size={12} strokeWidth={1.5} />
        {temRascunho ? "Continuar o resumo" : "Escrever resumo com IA"}
        {temRascunho && <span className="size-1.5 rounded-full bg-accent" />}
      </button>
      <span className="hidden text-ink-3 lg:inline">· já gravou? Solte a narração e, no Roteiro, o .txt do resumo.</span>
    </div>
  );
}

/** VIDEO PRONTO: o que da para fazer com um MP4 que ja existe. */
function NichoVideoPronto(alvo: PropsDoAlvo) {
  const legendar = useProject((s) => s.legendarVideoPronto);
  const melhorar = useProject((s) => s.melhorarVideoPronto);
  const rodando = useProject((s) => s.videoPronto !== null);
  /*
   * DOIS DESTINOS NUM CARTAO: soltar no Upscale melhora o video; em qualquer
   * outro lugar do cartao, abre para legendar (o principal). O botao sob o
   * arquivo acende e diz o que vai fazer -- um recado por cima do cartao
   * esconderia justamente os botoes.
   */
  const [sobreUpscale, setSobreUpscale] = useState(false);
  useEffect(() => {
    if (!alvo.arrastando) setSobreUpscale(false);
  }, [alvo.arrastando]);
  const soltarNoUpscale = useSoltar(alvo.arrastando, setSobreUpscale, (caminhos) => {
    const video = caminhos.find((p) => classifyFile(p) === "video");
    if (!video || rodando) return false;
    void melhorar(video);
    return true;
  });
  // Sem video no que veio, o arquivo desce para o soltar da janela (projeto novo).
  const soltar = useCartaoDeSoltar("video", alvo, (caminhos) => {
    const video = caminhos.find((p) => classifyFile(p) === "video");
    if (!video) return false;
    // O video e, se vier junto, o roteiro: a legenda sai com o texto dele.
    void legendar(video, caminhos.find((p) => classifyFile(p) === "script") ?? null);
    return true;
  });
  return (
    <Nicho icone={Clapperboard} cor="bg-emerald-400/10 text-emerald-300" titulo="Vídeo pronto" subtitulo="Legendar e melhorar um MP4" soltar={soltar}>
      <LegendarVideoPronto aceso={soltar.aceso && !sobreUpscale} />
      <MelhorarVideoPronto aceso={soltar.aceso && sobreUpscale} manipuladores={soltarNoUpscale} />
    </Nicho>
  );
}

/** OS MODULOS LIGADOS (o Gerar recap, a Thumbnail): os botoes deles, num cartao so. */
function NichoModulos({ arrastando, definirAlvo }: { arrastando: boolean; definirAlvo: (alvo: boolean) => void }) {
  const ligados = useModulosLigados();
  if (!ligados.some((m) => m.BotoesDaTelaInicial)) return null;
  return (
    <Nicho
      icone={Puzzle}
      cor="bg-amber-400/10 text-amber-300"
      titulo="Módulos"
      subtitulo="Ferramentas extras"
      rodape="Para ligar ou desligar um módulo: Configurações > Módulos."
    >
      <div className="flex flex-wrap gap-2 [&_button]:max-w-full">
        <BotoesDosModulosNaTelaInicial arrastando={arrastando} definirAlvo={definirAlvo} />
      </div>
    </Nicho>
  );
}

/**
 * OS PROJETOS RECENTES, embaixo de tudo. "Na pagina inicial quero que tenha um
 * historico de projetos recentes." Um clique abre; o X tira da lista (o arquivo
 * fica onde esta).
 */
function Recentes() {
  const lista = useRecentes((s) => s.lista);
  const existe = useRecentes((s) => s.existe);
  const carregar = useRecentes((s) => s.carregar);
  const esquecer = useRecentes((s) => s.esquecer);
  const openProject = useProject((s) => s.openProject);
  const busy = useProject((s) => s.busy);
  // A etiqueta de um modulo ("Recap") so aparece com ele ligado.
  const ligados = useModulosLigados();

  useEffect(() => void carregar(), [carregar]);

  if (lista.length === 0 || busy !== null) return null;

  return (
    <section className="enter flex shrink-0 flex-col gap-3">
      <div className="flex items-center gap-2">
        <h2 className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-wide text-ink-3">
          <History size={12} strokeWidth={1.75} />
          Projetos recentes
        </h2>
        <span className="flex-1" />
        {/* (16/11) Os de ~30 s viram um de 60 s+: e daqui que ele escolhe. */}
        <button
          type="button"
          onClick={() => void useJuntar.getState().abrir()}
          title="Junta 2 ou 3 projetos num vídeo só (os de ~30 s viram um de 60 s+), com uma ligação entre eles"
          className="flex items-center gap-1.5 rounded-sm px-2 py-1 text-[12px] text-ink-2 transition-colors hover:bg-white/[0.05] hover:text-ink"
        >
          <Combine size={13} strokeWidth={1.75} className="text-accent" />
          Juntar projetos
        </button>
      </div>
      <div className="flex gap-3 overflow-x-auto pb-1">
        {lista.map((r) => (
          <CartaoRecente
            key={r.path}
            recente={r}
            sumiu={existe[r.path] === false}
            rotulos={rotulosDoRecente(r, ligados)}
            abrir={() => void openProject(r.path)}
            esquecer={() => void esquecer(r.path)}
          />
        ))}
      </div>
    </section>
  );
}

/**
 * Vertical ou horizontal, escolhido antes de soltar o material.
 *
 * Fica na TELA VAZIA, e nao numa janela na abertura do app. Uma janela na
 * abertura pergunta cedo demais: ela apareceria tambem quando ele so quer
 * reabrir um projeto salvo, e ai a resposta ja esta no arquivo. Aqui a pergunta
 * so existe enquanto nao ha projeto -- que e exatamente quando ela cabe.
 *
 * E some assim que o primeiro arquivo entra. Trocar o formato depois de
 * importar significaria reenquadrar tudo que ja foi enquadrado, entao a escolha
 * acontece antes de haver o que perder.
 */
function EscolhaDeFormato() {
  const formato = useProject((s) => s.formato);
  const definirFormato = useProject((s) => s.definirFormato);

  const rotulo: Record<Formato, { nome: string; dica: string }> = {
    short: { nome: "Short", dica: "vertical, para Shorts, Reels e TikTok" },
    long: { nome: "Long form", dica: "horizontal, para o YouTube" },
  };

  return (
    <div className="flex items-center gap-1 rounded-md border border-line bg-surface p-1" role="radiogroup" aria-label="Formato do vídeo">
      {FORMATOS.map((f) => {
        const medidas = medidasDo(f);
        const ativo = formato === f;
        const Icone = f === "long" ? RectangleHorizontal : RectangleVertical;
        return (
          <button
            key={f}
            type="button"
            role="radio"
            aria-checked={ativo}
            onClick={() => void definirFormato(f)}
            title={rotulo[f].dica}
            className={[
              "flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-sm px-2.5 py-1.5 text-[12px] transition-colors",
              ativo ? "bg-accent-dim text-ink ring-1 ring-inset ring-accent/60" : "text-ink-3 hover:text-ink-2",
            ].join(" ")}
          >
            <Icone size={13} strokeWidth={1.5} className={ativo ? "text-accent" : ""} />
            {rotulo[f].nome}
            <span className="tnum text-[11px] text-ink-3">
              {medidas.width}x{medidas.height}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * O convite para retomar o que sobrou da sessao anterior.
 *
 * Fica aqui e nao num modal de propostito: a spec so admite dois, e perguntar
 * "quer recuperar?" antes de o app abrir seria uma parede na frente de quem
 * talvez so queira comecar outro video. Aqui e uma oferta, nao um pedagio --
 * e o X ao lado deixa recusar sem pensar duas vezes.
 */
function Recuperar() {
  const hasAutosave = useProject((s) => s.hasAutosave);
  const busy = useProject((s) => s.busy);
  const restoreAutosave = useProject((s) => s.restoreAutosave);
  const discardAutosave = useProject((s) => s.discardAutosave);

  if (!hasAutosave || busy !== null) return null;

  return (
    <div className="enter flex shrink-0 items-center gap-3 rounded-md border border-accent/30 bg-accent-dim px-4 py-2.5">
      <History size={15} strokeWidth={1.5} className="shrink-0 text-accent" />
      <span className="min-w-0 flex-1 text-[13px] text-ink-2">Ficou um trabalho da última vez, sem salvar.</span>
      <button
        type="button"
        onClick={() => void restoreAutosave()}
        title="Reabre a narração, as imagens, os cortes e as legendas como estavam"
        className="rounded-sm border border-accent/60 bg-bg px-3 py-1.5 text-[12px] text-ink transition-colors duration-150 hover:bg-accent/20"
      >
        Continuar de onde parou
      </button>
      <button
        type="button"
        onClick={() => void discardAutosave()}
        aria-label="Descartar o trabalho anterior"
        title="Descartar"
        className="grid size-[30px] place-items-center rounded-sm text-ink-3 transition-colors duration-150 hover:text-ink"
      >
        <X size={13} strokeWidth={1.5} />
      </button>
    </div>
  );
}

/**
 * VIDEO PRONTO VIRA PROJETO: "importar um video pronto so pra fazer a legenda
 * ou algum ajuste como corte e etc". A fala do video vira a narracao e a
 * imagem um bloco so -- ver legendarVideoPronto no store.
 */
function LegendarVideoPronto({ aceso }: { aceso: boolean }) {
  const legendar = useProject((s) => s.legendarVideoPronto);

  // Soltar o video em qualquer lugar do cartao cai aqui (ver NichoVideoPronto).
  return (
    <Acao
      icone={Captions}
      principal
      aceso={aceso}
      onClick={() => void legendar()}
      title="Abre um vídeo já editado para legendar, cortar, por transição, zoom, cor ou SFX. A fala dele vira a narração. Mande o roteiro (.txt) junto e a legenda sai com o texto dele. (Clique e escolha os dois, ou solte os dois em cima deste cartão.)"
    >
      {aceso ? "Solte para legendar" : "Legendar vídeo pronto"}
    </Acao>
  );
}

/**
 * Upscale de um MP4 que ja esta pronto, fora de qualquer projeto.
 *
 * "Deixar importar video pronto em mp4 pra dar upscale." Fica na tela vazia
 * porque nao depende de projeto: escolhe o arquivo, e o melhorado sai ao lado
 * dele com "-upscale" no nome. O andamento e o cancelar ficam na barra de
 * baixo, como o de toda tarefa longa.
 */
function MelhorarVideoPronto({ aceso, manipuladores }: { aceso: boolean; manipuladores: ManipuladoresDeSoltar }) {
  const melhorar = useProject((s) => s.melhorarVideoPronto);
  const rodando = useProject((s) => s.videoPronto !== null);

  return (
    <Acao
      {...manipuladores}
      icone={Sparkles}
      aceso={aceso}
      onClick={() => void melhorar()}
      disabled={rodando}
      title="Escolhe um MP4 pronto (ou solte o vídeo em cima deste botão) e passa pelo upscale. Sai ao lado, com o dobro da resolução."
    >
      {aceso ? "Solte para melhorar (upscale)" : "Upscale (dobro da resolução)"}
    </Acao>
  );
}
