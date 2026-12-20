const router = require('express').Router();
const { v4: uuidv4 } = require('uuid');
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const db = require('../db');
const auth = require('../middleware/auth');
const requireAvaliador = require('../middleware/requireAvaliador');
const requireAdmin = require('../middleware/requireAdmin');
const { formatarMoeda } = require('../lib/moeda');
const validate = require('../middleware/validate');
const schemas = require('../schemas');
const { HttpError, asyncHandler } = require('../lib/http');
const { imageUpload, publicPath, removeFile } = require('../lib/uploads');
const { notifyUsers, equipeDeAvaliacaoIds } = require('../services/notify');
const { obterClientes } = require('../lib/valkey');
const { ValkeyStore } = require('../lib/rateLimitStore');
const {
  codigoDeOS,
  normalizarCodigo,
  tokenPublico,
  valoresDaProposta,
  impedimentoParaAvaliar,
  impedimentoParaResponder,
  impedimentoParaPagamento,
  impedimentoParaAvancar,
  impedimentoParaVoltar,
  impedimentoParaExcluir,
  dadosDaExclusao,
  statusAnterior,
  trocaOToken,
  dadosPublicos,
  DEPOIS,
} = require('../lib/avaliacao');

/**
 * Avaliação de coleção — a ordem de serviço do balcão.
 *
 * Duas plateias no mesmo recurso: a equipe, que passa por `auth` +
 * `requireAvaliador`, e o cliente, que chega por um link sem conta. As rotas do
 * cliente vivem em `/publica/:token` e **nunca** tocam nas colunas internas: elas
 * respondem pelo que `dadosPublicos` deixa sair, e só.
 */

const upload = imageUpload({
  maxBytes: 5 * 1024 * 1024,
  mensagem: 'O comprovante precisa ser PNG, JPEG, WebP ou GIF, com até 5 MB',
});

/**
 * A página pública é a única rota sem login que expõe dado pessoal (nome e
 * telefone de quem vendeu). O token tem 128 bits, então não se adivinha por
 * tentativa — o limite existe para que ninguém *tente*, e para que um link
 * vazado não vire uma varredura.
 */
const valkey = obterClientes();
const limitePublico = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => ipKeyGenerator(req.ip),
  message: { error: 'Too many attempts. Please wait a few minutes and try again.' },
  ...(valkey && { store: new ValkeyStore({ cliente: valkey.comandos }), passOnStoreError: true }),
});

// --- Apoio ---

/** Traduz o impedimento da regra pura no status HTTP que a tela espera. */
const STATUS_HTTP = {
  'api.avaliacaoNaoEncontrada': 404,
  'api.statusInvalido': 409,
  'api.jaRespondida': 409,
  'api.semRetorno': 409,
  'api.excluirDepoisDoPagamento': 409,
};

function barrar(codigo) {
  if (!codigo) return;
  throw new HttpError(STATUS_HTTP[codigo] ?? 400, 'This action is not allowed', codigo);
}

/**
 * Uma linha na história da OS.
 *
 * `autor` nulo é o cliente, e é assim que fica: ele responde por um link sem
 * login, então não há a quem atribuir — nem vamos inventar um identificador
 * guardando o IP de quem abriu o WhatsApp.
 */
