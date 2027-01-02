const router = require('express').Router();
const { v4: uuidv4 } = require('uuid');
const db = require('../db');
const auth = require('../middleware/auth');
const optionalAuth = require('../middleware/optionalAuth');
const { HttpError, asyncHandler } = require('../lib/http');
const { computeStandings } = require('../services/standings');
const { notifyUsers, adminUserIds } = require('../services/notify');
const { podePedirParaOrganizar } = require('../lib/roles');
const requireOrganizer = require('../middleware/requireOrganizer');
const { instanteDaTroca } = require('../lib/contas');
const validate = require('../middleware/validate');
const schemas = require('../schemas');
const { aproveitamento } = require('../lib/retrospecto');
const { limitador, ipKeyGenerator } = require('../lib/limitador');

/**
 * O perfil público é a rota mais cara que não pede login: ela recalcula a
 * classificação de **todos** os eventos da pessoa a cada chamada, das mesas, e
 * não lê nada pronto de coluna. Um laço sobre um jogador veterano é, por
 * requisição, dezenas de torneios recalculados.
 *
 * A chave é o par IP + perfil pedido, e não o IP sozinho — essa distinção não é
 * detalhe. Um torneio na loja põe vinte celulares atrás de um único IP público:
 * limitar por IP estrangularia a loja inteira justo na noite de evento, que é
 * quando o sistema mais importa. Por par, cada pessoa continua navegando por
 * quantos perfis quiser, e o que fica barrado é repetir o *mesmo* cálculo caro —
 * que é o abuso, e não é algo que gente faça.
 */
const limitePerfil = limitador({
  janelaMs: 5 * 60 * 1000,
  teto: 20,
  chave: (req) => `${ipKeyGenerator(req.ip)}:${req.params.id}`,
  mensagem: 'Too many requests. Please wait a few minutes and try again.',
});
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { jwtSecret, jwtExpiresIn } = require('../lib/config');

/**
 * Quem eu sou **agora** — é daqui que a tela relê o papel a cada carregamento.
 *
 * O servidor já lia o papel do banco a cada requisição, mas a tela guardava o do
 * login: uma pessoa promovida a admin continuava sem o menu, e uma rebaixada
 * continuava vendo botões que o servidor recusaria. Por isso `must_change_password`
 * também vem: uma senha redefinida no balcão enquanto a pessoa está logada tem de
 * valer no recarregamento seguinte.
 */
router.get('/me', auth, asyncHandler(async (req, res) => {
  const user = await db.get(
    'SELECT id, display_name, email, role, avaliador, profile_public, must_change_password FROM users WHERE id = ?',
    [req.user.id]
  );
  if (!user) throw new HttpError(404, 'User not found', 'api.userNotFound');
  res.json({ ...user, avaliador: !!user.avaliador, must_change_password: !!user.must_change_password });
}));

/**
 * Pedir para organizar.
 *
 * Substituiu o antigo `upgrade-to-organizer`, que promovia na hora: organizar
 * deixou de ser self-service e passou a depender do dono da plataforma. Note que
 * esta rota **não** devolve token novo — antes devolvia, porque o papel mudava
 * ali mesmo. Agora nada muda até alguém decidir, e quando mudar o papel já vem do
 * banco a cada requisição (middleware/auth.js): ninguém precisa relogar.
 */
router.post('/me/organizer-request', auth, validate(schemas.organizerRequest), asyncHandler(async (req, res) => {
  const user = await db.get('SELECT id, display_name, role FROM users WHERE id = ?', [req.user.id]);
  if (!user) throw new HttpError(404, 'User not found', 'api.userNotFound');
  if (!podePedirParaOrganizar(user.role)) {
    throw new HttpError(409, 'You can already organize events', 'api.alreadyOrganizer');
  }

  const id = uuidv4();
  const justification = req.body.justification ?? null;

  try {
    await db.transaction(async (tx) => {
      await tx.run(
        'INSERT INTO organizer_requests (id, user_id, justification) VALUES (?, ?, ?)',
        [id, user.id, justification]
      );
      // O dono não fica sabendo por acaso: o pedido chega na caixa dele como
      // qualquer outro aviso do sistema.
      await notifyUsers(tx, await adminUserIds(tx), 'notif.organizerRequested', { nome: user.display_name });
    });
  } catch (err) {
    // O índice único é quem garante um pendente por pessoa — duas abas clicando
    // ao mesmo tempo esbarram aqui, e não em duas linhas na fila.
    if (err.code === 'ER_DUP_ENTRY') {
      throw new HttpError(409, 'You already have a request awaiting review', 'api.requestPending');
    }
    throw err;
  }

  res.status(201).json(await meuPedido(req.user.id));
}));

