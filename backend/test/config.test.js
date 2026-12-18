const test = require('node:test');
const assert = require('node:assert');
const {
  corsOrigins,
  trustProxy,
  dbSsl,
  sseHeartbeatMs,
  jwtSecret,
  jwtExpiresIn,
  segredosOrigem,
  ORIGENS_DEV,
  appUrl,
} = require('../src/lib/config');

// --- CORS ---

test('cors: sem variável, vale o par de desenvolvimento', () => {
  assert.deepEqual(corsOrigins({}), ORIGENS_DEV);
  assert.deepEqual(corsOrigins({ CORS_ORIGINS: '   ' }), ORIGENS_DEV);
});

test('cors: lista separada por vírgula, com espaços tolerados', () => {
  assert.deepEqual(
    corsOrigins({ CORS_ORIGINS: 'https://a.com, https://b.com' }),
    ['https://a.com', 'https://b.com']
  );
});

test('cors: "*" é aceito fora de produção e recusado dentro', () => {
  // Fora de produção abre a API de propósito, que é um uso legítimo em
  // desenvolvimento.
  assert.equal(corsOrigins({ CORS_ORIGINS: '*' }), '*');

  // Em produção, não: o app monta o `cors` com `credentials: true`, e `*` com
  // credenciais é a combinação que o navegador recusa e que o revisor lê como
  // "qualquer site pode chamar". Recusar na subida é o que impede isso de entrar
  // por uma variável trocada às pressas.
  assert.throws(
    () => corsOrigins({ CORS_ORIGINS: '*', NODE_ENV: 'production' }),
    /não é aceito em produção/
  );
});

test('cors: vazio em produção é resposta legítima, não engano', () => {
  // Com SPA e API na mesma origem não há chamada cross-origin: a lista vazia é
  // o estado correto, e o teste existe para ninguém "consertar" isso para `*`.
  assert.deepEqual(corsOrigins({ CORS_ORIGINS: ',,' }), []);
});

test('cors: vazio em produção não herda as origens de desenvolvimento', () => {
  // O CDK manda CORS_ORIGINS='' de propósito. Antes, esse vazio caía no par de
  // localhost com credenciais — no site publicado.
  assert.equal(corsOrigins({ NODE_ENV: 'production' }), false);
  assert.equal(corsOrigins({ NODE_ENV: 'production', CORS_ORIGINS: '' }), false);
  assert.equal(corsOrigins({ NODE_ENV: 'production', CORS_ORIGINS: '  ' }), false);
});

test('cors: produção ainda aceita lista explícita', () => {
  assert.deepEqual(
    corsOrigins({ NODE_ENV: 'production', CORS_ORIGINS: 'https://a.com' }),
    ['https://a.com']
  );
});

test('cors: * só quando pedido explicitamente', () => {
  assert.equal(corsOrigins({ CORS_ORIGINS: '*' }), '*');
  assert.notEqual(corsOrigins({}), '*');
});

// --- trust proxy ---

test('trust proxy: padrão de um salto', () => {
  assert.equal(trustProxy({}), 1);
});

test('trust proxy: o número do ambiente vence', () => {
  assert.equal(trustProxy({ TRUST_PROXY: '2' }), 2);
  assert.equal(trustProxy({ TRUST_PROXY: '0' }), 0);
});

test('trust proxy: lixo não vira silenciosamente 0 nem NaN', () => {
  // Um NaN aqui faria o Express tratar todo mundo como vindo do proxy, e o
  // limitador de senha passaria a ser global. Falhar alto é o único caminho.
  assert.throws(() => trustProxy({ TRUST_PROXY: 'sim' }), /TRUST_PROXY/);
  assert.throws(() => trustProxy({ TRUST_PROXY: '-1' }), /TRUST_PROXY/);
  assert.throws(() => trustProxy({ TRUST_PROXY: '1.5' }), /TRUST_PROXY/);
});

// --- TLS do banco ---

test('db ssl: desligado por padrão — o MySQL local não fala TLS', () => {
  assert.equal(dbSsl({}), undefined);
  assert.equal(dbSsl({ DB_SSL: 'false' }), undefined);
});

test('db ssl: ligado, lê a CA e exige verificação do servidor', () => {
  const ssl = dbSsl({ DB_SSL: 'true', DB_SSL_CA_PATH: '/certs/rds.pem' }, () => '---PEM---');
  assert.equal(ssl.ca, '---PEM---');
  // Cifrar sem verificar aceitaria qualquer servidor que se dissesse o banco.
  assert.equal(ssl.rejectUnauthorized, true);
  assert.equal(ssl.minVersion, 'TLSv1.2');
});

test('db ssl: ligado sem CA não sobe', () => {
  assert.throws(() => dbSsl({ DB_SSL: 'true' }), /DB_SSL_CA_PATH/);
});

test('db ssl: CA ilegível não vira aviso, vira parada', () => {
  // O modo de falhar que importa: subir com TLS desligado depois de alguém ter
  // pedido TLS é o defeito que roda meses sem ninguém ver.
  const quebrado = () => { throw new Error('ENOENT'); };
  assert.throws(
    () => dbSsl({ DB_SSL: 'true', DB_SSL_CA_PATH: '/nao/existe.pem' }, quebrado),
    /não pôde ser lido/
  );
});

// --- heartbeat do SSE ---