function registrar(tx, { avaliacaoId, acao, de = null, para = null, autor = null, motivo = null }) {
  return tx.run(
    `INSERT INTO avaliacao_historico (id, avaliacao_id, acao, de, para, autor_id, motivo)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [uuidv4(), avaliacaoId, acao, de, para, autor, motivo]
  );
}

/** Avisa a equipe inteira — quem avaliou pode não ser quem paga. */
async function avisarEquipe(tx, code, params) {
  await notifyUsers(tx, await equipeDeAvaliacaoIds(tx), code, params);
}

/**
 * A OS, com ou sem trava.
 *
 * `travar` pede o `FOR UPDATE`, e TODA rota que muda o estado da OS precisa dele:
 * cada passo lê o status, decide pela regra pura e só então escreve. Sem a trava
 * isso é conferir fora da transação que vai escrever — dois pedidos simultâneos
 * passam os dois pela mesma regra. Medido: dois cliques em "aceitar" deixavam
 * duas linhas no histórico, e dois envios de pagamento gravavam dois
 * comprovantes, um deles órfão no disco para sempre.
 *
 * A ordem de travas é sempre a mesma — a OS primeiro, o histórico depois — e
 * nenhuma rota faz o inverso, então não há impasse a temer aqui.
 */
const buscar = (conn, id, { travar = false } = {}) =>
  conn.get(`SELECT * FROM avaliacoes WHERE id = ?${travar ? ' FOR UPDATE' : ''}`, [id]);

/** A mesma coisa pelo token do link público, que é como o cliente chega. */
const buscarPorToken = (conn, token, { travar = false } = {}) =>
  conn.get(
    `SELECT * FROM avaliacoes WHERE token_publico = ?${travar ? ' FOR UPDATE' : ''}`,
    [token]
  );

/**
 * A OS com o histórico que a ficha mostra.
 *
 * O nome de quem abriu vem por join, como na lista: `SELECT *` traz `criada_por`,
 * que é um id, e a ficha precisa do nome. Sem isto, a tela caía no travessão do
 * `|| '—'` e "Aberta por" não dizia nada em OS nenhuma — o defeito não era de
 * quem abriu, era da consulta.
 *
 * `LEFT JOIN` e não `JOIN`: quem abriu pode ter sido anonimizado desde então, e
 * uma OS não some da ficha porque a conta de quem a abriu saiu do ar.
 */
async function fichaCompleta(id) {
  const os = await db.get(
    `SELECT a.*, u.display_name AS criada_por_nome
       FROM avaliacoes a LEFT JOIN users u ON u.id = a.criada_por
      WHERE a.id = ?`,
    [id]
  );
  if (!os) throw new HttpError(404, 'Avaliação não encontrada', 'api.avaliacaoNaoEncontrada');
  const historico = await db.query(
    `SELECT h.acao, h.de, h.para, h.motivo, h.created_at, u.display_name AS autor
       FROM avaliacao_historico h LEFT JOIN users u ON u.id = h.autor_id
      WHERE h.avaliacao_id = ? ORDER BY h.created_at DESC, h.id`,
    [id]
  );
  return { ...os, historico };
}

// --- Equipe ---

/**
 * Abre a OS. O código nasce aqui porque é ele que a pessoa leva anotada.
 *
 * O sorteio pode colidir — 31^8 é muito, mas "muito" não é "nunca", e o índice
 * único é quem garante. Três tentativas cobrem qualquer cenário real; falhar
 * ruidosamente na quarta é melhor do que gravar uma OS com código repetido.
 */
router.post('/', auth, requireAvaliador, validate(schemas.criarAvaliacao), asyncHandler(async (req, res) => {
  const { nome, telefone, email = null, comentarios = null } = req.body;
  const id = uuidv4();

  for (let tentativa = 1; ; tentativa++) {
    const codigo = codigoDeOS();
    try {
      await db.transaction(async (tx) => {
        await tx.run(
          `INSERT INTO avaliacoes (id, codigo, nome, telefone, email, comentarios, criada_por)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [id, codigo, nome, telefone, email, comentarios, req.user.id]
        );
        await registrar(tx, { avaliacaoId: id, acao: 'criada', para: 'para_avaliar', autor: req.user.id });
      });
      break;
    } catch (err) {
      if (err.code === 'ER_DUP_ENTRY' && tentativa < 3) continue;
      throw err;
    }
  }

  res.status(201).json(await fichaCompleta(id));
}));

/**
 * A lista, com busca por nome, e-mail ou código.
 *
 * Resolvida no servidor como a área de usuários: são as OS de uma loja inteira,
 * e filtrar no navegador exigiria mandar todas para ele — inclusive as colunas
 * que a tela nem mostra.
 */
router.get('/', auth, requireAvaliador, asyncHandler(async (req, res) => {
  const limite = Math.min(Number(req.query.limit) || 25, 100);
  const inicio = Math.max(Number(req.query.offset) || 0, 0);
  const busca = String(req.query.q ?? '').trim();
  const status = String(req.query.status ?? '').trim();

  const onde = [];
  const valores = [];
  if (busca) {
    // O código é comparado sem hífen e sem caixa: quem digita "k7m4q2x9" quer a
    // mesma OS de quem cola "K7M4-Q2X9".
    onde.push("(a.nome LIKE ? OR a.email LIKE ? OR REPLACE(a.codigo, '-', '') LIKE ?)");
    valores.push(`%${busca}%`, `%${busca}%`, `%${normalizarCodigo(busca)}%`);
  }
  if (status) {
    onde.push('a.status = ?');
    valores.push(status);
  }
  const filtro = onde.length ? `WHERE ${onde.join(' AND ')}` : '';

  const linhas = await db.query(
    `SELECT a.id, a.codigo, a.nome, a.telefone, a.email, a.status, a.valor_bruto,
            a.valor_credito, a.valor_pix, a.escolha, a.created_at, a.updated_at,
            u.display_name AS criada_por_nome
       FROM avaliacoes a LEFT JOIN users u ON u.id = a.criada_por
       ${filtro}
      ORDER BY a.created_at DESC LIMIT ? OFFSET ?`,
    [...valores, limite, inicio]
  );
  const total = await db.get(`SELECT COUNT(*) AS n FROM avaliacoes a ${filtro}`, valores);

  // Os contadores por status alimentam as abas da lista: é a pergunta "o que
  // está esperando alguém?" respondida sem uma consulta por aba.
  const porStatus = await db.query('SELECT status, COUNT(*) AS n FROM avaliacoes GROUP BY status');

  res.json({
    avaliacoes: linhas,
    total: total.n,
    limit: limite,
    offset: inicio,
    por_status: Object.fromEntries(porStatus.map((r) => [r.status, r.n])),
  });
}));

