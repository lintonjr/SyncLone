/* ==========================================================================
   CONTEÚDO DO HOTSITE — edite só este arquivo para mudar textos e dados.
   Nada aqui mexe no layout. Tudo marcado com PLACEHOLDER precisa ser trocado.
   ========================================================================== */

const EVENTO = {
  nome: 'Joga Junto',
  chamada: 'O grande encontro de jogos analógicos de Manaus',
  slogan: 'Menos telas, mais encontros.',
  datas: '9 e 10 de janeiro',
  horario: '14h às 22h',
  local: 'Manaus Plaza Shopping · Piso L2',
  endereco: 'Av. Djalma Batista, 2100 — Manaus Plaza Shopping, L2, Manaus/AM',
  mapa: 'https://maps.google.com/?q=Manaus+Plaza+Shopping+Av+Djalma+Batista+2100',
  instagram: 'https://instagram.com/jogajunto.manaus',
  /* Onde a inscrição é vendida. O link do Sympla sem os parâmetros de campanha. */
  sympla: 'https://www.sympla.com.br/evento/jj-plaza-joga-junto-no-manaus-plaza-shopping/3663022',
  arroba: '@jogajunto.manaus',
};

/* Endpoint do Google Apps Script que grava na planilha.
   Troque pela URL que o Apps Script devolve ao publicar (ver README.md).
   Enquanto estiver vazio, o formulário manda a pessoa direto para o Sympla. */
const ENDPOINT_INSCRICAO = 'https://script.google.com/macros/s/AKfycbz4zsu_0Ege-fyKtlp7wy_5jUYnHWqz3wvATXWofmPoQD6H3-b7PZsHEmsOUnvrQuY/exec';

/* --------------------------------------------------------------------------
   TORNEIOS DE TCG
   vagas: número = lotação do lote; null = sem limite publicado ainda.
   A inscrição de todos é vendida no Sympla (EVENTO.sympla), por isso não há
   campo de valor aqui: quem manda no preço é a página do Sympla.
   -------------------------------------------------------------------------- */
const TORNEIOS = [
  {
    id: 'pokemon-standard',
    jogo: 'Pokémon TCG',
    nome: 'Pokémon Standard',
    destaque: true,
    formato: 'Standard',
    dia: '10/01',
    hora: '12h',
    vagas: 100,
    lote: 'Lote 1',
    premiacao: 'Premiação do parceiro',
    obs: 'Torneio principal do evento. O corte (top cut) é no mesmo dia.',
  },
  {
    id: 'one-piece',
    jogo: 'One Piece',
    nome: 'One Piece Card Game',
    formato: 'Standard',
    dia: '10/01',
    hora: '14h45',
    vagas: 24,
    lote: '',
    premiacao: '3 caixas de EB05',
    obs: '',
  },
  {
    id: 'yugioh',
    jogo: 'Yu-Gi-Oh!',
    nome: 'Yu-Gi-Oh!',
    formato: 'a confirmar',   // PLACEHOLDER
    dia: '09/01',
    hora: '14h15',
    vagas: 80,
    lote: '',
    premiacao: 'a confirmar', // PLACEHOLDER
    obs: '',
  },
  {
    id: 'lorcana',
    jogo: 'Lorcana',
    nome: 'Disney Lorcana',
    formato: 'Set Championship',
    dia: '10/01',
    hora: '13h',
    vagas: 24,
    lote: '',
    premiacao: 'Promos e playmat',
    obs: '',
  },
  {
    id: 'riftbound',
    jogo: 'Riftbound',
    nome: 'Riftbound',
    formato: 'Standard',
    dia: '09/01',
    hora: '14h30',
    vagas: 24,
    lote: '',
    premiacao: '2 caixas de Vendetta',
    obs: '',
  },
];

/* --------------------------------------------------------------------------
   ATRAÇÕES — reproduz a arte "ATRAÇÕES" do Instagram.
   icone: chave do mapa de ícones em assets/js/main.js
   -------------------------------------------------------------------------- */
const ATRACOES = [
  { icone: 'dado',    titulo: 'Jogos de tabuleiro',  texto: 'Mesas guiadas e jogos livres',   escuro: true  },
  { icone: 'd20',     titulo: 'RPG de mesa',         texto: 'Sessões do início ao fim',       escuro: false },
  { icone: 'xadrez',  titulo: 'Xadrez',              texto: 'Tabuleiros, relógios e monitores', escuro: false },
  { icone: 'espadas', titulo: 'Swordplay',           texto: 'Arena equipada para a prática',  escuro: true  },
  { icone: 'alvo',    titulo: 'Arquearia',           texto: 'Para experimentar no evento',    escuro: true  },
  { icone: 'cartas',  titulo: 'TCG',                 texto: 'Atividades com as lojas parceiras', escuro: false },
  { icone: 'trofeu',  titulo: 'Competição Pokémon',  texto: 'Premiação do parceiro',          escuro: false },
  { icone: 'bingo',   titulo: 'Bingo solidário',     texto: 'Para jogar e contribuir',        escuro: true  },
];

/* --------------------------------------------------------------------------
   LOJAS PARCEIRAS — 3 slots. Troque `logo` pelo caminho do arquivo
   (ex.: 'assets/img/loja-fulano.png') quando as artes chegarem.
   -------------------------------------------------------------------------- */
const LOJAS = [
  { nome: 'Daisuki', logo: 'assets/img/daisuki.webp', site: null },
  { nome: 'Mercadia', logo: 'assets/img/mercadia.webp', site: null },
  { nome: 'Mimiso', logo: 'assets/img/mimiso.webp', site: null },
];

