const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { ambiente, saida } = require('./ajuda');

const REGRAS = [
  saida('JogaJuntoHotsite', 'BucketHotsite', 'jogajunto-site-xyz'),
  saida('JogaJuntoHotsite', 'DistribuicaoId', 'E999ZZZ'),
  { ferramenta: 'aws', padrao: '^s3 (sync|cp)' },
  { ferramenta: 'aws', padrao: '^cloudfront create-invalidation', stdout: '{}' },
];

/** Uma pasta jogajunto/ como a do repositório. */
function comSite(t, { comIndex = true, endpoint = 'https://script.google.com/macros/s/AKfy/exec' } = {}) {
  const amb0 = ambiente(t, { regras: REGRAS });
  const site = path.join(amb0.dir, 'jogajunto');
  fs.mkdirSync(path.join(site, 'assets', 'img'), { recursive: true });
  fs.mkdirSync(path.join(site, 'references'), { recursive: true });
  fs.mkdirSync(path.join(site, 'apps-script'), { recursive: true });
  if (comIndex) fs.writeFileSync(path.join(site, 'index.html'), '<html></html>');
  fs.writeFileSync(path.join(site, 'conteudo.js'), `const ENDPOINT_INSCRICAO = '${endpoint}';\n`);
  fs.writeFileSync(path.join(site, 'assets', 'img', 'logo-jogajunto.png'), '');
  fs.writeFileSync(path.join(site, 'references', '1.png'), '');
  fs.writeFileSync(path.join(site, 'apps-script', 'Codigo.gs'), '');
  fs.writeFileSync(path.join(site, 'README.md'), '');
  return ambiente(t, { regras: REGRAS, env: { MANASYNC_DIR_HOTSITE: site } });
}

const chamadasS3 = (amb) =>
  amb.chamadas().filter((c) => c.ferramenta === 'aws' && /^(s3|cloudfront)/.test(c.linha)).map((c) => c.linha);

test('publicar hotsite: sobe no bucket do hotsite, index.html por último, depois invalida', (t) => {
  const amb = comSite(t);
  const r = amb.rodar('publicar-hotsite.sh');
  assert.equal(r.codigo, 0, r.erro + amb.resumo());

  const [sync, index, invalidacao] = chamadasS3(amb);
  assert.match(sync, /^s3 sync .* s3:\/\/jogajunto-site-xyz --delete/);
  assert.match(sync, /--cache-control public, max-age=300/);
  assert.match(index, /^s3 cp .*index\.html s3:\/\/jogajunto-site-xyz\/index\.html/);
  assert.match(index, /--cache-control no-cache/);
  assert.match(index, /--content-type text\/html; charset=utf-8/);
  assert.match(invalidacao, /^cloudfront create-invalidation --distribution-id E999ZZZ --paths \/\*/);
});

test('publicar hotsite: referências, Apps Script e README não vão para a web', (t) => {
  const amb = comSite(t);
  assert.equal(amb.rodar('publicar-hotsite.sh').codigo, 0);
  const [sync] = chamadasS3(amb);
  // prints do Instagram e o código que roda na conta Google não têm o que fazer no bucket
  assert.match(sync, /--exclude references\/\*/);
  assert.match(sync, /--exclude apps-script\/\*/);
  assert.match(sync, /--exclude README\.md/);
});

test('publicar hotsite: não toca no bucket nem na distribuição da SPA', (t) => {
  const amb = comSite(t);
  assert.equal(amb.rodar('publicar-hotsite.sh').codigo, 0);
  const resumo = amb.resumo();
  assert.doesNotMatch(resumo, /ManaSyncBorda/, 'publicar o hotsite não pode ler a stack da SPA');
  assert.doesNotMatch(resumo, /BucketSpa/);
});

test('publicar hotsite: sem index.html, não publica nada', (t) => {
  const amb = comSite(t, { comIndex: false });
  const r = amb.rodar('publicar-hotsite.sh');
  assert.notEqual(r.codigo, 0);
  assert.match(r.erro, /index\.html não existe/);
  assert.equal(amb.indice('aws', '^s3'), -1);
});

test('publicar hotsite: endpoint vazio avisa antes de subir', (t) => {
  // sem endpoint a página sobe bonita e ninguém consegue se inscrever
  const amb = comSite(t, { endpoint: '' });
  const r = amb.rodar('publicar-hotsite.sh');
  assert.match(r.erro, /ENDPOINT_INSCRICAO vazio/);
  assert.equal(r.codigo, 0, 'com MANASYNC_SIM=1 a confirmação passa e publica');
});

test('publicar hotsite: argumento desconhecido para antes de qualquer chamada', (t) => {
  const amb = comSite(t);
  const r = amb.rodar('publicar-hotsite.sh', ['--sem-build']);
  assert.notEqual(r.codigo, 0);
  assert.match(r.erro, /argumento desconhecido/);
  assert.equal(amb.indice('aws', '^s3'), -1);
});