router.get('/:id', auth, requireAvaliador, asyncHandler(async (req, res) => {
  res.json(await fichaCompleta(req.params.id));
}));

/** Corrigir o contato — telefone digitado errado é o erro mais comum do balcão. */
router.put('/:id', auth, requireAvaliador, validate(schemas.editarAvaliacao), asyncHandler(async (req, res) => {
  const os = await buscar(db, req.params.id);
  if (!os) throw new HttpError(404, 'Avaliação não encontrada', 'api.avaliacaoNaoEncontrada');

  const nome = req.body.nome?.trim() || os.nome;
  const telefone = req.body.telefone?.trim() || os.telefone;
  const email = req.body.email === undefined ? os.email : req.body.email?.trim() || null;
  const comentarios =
    req.body.comentarios === undefined ? os.comentarios : req.body.comentarios?.trim() || null;

  await db.transaction(async (tx) => {
    await tx.run(
      'UPDATE avaliacoes SET nome = ?, telefone = ?, email = ?, comentarios = ? WHERE id = ?',
      [nome, telefone, email, comentarios, os.id]
    );
    // Uma linha por campo: a ficha precisa dizer o que mudou, não que "algo mudou".
    const campos = [
      ['nome', os.nome, nome],
      ['telefone', os.telefone, telefone],
      ['email', os.email, email],
      ['comentarios', os.comentarios, comentarios],
    ];
    for (const [campo, de, para] of campos) {
      if ((de ?? '') === (para ?? '')) continue;
      await registrar(tx, {
        avaliacaoId: os.id, acao: 'editada', de: de ?? null, para: para ?? null,
        autor: req.user.id, motivo: campo,
      });
    }
  });

  res.json(await fichaCompleta(os.id));
}));

/**
 * Avaliar: link, valor e o link público nascem juntos.
 *
 * É o passo que transforma "recebi uma caixa" em proposta — e por isso é o único
 * que cria o token. Antes dele não há o que mandar para ninguém.
 */
router.post('/:id/avaliar', auth, requireAvaliador, validate(schemas.avaliarOS), asyncHandler(async (req, res) => {
  const {
    link_avaliacao, valor, percentual_credito, percentual_pix,
    valor_extra, justificativa_extra,
  } = req.body;

  const os = await db.transaction(async (tx) => {
    const os = await buscar(tx, req.params.id, { travar: true });
    barrar(impedimentoParaAvaliar({
      os, link: link_avaliacao, valor,
      extra: valor_extra, justificativaExtra: justificativa_extra,
    }));

    // O percentual é negociado por OS. Quem não manda nada fica com o padrão da
    // loja, que chega na linha pelo DEFAULT da coluna — e é ele, não uma constante
    // repetida aqui, que define o que é "o normal".
    const v = valoresDaProposta(valor, {
      credito: percentual_credito ?? os.percentual_credito,
      pix: percentual_pix ?? os.percentual_pix,
      extra: valor_extra,
    });
    // Justificativa sem extra não tem o que explicar; a regra já garantiu o inverso.
    const justificativa = v.valor_extra === '0.00' ? null : justificativa_extra?.trim() || null;
    // Uma OS que voltou para "para avaliar" perdeu o token; aqui ela ganha outro.
    const token = os.token_publico ?? tokenPublico();

      await tx.run(
        `UPDATE avaliacoes
            SET link_avaliacao = ?, valor_bruto = ?,
                percentual_credito = ?, percentual_pix = ?,
                valor_extra = ?, justificativa_extra = ?,
                valor_credito = ?, valor_pix = ?,
                token_publico = ?, status = 'avaliado'
          WHERE id = ?`,
        [link_avaliacao.trim(), v.valor_bruto,
         v.percentual_credito, v.percentual_pix,
         v.valor_extra, justificativa,
         v.valor_credito, v.valor_pix, token, os.id]
      );
      await registrar(tx, {
        avaliacaoId: os.id, acao: 'avaliada', de: os.status, para: 'avaliado',
        // Com percentual negociável, o valor bruto sozinho não responde à pergunta
        // que aparece meses depois: "por que esta OS pagou 55%?".
        autor: req.user.id,
        motivo:
          `${formatarMoeda(v.valor_bruto)} · ${v.percentual_credito}% / ${v.percentual_pix}%` +
          // O extra entra no histórico com a justificativa: um acréscimo sem
          // explicação é exatamente o que ninguém consegue defender meses depois.
          (justificativa ? ` · extra ${formatarMoeda(v.valor_extra)} (${justificativa})` : ''),
      });
    return os;
    });

    res.json(await fichaCompleta(os.id));
}));

