import { CfnOutput, Duration, RemovalPolicy, Stack, StackProps } from 'aws-cdk-lib';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import * as acm from 'aws-cdk-lib/aws-certificatemanager';
import * as route53 from 'aws-cdk-lib/aws-route53';
import * as targets from 'aws-cdk-lib/aws-route53-targets';
import { Construct } from 'constructs';
import { ManaSyncConfig } from './config';
import { reconhecer } from './nag';

interface HotsiteStackProps extends StackProps {
  readonly config: ManaSyncConfig;
  readonly domainName: string;
  readonly certificateArn: string;
}

/**
 * Para onde o navegador pode falar. A página carrega fontes do Google e manda a
 * inscrição para o Apps Script — que responde de `googleusercontent.com`, porque
 * o `/exec` redireciona para lá. Sem esse segundo nome o envio falha no redirect.
 *
 * `unsafe-inline` em style: o HTML tem atributo `style=` em um lugar. Em script
 * não há inline nenhum, por isso ali fica só `self`.
 */
const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src https://fonts.gstatic.com",
  "img-src 'self' data:",
  "connect-src https://script.google.com https://script.googleusercontent.com",
  "base-uri 'none'",
  // o envio é por fetch; nenhum submit nativo deve sair daqui
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');

/**
 * O hotsite do Joga Junto: um bucket e uma distribuição, só isso.
 *
 * Distribuição própria, e não um comportamento a mais na borda do ManaSync, por
 * dois motivos: o CloudFront escolhe comportamento por caminho e não por host —
 * servir dois domínios numa distribuição exigiria mexer na CloudFront Function
 * que hoje atende a SPA em produção; e `scripts/publicar-spa.sh` roda com
 * `--delete`, então o hotsite dentro do bucket da SPA seria apagado no próximo
 * deploy do aplicativo. Distribuição separada não tem custo fixo (o CloudFront
 * cobra por requisição), então o isolamento sai de graça.
 */
export class HotsiteStack extends Stack {
  readonly bucket: s3.Bucket;
  readonly distribuicao: cloudfront.Distribution;

  constructor(scope: Construct, id: string, props: HotsiteStackProps) {
    super(scope, id, props);
    const { config, domainName, certificateArn } = props;

    const zona = route53.HostedZone.fromHostedZoneAttributes(this, 'Zona', {
      hostedZoneId: config.hostedZoneId,
      zoneName: config.zoneName,
    });

    // Emitido fora do CDK, em us-east-1 (scripts/certificado.sh --hotsite).
    const certificado = acm.Certificate.fromCertificateArn(this, 'Certificado', certificateArn);

    this.bucket = new s3.Bucket(this, 'Site', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      // Página estática reconstruível a partir do git.
      removalPolicy: RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });

    const cabecalhos = new cloudfront.ResponseHeadersPolicy(this, 'Cabecalhos', {
      comment: 'JogaJunto: hotsite',
      securityHeadersBehavior: {
        contentTypeOptions: { override: true },
        frameOptions: { frameOption: cloudfront.HeadersFrameOption.DENY, override: true },
        referrerPolicy: {
          referrerPolicy: cloudfront.HeadersReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN,
          override: true,
        },
        strictTransportSecurity: {
          accessControlMaxAge: Duration.days(365),
          includeSubdomains: true,
          override: true,
        },
        contentSecurityPolicy: { contentSecurityPolicy: CSP, override: true },
      },
    });

    this.distribuicao = new cloudfront.Distribution(this, 'Distribuicao', {
      comment: `JogaJunto ${config.env}`,
      domainNames: [domainName],
      certificate: certificado,
      // Uma página só: `/` resolve sem precisar de função de reescrita.
      defaultRootObject: 'index.html',
      httpVersion: cloudfront.HttpVersion.HTTP2_AND_3,
      minimumProtocolVersion: cloudfront.SecurityPolicyProtocol.TLS_V1_2_2021,
      // Classe completa: as bordas da América do Sul só existem nela, e o público é de Manaus.
      priceClass: cloudfront.PriceClass.PRICE_CLASS_ALL,
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(this.bucket),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        responseHeadersPolicy: cabecalhos,
        cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
        compress: true,
      },
    });

    reconhecer(this.bucket, 'AwsSolutions-S1', 'Access logs de S3 cobram por requisição e armazenamento; fora do orçamento atual.');
    reconhecer(this.distribuicao, 'AwsSolutions-CFR1', 'Sem restrição geográfica: evento aberto ao público.');
    reconhecer(this.distribuicao, 'AwsSolutions-CFR2', 'WAF (~US$ 5/mês + regras) fora do escopo; o site é estático e não tem backend próprio.');
    reconhecer(this.distribuicao, 'AwsSolutions-CFR3', 'Logs de acesso do CloudFront fora do orçamento atual.');

    const alvo = route53.RecordTarget.fromAlias(new targets.CloudFrontTarget(this.distribuicao));
    new route53.ARecord(this, 'A', { zone: zona, recordName: domainName, target: alvo });
    new route53.AaaaRecord(this, 'Aaaa', { zone: zona, recordName: domainName, target: alvo });

    new CfnOutput(this, 'BucketHotsite', { value: this.bucket.bucketName });
    new CfnOutput(this, 'DistribuicaoId', { value: this.distribuicao.distributionId });
  }
}