/**
 * O meu pedido mais recente, com o desfecho.
 *
 * A tela de conta precisa dos três estados: nunca pedi (null), estou na fila, ou
 * fui recusado — e neste último o motivo, que é o que torna a recusa uma resposta
 * e não um silêncio.
 */
router.get('/me/organizer-request', auth, asyncHandler(async (req, res) => {
  res.json(await meuPedido(req.user.id));
}));

function meuPedido(userId) {
  return db.get(
    `SELECT r.id, r.status, r.justification, r.reason, r.created_at, r.decided_at,
            u.display_name AS decided_by_name
     FROM organizer_requests r
     LEFT JOIN users u ON u.id = r.decided_by
     WHERE r.user_id = ?
     ORDER BY r.created_at DESC LIMIT 1`,
    [userId]
  );
}

/**
 * Liga e desliga a visibilidade do próprio perfil.
 *
 * Só o titular muda a própria preferência — não há caminho para um organizador
 * ou outro jogador alterá-la.
 */
router.put('/me/profile-visibility', auth, validate(schemas.profileVisibility), asyncHandler(async (req, res) => {
  const publico = req.body.profile_public ? 1 : 0;
  await db.run('UPDATE users SET profile_public = ? WHERE id = ?', [publico, req.user.id]);
  res.json({ profile_public: publico });
}));

/**
 * Trocar a própria senha.
 *
 * Com `must_change_password` ligado — senha temporária criada por um
 * administrador —, a senha atual **não** é pedida: a pessoa acabou de usá-la para
 * entrar, e exigi-la de novo só faria ela voltar ao papel onde a anotou. Fora
 * desse caso, a senha atual é obrigatória: um token roubado não pode virar troca
 * de senha.
 */
router.put('/me/password', auth, validate(schemas.changePassword), asyncHandler(async (req, res) => {
  const eu = await db.get(
    'SELECT id, email, display_name, role, password_hash, must_change_password FROM users WHERE id = ?',
    [req.user.id]
  );

  if (!eu.must_change_password) {
    const atual = req.body.senha_atual ?? '';
    if (!atual || !(await bcrypt.compare(atual, eu.password_hash))) {
      throw new HttpError(400, 'Current password does not match', 'api.senhaAtualErrada');
    }
  }

  const hash = await bcrypt.hash(req.body.nova_senha, 10);
  // `senha_trocada_em` é o que derruba as outras sessões (middleware/auth.js):
  // as abas e aparelhos que ficaram com o token velho perdem o acesso.
  //
  // O instante vem daqui e não do `NOW()` do banco: é este processo que assina o
  // token logo abaixo, e comparar dois relógios diferentes deslogaria quem
  // acabou de trocar a senha sempre que eles discordassem por um segundo.
  // Truncado ao segundo pela razão que `lib/contas.js` explica.
  const trocadaEm = instanteDaTroca();
  await db.run(
    'UPDATE users SET password_hash = ?, must_change_password = 0, senha_trocada_em = ? WHERE id = ?',
    [hash, trocadaEm, req.user.id]
  );

  // Um token novo, assinado depois da escrita: quem acabou de trocar a senha é a
  // única pessoa que NÃO pode ser deslogada por ela. Sem isto, a aba em que a
  // troca aconteceu seria a primeira a cair.
  const token = jwt.sign(
    { id: eu.id, email: eu.email, display_name: eu.display_name, role: eu.role },
    jwtSecret(),
    { expiresIn: jwtExpiresIn() }
  );
  res.json({ ok: true, token });
}));

