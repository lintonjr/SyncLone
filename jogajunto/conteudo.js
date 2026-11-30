/* ==========================================================================
   CONTEÚDO DO HOTSITE — edite só este arquivo para mudar textos e dados.
   Nada aqui mexe no layout. Tudo marcado com PLACEHOLDER precisa ser trocado.
   ========================================================================== */

const EVENTO = {
  nome: 'Joga Junto',
  chamada: 'O grande encontro de jogos analógicos de Manaus',
  slogan: 'Menos telas, mais encontros.',
  datas: '18 e 19 de dezembro',
  horario: '14h às 22h',
  local: 'Manaus Plaza Shopping · Piso L2',
  endereco: 'Av. Djalma Batista, 2100 — Manaus Plaza Shopping, L2, Manaus/AM',
  mapa: 'https://maps.google.com/?q=Manaus+Plaza+Shopping+Av+Djalma+Batista+2100',
  instagram: 'https://instagram.com/jogajunto.manaus',
  arroba: '@jogajunto.manaus',
};

/* Endpoint do Google Apps Script que grava na planilha.
   Troque pela URL que o Apps Script devolve ao publicar (ver README.md).
   Enquanto estiver vazio, o formulário avisa que as inscrições ainda não abriram. */
const ENDPOINT_INSCRICAO = ''; // PLACEHOLDER

/* --------------------------------------------------------------------------
   TORNEIOS DE TCG
   vagas: número = lotação do lote; null = sem limite publicado ainda.
   Só o Pokémon Standard tem número fechado até agora.
   -------------------------------------------------------------------------- */
const TORNEIOS = [
  {
    id: 'pokemon-standard',
    jogo: 'Pokémon TCG',
    nome: 'Pokémon Standard',
    destaque: true,
    formato: 'Standard',
    dia: '18/12',            // PLACEHOLDER
    hora: 'a confirmar',     // PLACEHOLDER
    vagas: 100,
    lote: 'Lote 1',
    inscricao: 'a confirmar', // PLACEHOLDER — valor ou "gratuito"
    premiacao: 'Premiação do parceiro',
    obs: 'Torneio principal do evento.',
  },
  {
    id: 'one-piece',
    jogo: 'One Piece',
    nome: 'One Piece Card Game',
    formato: 'a confirmar',   // PLACEHOLDER
    dia: 'a confirmar',       // PLACEHOLDER
    hora: 'a confirmar',      // PLACEHOLDER
    vagas: null,              // PLACEHOLDER
    lote: '',
    inscricao: 'a confirmar', // PLACEHOLDER
    premiacao: 'a confirmar', // PLACEHOLDER
    obs: '',
  },
  {
    id: 'yugioh',
    jogo: 'Yu-Gi-Oh!',
    nome: 'Yu-Gi-Oh!',
    formato: 'a confirmar',   // PLACEHOLDER
    dia: 'a confirmar',       // PLACEHOLDER
    hora: 'a confirmar',      // PLACEHOLDER
    vagas: null,              // PLACEHOLDER
    lote: '',
    inscricao: 'a confirmar', // PLACEHOLDER
    premiacao: 'a confirmar', // PLACEHOLDER
    obs: '',
  },
  {
    id: 'lorcana',
    jogo: 'Lorcana',
    nome: 'Disney Lorcana',
    formato: 'a confirmar',   // PLACEHOLDER
    dia: 'a confirmar',       // PLACEHOLDER
    hora: 'a confirmar',      // PLACEHOLDER
    vagas: null,              // PLACEHOLDER
    lote: '',
    inscricao: 'a confirmar', // PLACEHOLDER
    premiacao: 'a confirmar', // PLACEHOLDER
    obs: '',
  },
  {
    id: 'riftbound',
    jogo: 'Riftbound',
    nome: 'Riftbound',
    formato: 'a confirmar',   // PLACEHOLDER
    dia: 'a confirmar',       // PLACEHOLDER
    hora: 'a confirmar',      // PLACEHOLDER
    vagas: null,              // PLACEHOLDER
    lote: '',
    inscricao: 'a confirmar', // PLACEHOLDER
    premiacao: 'a confirmar', // PLACEHOLDER
    obs: '',
  },
];

/* --------------------------------------------------------------------------
   SIDE EVENTS DE POKÉMON — entram na mesma inscrição, como opção extra.
   -------------------------------------------------------------------------- */
const SIDE_EVENTS = [
  { id: 'side-1', nome: 'Side Event Pokémon 1', detalhe: 'Formato e horário a confirmar', vagas: null }, // PLACEHOLDER
  { id: 'side-2', nome: 'Side Event Pokémon 2', detalhe: 'Formato e horário a confirmar', vagas: null }, // PLACEHOLDER
  { id: 'side-3', nome: 'Side Event Pokémon 3', detalhe: 'Formato e horário a confirmar', vagas: null }, // PLACEHOLDER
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
  { nome: 'Loja parceira 1', logo: null, site: null }, // PLACEHOLDER
  { nome: 'Loja parceira 2', logo: null, site: null }, // PLACEHOLDER
  { nome: 'Loja parceira 3', logo: null, site: null }, // PLACEHOLDER
];

/* --------------------------------------------------------------------------
   COMIDAS E DEMAIS ATRAÇÕES — tudo a confirmar por enquanto.
   -------------------------------------------------------------------------- */
const COMIDAS = [
  { nome: 'Praça de alimentação', detalhe: 'Parceiros a confirmar' }, // PLACEHOLDER
  { nome: 'Food trucks',          detalhe: 'A confirmar' },           // PLACEHOLDER
  { nome: 'Cafeteria',            detalhe: 'A confirmar' },           // PLACEHOLDER
];
