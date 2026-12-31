/**
 * Funções puras de leitura de uma mesa.
 *
 * As três abas que mostram mesas — Pareamentos, Resultados e Minha Rodada —
 * fazem as mesmas perguntas: quem senta aqui, esse assento ganhou ou perdeu,
 * como se chama esta rodada. Enquanto tudo vivia num componente só, elas eram
 * métodos privados dele; separadas, precisam de um lugar comum, e este é o
 * lugar. Nada aqui depende de estado, de serviço ou de usuário logado.
 */
import { Pairing, Player, Round } from '../../services/event';
import { BadgeNaLinha } from '../../components/badge-strip/badge-strip';

export interface PodSeat {
  id: string;
  name: string;
  slot: string;
}

/**
 * Um `badgesOf(playerId)` para as três abas de mesa.
 *
 * A mesa só carrega o id da inscrição; as badges vêm na linha do jogador. O mapa
 * se monta uma vez por elenco, e não uma varredura por assento desenhado — a aba
 * de resultados desenha todas as mesas de todas as rodadas de uma vez.
 */
export function badgesDasMesas(
  players: Player[] | undefined,
): (playerId?: string | null) => BadgeNaLinha[] {
  const mapa = new Map((players ?? []).map((p) => [p.id, p.badges ?? []]));
  return (playerId) => (playerId && mapa.get(playerId)) || [];
}

/** Os assentos ocupados da mesa, na ordem em que se sentam. */
export function podPlayers(p: Pairing): PodSeat[] {
  const seats: PodSeat[] = [];
  if (p.player1_id) seats.push({ id: p.player1_id, name: p.p1_name ?? '?', slot: 'player1' });
  if (p.player2_id) seats.push({ id: p.player2_id, name: p.p2_name ?? '?', slot: 'player2' });
  if (p.player3_id) seats.push({ id: p.player3_id, name: p.p3_name ?? '?', slot: 'player3' });
  if (p.player4_id) seats.push({ id: p.player4_id, name: p.p4_name ?? '?', slot: 'player4' });
  return seats;
}

/**
 * O selo de cada assento na mesa.
 *
 * Quem venceu vem do servidor (`winner_ids`), e não de comparar o assento com
 * `result`: numa mesa de duplas — toda rodada de partner, o mata-mata do Clã
 * Fronto — os dois parceiros vencem juntos, e comparar com `result` marcava um
 * deles como derrotado enquanto a tabela lhe dava os pontos.
 *
 * A comparação com `result` fica de reserva para mesas antigas, gravadas antes
 * de o servidor passar a mandar o campo.
 */
export function podPlayerResult(p: Pairing, slot: string): 'win' | 'loss' | 'draw' | 'bye' | null {
  if (!p.result) return null;
  if (p.result === 'bye') return 'bye';
  if (p.result === 'draw') return 'draw';

  const idDoAssento = {
    player1: p.player1_id,
    player2: p.player2_id,
    player3: p.player3_id,
    player4: p.player4_id,
  }[slot];

  if (p.winner_ids?.length) {
    return idDoAssento && p.winner_ids.includes(idDoAssento) ? 'win' : 'loss';
  }
  return p.result === slot ? 'win' : 'loss';
}

/** Placar por games, quando registrado. Só existe em mesa 1v1. */
export function gameScoreLabel(p: Pairing): string | null {
  if (p.p1_games === null || p.p1_games === undefined) return null;
  if (p.p2_games === null || p.p2_games === undefined) return null;
  return `${p.p1_games}×${p.p2_games}`;
}

/**
 * Estas três funções recebem o tradutor em vez de injetarem o serviço: são
 * puras e vivem fora de componente. Quem chama já tem o i18n em mãos.
 */
export type Traduz = (chave: string, params?: Record<string, unknown>) => string;

export function roundLabel(round: Round, t: Traduz): string {
  return round.is_playoff
    ? t('result.playoffStage', { fase: round.playoff_stage })
    : t('result.round', { n: round.round_number });
}

/**
 * Rótulo do resultado na visão do organizador. `isOwner` muda a resposta: para
 * quem não organiza, um resultado ainda não aprovado não é resultado.
 */
export function resultLabel(p: Pairing, isOwner: boolean, t: Traduz): string {
  if (!p.result) return t('result.pending');
  if (p.result_status === 'pending' && !isOwner) return t('result.pendingApproval');
  const map: Record<string, string> = {
    player1: 'result.p1Win',
    player2: 'result.p2Win',
    draw: 'result.draw',
    bye: 'result.bye',
  };
  const chave = map[p.result];
  return chave ? t(chave) : p.result;
}

/** Cartel de um jogador: vitórias, derrotas e empates. */
export interface Cartel {
  v: number;
  d: number;
  e: number;
}

/** "2-0-0" — vitórias, derrotas, empates, na ordem que a loja fala. */
export function cartelLabel(c: Cartel): string {
  return `${c.v}-${c.d}-${c.e}`;
}

/**
 * O cartel de cada jogador **antes** da rodada informada.
 *
 * Antes, e não corrente, de propósito: é o cartel que explica o pareamento. Com
 * o total corrente, lançar um resultado da rodada aberta mexeria no número ao
 * lado do nome enquanto o organizador digita, e ao reler uma rodada antiga
 * apareceria o cartel do fim do torneio ao lado de uma mesa do começo — "por que
 * o 3-0 jogou com o 1-2?" não teria resposta na tela.
 *
 * Conta só resultado **confirmado**, como o servidor faz: um auto-relato ainda
 * não aprovado não move a classificação e não pode mover isto. Um bye é vitória.
 */
export function cartelAntesDaRodada(
  pairings: Pairing[],
  rounds: Round[],
  roundNumber: number,
): Map<string, Cartel> {
  const numeroDaRodada = new Map(rounds.map((r) => [r.id, r.round_number]));
  const cartel = new Map<string, Cartel>();
  const doJogador = (id: string) => {
    let c = cartel.get(id);
    if (!c) {
      c = { v: 0, d: 0, e: 0 };
      cartel.set(id, c);
    }
    return c;
  };

  for (const p of pairings) {
    const n = p.round_id ? numeroDaRodada.get(p.round_id) : undefined;
    if (n === undefined || n >= roundNumber) continue;
    if (!p.result || p.result_status !== 'confirmed') continue;

    for (const assento of podPlayers(p)) {
      const r = podPlayerResult(p, assento.slot);
      if (r === 'win' || r === 'bye') doJogador(assento.id).v++;
      else if (r === 'loss') doJogador(assento.id).d++;
      else if (r === 'draw') doJogador(assento.id).e++;
    }
  }
  return cartel;
}