/**
 * Procurar juiz para escalar num torneio: nome ou e-mail, conforme se digita.
 *
 * Três cercas, porque esta é a primeira rota que deixa alguém consultar contas
 * de outras pessoas por pedaço de nome:
 *
 * 1. Só devolve quem tem a credencial de juiz. Sem ela, a rota seria um
 *    listador da base inteira para qualquer organizador.
 * 2. Só quem organiza (ou admin) pergunta — é quem escala.
 * 3. Mínimo de dois caracteres e teto de oito resultados: "a" não varre a base,
 *    e quem busca precisa saber a quem está escalando.
 *
 * O e-mail acompanha porque dois juízes podem se chamar "João" e quem escala
 * precisa acertar a pessoa; é o mesmo dado que a escolha por e-mail exato já
 * exigia saber de cor.
 */
const limiteBuscaJuiz = limitador({
  janelaMs: 5 * 60 * 1000,
  teto: 120,
  chave: (req) => ipKeyGenerator(req.ip),
  mensagem: 'Too many searches. Please wait a few minutes and try again.',
});

/**
 * A consulta em si. `somenteJuizes` é a única diferença entre as duas rotas: a
 * de escalar arbitragem só enxerga quem tem credencial, a de vincular convidado
 * enxerga qualquer conta ativa.
 */
function buscarContas(q, { somenteJuizes }) {
  const busca = (q ?? '').trim();
  if (busca.length < 2) return [];
  const alvo = `%${busca}%`;
  return db.query(
    `SELECT id, display_name, email FROM users
     WHERE status = 'ativa'${somenteJuizes ? ' AND juiz = 1' : ''}
       AND (display_name LIKE ? OR email LIKE ?)
     ORDER BY display_name LIMIT 8`,
    [alvo, alvo]
  );
}

router.get('/juizes', auth, requireOrganizer, limiteBuscaJuiz, asyncHandler(async (req, res) => {
  res.json(await buscarContas(req.query.q, { somenteJuizes: true }));
}));

/**
 * Procurar uma conta para vincular a um convidado.
 *
 * Mesmas cercas da busca de juiz — só organizador pergunta, duas letras no
 * mínimo, oito resultados e limitador por IP —, mas sem o filtro de credencial:
 * o cliente que acabou de criar a conta no balcão precisa ser encontrável, e
 * ele não é juiz de nada.
 *
 * O e-mail acompanha porque é ele que desempata dois "João Silva", e porque
 * vincular a inscrição à pessoa errada mistura o histórico de duas pessoas.
 */
router.get('/busca', auth, requireOrganizer, limiteBuscaJuiz, asyncHandler(async (req, res) => {
  res.json(await buscarContas(req.query.q, { somenteJuizes: false }));
}));

/**
 * As minhas badges, inclusive as que escondi.
 *
 * O perfil público mostra só as visíveis; esta rota mostra todas, porque é dela
 * que sai a lista onde o jogador liga e desliga cada uma.
 */
router.get('/me/badges', auth, asyncHandler(async (req, res) => {
  res.json(await badgesDe(db, req.user.id, { incluirEscondidas: true }));
}));

/**
 * O jogador decide quais badges aparecem no seu perfil.
 *
 * Quem entregou não manda nisto: a badge é reconhecimento de quem a deu, mas a
 * página é da pessoa. Esconder não devolve a badge — ela continua entregue, e
 * volta a aparecer no dia em que ela quiser.
 */
router.put('/me/badges/:id', auth, validate(schemas.badgeVisibility), asyncHandler(async (req, res) => {
  const entrega = await db.get('SELECT * FROM user_badges WHERE id = ? AND user_id = ?',
    [req.params.id, req.user.id]);
  if (!entrega) throw new HttpError(404, 'Badge não encontrada', 'api.badgeNotFound');

  const visivel = req.body.visible ? 1 : 0;
  await db.run('UPDATE user_badges SET visible = ? WHERE id = ?', [visivel, entrega.id]);
  res.json({ id: entrega.id, visible: visivel });
}));