/**
 * Confirmar o pagamento. O comprovante é opcional nos dois caminhos: no crédito
 * não há transferência a comprovar, e no pix a prova que vale está no extrato.
 */
router.post('/:id/pagamento', auth, requireAvaliador, upload.single('comprovante'),
  asyncHandler(async (req, res) => {
    const arquivo = publicPath(req.file);
    let os;
    try {
      // A regra é conferida DENTRO da transação, com a linha travada: dois
      // envios simultâneos passavam os dois e gravavam dois comprovantes — um
      // deles órfão no disco para sempre, mais duas linhas de "pagamento" numa
      // ficha que existe para auditar o que a loja pagou.
      await db.transaction(async (tx) => {
      os = await buscar(tx, req.params.id, { travar: true });
      barrar(impedimentoParaPagamento({ os, comprovante: arquivo }));
      await tx.run(
        "UPDATE avaliacoes SET comprovante = ?, status = 'para_guardar' WHERE id = ?",
        [arquivo, os.id]
      );
      await registrar(tx, {
        avaliacaoId: os.id, acao: 'pagamento', de: os.status, para: 'para_guardar',
        autor: req.user.id,
        // Com dois jeitos de pagar, "pagamento" sozinho não diz o que houve.
        motivo: os.escolha,
      });
      });
    } catch (err) {
      // O arquivo sobe no multer, antes da transação. Recusado o pagamento — por
      // regra ou por disputa com outro envio —, não deixar lixo gravado faz
      // parte de recusar.
      if (arquivo) await removeFile(arquivo);
      throw err;
    }

    res.json(await fichaCompleta(os.id));
  })
);

/** Guardar → inserir → inserido: os passos de prateleira, sem dado a pedir. */
router.post('/:id/avancar', auth, requireAvaliador, asyncHandler(async (req, res) => {
  const os = await db.transaction(async (tx) => {
    const os = await buscar(tx, req.params.id, { travar: true });
    barrar(impedimentoParaAvancar({ os }));
    const destino = DEPOIS[os.status][0];

    await tx.run('UPDATE avaliacoes SET status = ? WHERE id = ?', [destino, os.id]);
    await registrar(tx, {
      avaliacaoId: os.id, acao: 'avanco', de: os.status, para: destino, autor: req.user.id,
    });
    return os;
  });

  res.json(await fichaCompleta(os.id));
}));

/**
 * Voltar um passo, com motivo.
 *
 * Voltar de `avaliado` troca o token: a proposta antiga pode já estar
 * encaminhada num grupo, e duas propostas diferentes não podem ficar abertas ao
 * mesmo tempo. Voltar de `a_pagar` reabre a decisão do cliente — é o caminho
 * para "ela aceitou pix, mas quer crédito".
 */
router.post('/:id/voltar', auth, requireAvaliador, validate(schemas.voltarAvaliacao),
  asyncHandler(async (req, res) => {
    const os = await db.transaction(async (tx) => {
      const os = await buscar(tx, req.params.id, { travar: true });
      barrar(impedimentoParaVoltar({ os, motivo: req.body.motivo }));
      const destino = statusAnterior(os.status);
      const novoToken = trocaOToken(os.status) ? null : os.token_publico;

      await tx.run(
        `UPDATE avaliacoes
            SET status = ?, token_publico = ?,
                escolha = CASE WHEN ? = 'avaliado' THEN NULL ELSE escolha END,
                chave_pix = CASE WHEN ? = 'avaliado' THEN NULL ELSE chave_pix END
          WHERE id = ?`,
        [destino, novoToken, destino, destino, os.id]
      );
      await registrar(tx, {
        avaliacaoId: os.id, acao: 'retorno', de: os.status, para: destino,
        autor: req.user.id, motivo: req.body.motivo.trim(),
      });
      return os;
    });

    res.json(await fichaCompleta(os.id));
  })
);