test('heartbeat: padrão de 15s cabe com folga no limite de 30s do CloudFront', () => {
  assert.equal(sseHeartbeatMs({}), 15000);
  assert.ok(sseHeartbeatMs({}) * 2 <= 30000, 'dois heartbeats precisam caber na janela');
});

test('heartbeat: configurável, mas não abaixo de um segundo', () => {
  assert.equal(sseHeartbeatMs({ SSE_HEARTBEAT_MS: '20000' }), 20000);
  assert.throws(() => sseHeartbeatMs({ SSE_HEARTBEAT_MS: '500' }), /SSE_HEARTBEAT_MS/);
  assert.throws(() => sseHeartbeatMs({ SSE_HEARTBEAT_MS: 'rápido' }), /SSE_HEARTBEAT_MS/);
});

// --- JWT ---

const SEGREDO_LONGO = 'x'.repeat(32);

test('jwt: sem segredo o processo não sobe, em qualquer ambiente', () => {
  assert.throws(() => jwtSecret({}), /JWT_SECRET/);
  assert.throws(() => jwtSecret({ JWT_SECRET: '   ' }), /JWT_SECRET/);
  assert.throws(() => jwtSecret({ NODE_ENV: 'production' }), /JWT_SECRET/);
});

test('jwt: em produção, segredo curto é recusado', () => {
  assert.throws(() => jwtSecret({ NODE_ENV: 'production', JWT_SECRET: 'x'.repeat(31) }), /32/);
  assert.equal(jwtSecret({ NODE_ENV: 'production', JWT_SECRET: SEGREDO_LONGO }), SEGREDO_LONGO);
});

test('jwt: fora de produção, segredo curto ainda serve', () => {
  assert.equal(jwtSecret({ JWT_SECRET: 'dev' }), 'dev');
});

test('jwt: o valor volta intacto, sem trim', () => {
  // Aparar mudaria a chave e invalidaria todo token já emitido.
  assert.equal(jwtSecret({ JWT_SECRET: ` ${SEGREDO_LONGO} ` }), ` ${SEGREDO_LONGO} `);
});

// --- segredo de origem ---

test('origem: sem variável, verificação desligada', () => {
  assert.deepEqual(segredosOrigem({}), []);
  assert.deepEqual(segredosOrigem({ ORIGIN_VERIFY_ATUAL: '  ' }), []);
});

test('origem: atual sozinho, ou atual e anterior durante a rotação', () => {
  const a = 'a'.repeat(32);
  const b = 'b'.repeat(40);
  assert.deepEqual(segredosOrigem({ ORIGIN_VERIFY_ATUAL: a }), [a]);
  assert.deepEqual(segredosOrigem({ ORIGIN_VERIFY_ATUAL: a, ORIGIN_VERIFY_ANTERIOR: b }), [a, b]);
});

test('origem: anterior sem atual é rotação pela metade, e não sobe', () => {
  assert.throws(() => segredosOrigem({ ORIGIN_VERIFY_ANTERIOR: 'b'.repeat(32) }), /rotação/);
});

test('origem: segredo curto não sobe', () => {
  assert.throws(() => segredosOrigem({ ORIGIN_VERIFY_ATUAL: 'curto' }), /32/);
  assert.throws(
    () => segredosOrigem({ ORIGIN_VERIFY_ATUAL: 'a'.repeat(32), ORIGIN_VERIFY_ANTERIOR: 'curto' }),
    /32/
  );
});

// --- Validade do token ---

test('jwt: sem JWT_EXPIRES_IN, vale 7d (a task de produção nascia sem ela e o cadastro dava 500)', () => {
  assert.equal(jwtExpiresIn({}), '7d');
  assert.equal(jwtExpiresIn({ JWT_EXPIRES_IN: '  ' }), '7d');
});

test('jwt: validade com unidade, entre 1 minuto e 30 dias', () => {
  for (const ok of ['1m', '12h', '7d', '2w', '30d', '60s']) assert.equal(jwtExpiresIn({ JWT_EXPIRES_IN: ok }), ok);
  for (const ruim of ['59s', '31d', '5w', '0m']) {
    assert.throws(() => jwtExpiresIn({ JWT_EXPIRES_IN: ruim }), /1 minuto e 30 dias/, ruim);
  }
});

test('jwt: só dígitos é recusado (no jsonwebtoken seriam milissegundos)', () => {
  for (const ruim of ['3600', '7 d', '7days', 'sete', '-1d']) {
    assert.throws(() => jwtExpiresIn({ JWT_EXPIRES_IN: ruim }), /unidade/, ruim);
  }
});

test('appUrl: fora de producao cai no ng serve', () => {
  assert.equal(appUrl({}), 'http://localhost:4200');
});

test('appUrl: em producao a ausencia derruba a subida', () => {
  // Um link apontando para localhost no e-mail de um cliente é pior do que o
  // deploy não subir.
  assert.throws(() => appUrl({ NODE_ENV: 'production' }), /APP_URL/);
});

test('appUrl: so https fora de localhost, e sem barra sobrando', () => {
  assert.equal(appUrl({ APP_URL: 'https://app.mercadiastore.online/' }), 'https://app.mercadiastore.online');
  assert.throws(() => appUrl({ APP_URL: 'http://exemplo.com' }), /https/);
  assert.throws(() => appUrl({ APP_URL: 'nao-e-url' }), /URL absoluta/);
});