/**
 * Perfil público de um jogador.
 *
 * Pública de propósito, sem autenticação: tudo o que ela mostra já é público na
 * classificação de qualquer evento — nome, retrospecto, colocação. O que nunca
 * sai daqui é o e-mail, que é o único dado da conta que não está em lugar
 * nenhum visível.
 *
 * O retrospecto é recalculado das mesas, não lido de coluna: é a mesma fonte que
 * alimenta a tabela de cada evento, então perfil e classificação não têm como
 * discordar.
 */
router.get('/:id/profile', limitePerfil, optionalAuth, asyncHandler(async (req, res) => {
  const user = await db.get(
    'SELECT id, display_name, role, profile_public, nome_estilo, created_at FROM users WHERE id = ?',
    [req.params.id]
  );
  if (!user) throw new HttpError(404, 'User not found', 'api.userNotFound');

  // Perfil fechado responde 403, não 404: dizer "não existe" para alguém que
  // existe seria mentir, e a tela precisa saber a diferença entre um endereço
  // errado e uma escolha da pessoa. O próprio titular continua vendo o seu.
  if (!user.profile_public && req.user?.id !== user.id) {
    throw new HttpError(403, 'Este jogador optou por manter o perfil privado', 'api.profilePrivate');
  }

  // Uma consulta traz as inscrições da pessoa com o evento de cada uma; duas
  // trazem, de uma vez, todos os jogadores e todas as mesas desses eventos —
  // que é o que `computeStandings` precisa para recalcular cada torneio. Sem
  // isso viraria uma ida ao banco por evento jogado.
  const inscricoes = await db.query(
    `SELECT ep.id, ep.event_id, ep.deck_name, ep.status,
            e.name AS event_name, e.date, e.timezone, e.game, e.format, e.status AS event_status,
            e.points_win, e.points_draw, e.points_loss, e.champion_id,
            e.league_id, l.name AS league_name
     FROM event_players ep
     JOIN events e ON e.id = ep.event_id
     LEFT JOIN leagues l ON l.id = e.league_id
     WHERE ep.user_id = ?
     ORDER BY e.date DESC`,
    [req.params.id]
  );

  // O titular vê as suas escondidas também, marcadas — é no próprio perfil que
  // ele liga e desliga cada uma, e não faria sentido esconder dele o que escondeu.
  const souEu = req.user?.id === user.id;
  const badges = await badgesDe(db, user.id, { incluirEscondidas: souEu });

  if (inscricoes.length === 0) {
    return res.json({ user, totals: vazio(), by_league: [], events: [], badges });
  }

  const eventIds = [...new Set(inscricoes.map((i) => i.event_id))];
  const marcadores = eventIds.map(() => '?').join(',');
  const [todosJogadores, todasMesas] = await Promise.all([
    db.query(`SELECT * FROM event_players WHERE event_id IN (${marcadores})`, eventIds),
    db.query(
      `SELECT p.*, r.is_playoff FROM pairings p
       JOIN rounds r ON r.id = p.round_id
       WHERE p.event_id IN (${marcadores})`,
      eventIds
    ),
  ]);

  const porEvento = (linhas) => {
    const mapa = new Map(eventIds.map((id) => [id, []]));
    for (const l of linhas) mapa.get(l.event_id)?.push(l);
    return mapa;
  };
  const jogadoresDe = porEvento(todosJogadores);
  const mesasDe = porEvento(todasMesas);

  const eventos = inscricoes.map((i) => {
    const ranked = computeStandings(jogadoresDe.get(i.event_id) ?? [], mesasDe.get(i.event_id) ?? [], i);
    const ativos = ranked.filter((p) => p.status === 'active');
    const eu = ranked.find((p) => p.id === i.id);
    return {
      event_id: i.event_id,
      name: i.event_name,
      date: i.date,
      game: i.game,
      format: i.format,
      event_status: i.event_status,
      league_id: i.league_id,
      league_name: i.league_name,
      deck_name: i.deck_name,
      dropped: i.status !== 'active',
      champion: i.champion_id === i.id,
      // A colocação só faz sentido entre quem ficou até o fim.
      position: i.status === 'active' ? ativos.findIndex((p) => p.id === i.id) + 1 : null,
      field_size: ativos.length,
      wins: eu?.wins ?? 0,
      losses: eu?.losses ?? 0,
      draws: eu?.draws ?? 0,
      points: eu?.points ?? 0,
    };
  });

  // O recorte usa exatamente a mesma conta do total geral: uma função só,
  // aplicada a listas diferentes. Duas fórmulas para o mesmo número é o defeito
  // que este sistema já pagou caro para aprender.
  const totals = somar(eventos);

  // Um jogador não quer ver o aproveitamento da liga que ele leva a sério
  // diluído pelos eventos soltos de sábado à tarde. Cada recorte é uma liga de
  // que ele participou — as que ele nunca jogou não existem aqui.
  //
  // Os eventos fora de liga viram um grupo próprio. Sem ele, quem tem 8 etapas e
  // 3 eventos avulsos veria "Geral 11" com as fichas somando 8 — e um número que
  // não reconcilia é a classe de defeito que este projeto já pagou três vezes.
  const AVULSOS = '\u0000avulsos';
  const grupos = new Map();
  for (const e of eventos) {
    const chave = e.league_id ?? AVULSOS;
    if (!grupos.has(chave)) {
      grupos.set(chave, { league_id: e.league_id ?? null, name: e.league_name ?? null, eventos: [] });
    }
    grupos.get(chave).eventos.push(e);
  }

  const by_league = [...grupos.values()]
    .map((g) => ({
      key: g.league_id ?? 'avulsos',
      league_id: g.league_id,
      // Nulo quando é o grupo dos avulsos: ele não tem nome próprio, e quem o
      // rotula é a tela — o nome de uma liga é dado, "Avulsos" é rótulo.
      name: g.name,
      ...somar(g.eventos),
    }))
    .sort((a, b) => {
      // Avulsos sempre por último: não é uma liga, é o resto.
      if (!a.league_id) return 1;
      if (!b.league_id) return -1;
      // Mais jogada primeiro — é o recorte que define a pessoa. O nome desempata,
      // para a ordem não mudar entre duas visitas à mesma página.
      return b.events - a.events || a.name.localeCompare(b.name);
    });

  res.json({ user, totals, by_league, events: eventos, badges });
}));

