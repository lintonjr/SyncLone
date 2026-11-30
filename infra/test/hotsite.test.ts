import { test } from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Template } from 'aws-cdk-lib/assertions';
import { CONTA_TESTE, CONTEXTO_TESTE, montarTeste, unico } from './ajuda';

const CERT_HOTSITE = CONTEXTO_TESTE['manasync:hotsiteCertificateArn'] as string;

const comHotsite = () => {
  const m = montarTeste();
  assert.ok(m.stacks.hotsite, 'a stack do hotsite deveria existir');
  return Template.fromStack(m.stacks.hotsite!);
};

test('hotsite: sem o certificado, a stack não é montada e o ManaSync segue', () => {
  const m = montarTeste({ 'manasync:hotsiteCertificateArn': '' });
  assert.equal(m.stacks.hotsite, undefined);
  // o resto do app continua de pé: é o ponto de o hotsite ser opcional
  assert.ok(m.stacks.borda && m.stacks.aplicacao);
});

test('hotsite: responde em jogajunto.<zona>, com o certificado próprio', () => {
  const dist = unico(comHotsite(), 'AWS::CloudFront::Distribution').Properties.DistributionConfig;
  assert.deepEqual(dist.Aliases, ['jogajunto.mercadiastore.online']);
  assert.equal(dist.ViewerCertificate.AcmCertificateArn, CERT_HOTSITE);
  assert.equal(dist.DefaultRootObject, 'index.html');
});

test('hotsite: não compartilha bucket nem distribuição com a SPA', () => {
  // Se compartilhasse, o --delete de publicar-spa.sh apagaria o hotsite.
  const m = montarTeste();
  const bucketHotsite = m.stacks.hotsite!.bucket.node.path;
  assert.notEqual(bucketHotsite, m.stacks.borda.bucketSpa.node.path);
  assert.notEqual(
    m.stacks.hotsite!.distribuicao.node.path,
    m.stacks.borda.distribuicao.node.path
  );
});

test('hotsite: bucket privado, cifrado e só por HTTPS', () => {
  const tpl = comHotsite();
  const bucket = unico(tpl, 'AWS::S3::Bucket');
  assert.deepEqual(bucket.Properties.PublicAccessBlockConfiguration, {
    BlockPublicAcls: true, BlockPublicPolicy: true, IgnorePublicAcls: true, RestrictPublicBuckets: true,
  });
  assert.ok(bucket.Properties.BucketEncryption, 'sem cifragem em repouso');
  const politica = unico(tpl, 'AWS::S3::BucketPolicy').Properties.PolicyDocument;
  const negaHttp = politica.Statement.find((s: any) => s.Effect === 'Deny' && s.Condition?.Bool?.['aws:SecureTransport'] === 'false');
  assert.ok(negaHttp, 'faltou negar acesso sem TLS');
});

test('hotsite: o CSP libera exatamente o que a página usa, e nada mais', () => {
  const politicas = comHotsite().findResources('AWS::CloudFront::ResponseHeadersPolicy');
  const csp = Object.values(politicas)[0] as any;
  const valor = csp.Properties.ResponseHeadersPolicyConfig.SecurityHeadersConfig.ContentSecurityPolicy.ContentSecurityPolicy;

  // o que a página realmente precisa
  assert.match(valor, /font-src https:\/\/fonts\.gstatic\.com/);
  assert.match(valor, /style-src[^;]*https:\/\/fonts\.googleapis\.com/);
  // o Apps Script responde pelo googleusercontent: sem ele o envio morre no redirect
  assert.match(valor, /connect-src[^;]*https:\/\/script\.googleusercontent\.com/);
  assert.match(valor, /connect-src[^;]*https:\/\/script\.google\.com/);
  // e o que não pode
  assert.match(valor, /default-src 'none'/);
  assert.match(valor, /frame-ancestors 'none'/);
  assert.match(valor, /form-action 'none'/, 'submit nativo não pode sair da página');
  assert.doesNotMatch(valor, /script-src[^;]*unsafe-inline/, 'script inline não é usado pela página');
});

test('hotsite: HTTPS obrigatório e TLS moderno', () => {
  const dist = unico(comHotsite(), 'AWS::CloudFront::Distribution').Properties.DistributionConfig;
  assert.equal(dist.DefaultCacheBehavior.ViewerProtocolPolicy, 'redirect-to-https');
  assert.equal(dist.ViewerCertificate.MinimumProtocolVersion, 'TLSv1.2_2021');
});

test('hotsite: A e AAAA apontando para a distribuição', () => {
  const tpl = comHotsite();
  for (const tipo of ['A', 'AAAA']) {
    const r = unico(tpl, 'AWS::Route53::RecordSet', (p) => p.Type === tipo);
    assert.equal(r.Properties.Name, 'jogajunto.mercadiastore.online.');
    assert.ok(r.Properties.AliasTarget, `${tipo} precisa ser alias`);
  }
});

test('hotsite: domínio fora da zona é recusado no synth', () => {
  assert.throws(
    () => montarTeste({ 'manasync:hotsiteDomainName': 'jogajunto.outrodominio.com' }),
    /precisa estar dentro da zona/
  );
});

test('hotsite: certificado fora de us-east-1 é recusado no synth', () => {
  assert.throws(
    () => montarTeste({ 'manasync:hotsiteCertificateArn': `arn:aws:acm:us-east-2:${CONTA_TESTE}:certificate/abc` }),
    /us-east-1/
  );
});

test('hotsite: certificado de outra conta é recusado no synth', () => {
  assert.throws(
    () => montarTeste({ 'manasync:hotsiteCertificateArn': 'arn:aws:acm:us-east-1:999988887777:certificate/abc' }),
    /conta do projeto/
  );
});

test('hotsite: o cdk.json versionado tem o domínio, nunca o ARN do certificado', () => {
  // O repositório é público e o ARN carrega o ID da conta: ele mora no
  // cdk.context.json, fora do git (scripts/certificado.sh --hotsite grava lá).
  const cdkJson = JSON.parse(readFileSync(join(__dirname, '..', 'cdk.json'), 'utf8'));
  assert.equal(cdkJson.context['manasync:hotsiteDomainName'], 'jogajunto.mercadiastore.online');
  assert.equal(cdkJson.context['manasync:hotsiteCertificateArn'], undefined);
  for (const [chave, valor] of Object.entries(cdkJson.context)) {
    assert.doesNotMatch(String(valor), /:\d{12}:/, `${chave} tem um ID de conta`);
  }
});
