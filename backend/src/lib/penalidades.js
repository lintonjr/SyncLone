/**
 * As penalidades que um juiz pode aplicar, por jogo.
 *
 * Fica aqui, sem banco e sem HTTP, porque é regra e não consulta: a mesma lista
 * precisa valer na rota (que recusa o que não existe), no teste e na tela. Lista
 * escrita em dois lugares é lista que um dia diverge — e divergir aqui significa
 * um juiz escolhendo no celular uma penalidade que o servidor não aceita.
 *
 * Pokémon tem a escala de prêmios (o jogador perde cartas de prêmio, o que em
 * Pokémon dói sem encerrar a partida); os outros jogos vão direto de advertência
 * para derrota de game.
 */

const COMUNS = ['Warning', 'Game Loss', 'Match Loss', 'Disqualification'];

const POKEMON = ['Warning', 'Double Prize', 'Quad Prize', 'Game Loss', 'Match Loss', 'Disqualification'];

/** O jogo como `events.game` o guarda — ver GAMES na tela de criar evento. */
const JOGO_POKEMON = 'Pokémon';

/**
 * As penalidades válidas neste evento.
 *
 * Recebe o jogo, não o evento inteiro, para poder ser chamada de qualquer lugar
 * que já tenha o nome do jogo na mão.
 */
function penalidadesDe(jogo) {
  return jogo === JOGO_POKEMON ? [...POKEMON] : [...COMUNS];
}

/** Esta penalidade existe neste jogo? */
const penalidadeValida = (jogo, tipo) => penalidadesDe(jogo).includes(tipo);

module.exports = { penalidadesDe, penalidadeValida, COMUNS, POKEMON, JOGO_POKEMON };