/**
 * As badges de um jogador, da mais recente para a mais antiga.
 *
 * `incluirEscondidas` separa as duas leituras que existem: o visitante vê o que
 * a pessoa escolheu mostrar, e a própria pessoa vê tudo.
 */
function badgesDe(conn, userId, { incluirEscondidas }) {
  return conn.query(
    `SELECT ub.id, ub.visible, ub.awarded_at, b.id AS badge_id, b.name, b.image,
            u.display_name AS awarded_by_name
     FROM user_badges ub
     JOIN badges b ON b.id = ub.badge_id
     JOIN users u ON u.id = b.owner_id
     WHERE ub.user_id = ?${incluirEscondidas ? '' : ' AND ub.visible = 1'}
     ORDER BY ub.awarded_at DESC`,
    [userId]
  );
}

/**
 * O retrospecto de um conjunto de participações.
 *
 * Serve tanto ao total geral quanto a cada recorte por jogo/formato — é a mesma
 * pergunta feita sobre listas diferentes.
 */
function somar(eventos) {
  const soma = (campo) => eventos.reduce((t, e) => t + e[campo], 0);
  const partidas = soma('wins') + soma('losses') + soma('draws');
  return {
    events: eventos.length,
    wins: soma('wins'),
    losses: soma('losses'),
    draws: soma('draws'),
    matches: partidas,
    // A conta mora em lib/retrospecto.js: a mesma que o perfil usa por deck e a
    // liga usa no ranking de decks.
    win_rate: aproveitamento({ wins: soma('wins'), draws: soma('draws'), matches: partidas }),
    titles: eventos.filter((e) => e.champion).length,
  };
}

function vazio() {
  return somar([]);
}

module.exports = router;