/**
 * Excluir a OS. Só admin, e só antes de a loja se comprometer com dinheiro.
 *
 * É o único ato do módulo que não deixa a OS para trás. Existe para o caso que o
 * fluxo não cobria — a OS aberta por engano, o teste que ficou na lista — e não
 * para desfazer negócio: de `a_pagar` em diante a regra recusa, e o caminho é
 * `voltar` um passo por vez, cada um com motivo no histórico.
 *
 * O que sobra é uma linha em `avaliacao_exclusoes`, gravada **antes** do DELETE e
 * na mesma transação: o `avaliacao_historico` da OS cascateia junto com ela, e
 * sem esse registro apagar não deixaria vestígio nenhum.
 */
router.delete('/:id', auth, requireAdmin, validate(schemas.excluirAvaliacao),
  asyncHandler(async (req, res) => {
    const os = await buscar(db, req.params.id);
    const motivo = req.body.motivo?.trim() || null;
    barrar(impedimentoParaExcluir({ os, confirmacao: req.body.confirmacao, motivo }));

    await db.transaction(async (tx) => {
      const dados = dadosDaExclusao(os);
      await tx.run(
        `INSERT INTO avaliacao_exclusoes
           (id, codigo, nome, telefone, status_na_exclusao, valor_bruto,
            percentual_credito, percentual_pix, escolha, autor_id, motivo)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [uuidv4(), dados.codigo, dados.nome, dados.telefone, dados.status_na_exclusao,
         dados.valor_bruto, dados.percentual_credito, dados.percentual_pix,
         dados.escolha, req.user.id, motivo]
      );
      // O histórico da OS vai junto, pelo ON DELETE CASCADE da 020.
      await tx.run('DELETE FROM avaliacoes WHERE id = ?', [os.id]);
    });

    // Fora da transação, como a capa do evento: o arquivo não participa do
    // rollback, e deixá-lo no bucket criaria um anexo órfão que nenhuma linha
    // mais aponta — exatamente o lixo que `events.js` passou a limpar.
    await removeFile(os.comprovante);

    res.json({ codigo: os.codigo, excluida: true });
  })
);

// --- Cliente, pelo link ---

/** A proposta, para quem recebeu o link. Sem conta e sem nada além do combinado. */
router.get('/publica/:token', limitePublico, asyncHandler(async (req, res) => {
  const os = await db.get('SELECT * FROM avaliacoes WHERE token_publico = ?', [req.params.token]);
  if (!os) throw new HttpError(404, 'Avaliação não encontrada', 'api.avaliacaoNaoEncontrada');
  res.json(dadosPublicos(os));
}));

/**
 * Aceitar ou recusar.
 *
 * O autor fica nulo no histórico: quem respondeu não tem conta, e não é papel
 * deste sistema descobrir quem é. A ficha da equipe mostra "o cliente".
 */
router.post('/publica/:token', limitePublico, validate(schemas.responderAvaliacao),
  asyncHandler(async (req, res) => {
    const { resposta, escolha = null, chave_pix = null } = req.body;

    // Travada pela mesma razão das rotas da equipe: dois toques em "aceitar" no
    // celular do cliente passavam os dois, e o histórico ficava com duas linhas.
    // Pior, aceitar e recusar em sequência rápida gravava as duas coisas, com o
    // status valendo a que commitou por último.
    const os = await db.transaction(async (tx) => {
      const os = await buscarPorToken(tx, req.params.token, { travar: true });
      barrar(impedimentoParaResponder({ os, resposta, escolha, chavePix: chave_pix }));

      const aceitou = resposta === 'aceitar';
      const destino = aceitou ? 'a_pagar' : 'recusada';

      await tx.run(
        'UPDATE avaliacoes SET status = ?, escolha = ?, chave_pix = ? WHERE id = ?',
        [destino, aceitou ? escolha : null, aceitou && escolha === 'pix' ? chave_pix.trim() : null, os.id]
      );
      await registrar(tx, {
        avaliacaoId: os.id,
        acao: aceitou ? 'aceita' : 'recusada',
        de: 'avaliado',
        para: destino,
        motivo: aceitou ? escolha : null,
      });
      await avisarEquipe(tx, aceitou ? 'notif.avaliacaoAceita' : 'notif.avaliacaoRecusada', {
        codigo: os.codigo,
        nome: os.nome,
      });
      return os;
    });

    const atualizada = await db.get('SELECT * FROM avaliacoes WHERE id = ?', [os.id]);
    res.json(dadosPublicos(atualizada));
  })
);

module.exports = router;
