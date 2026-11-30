#!/usr/bin/env bash
# Publica o hotsite do Joga Junto em jogajunto.<zona>.
#
#   scripts/publicar-hotsite.sh
#
# Não há build: a pasta jogajunto/ é HTML, CSS e JS prontos. O que sobe é só o
# que o navegador pede — as referências de design, o Apps Script e o README
# ficam de fora (o Apps Script roda na conta Google, não neste bucket).
#
# Cache curto em tudo, porque nenhum arquivo tem hash no nome: trocar o logo
# mantendo o nome precisa expirar rápido. A invalidação cobre o resto.
set -euo pipefail
# shellcheck source=scripts/aws-env.sh
. "$(dirname "$0")/aws-env.sh"

[ "$#" -eq 0 ] || falha "argumento desconhecido: $1"

MANASYNC_PULAR_DOCKER=1 preparar_ambiente

BUCKET="$(saida_stack JogaJuntoHotsite BucketHotsite)"
DISTRIBUICAO="$(saida_stack JogaJuntoHotsite DistribuicaoId)"
SITE="${MANASYNC_DIR_HOTSITE:-$RAIZ/jogajunto}"

[ -f "$SITE/index.html" ] || falha "$SITE/index.html não existe"

# Se o endpoint não foi preenchido, o formulário não grava na planilha: a página
# sobe funcionando, mas ninguém se inscreve. Melhor saber agora que no evento.
if ! grep -q "^const ENDPOINT_INSCRICAO = 'https://" "$SITE/conteudo.js"; then
  aviso "ENDPOINT_INSCRICAO vazio em conteudo.js — as inscrições vão avisar que ainda não abriram"
  confirmar "publicar mesmo assim?" || falha "cancelado"
fi

FORA=(--exclude 'references/*' --exclude 'apps-script/*' --exclude 'README.md' --exclude '.*')

info "publicando em s3://$BUCKET"
# `--delete` tira do bucket o que saiu da pasta; os --exclude valem dos dois lados,
# então nada que nunca subiu é procurado lá.
aws_ s3 sync "$SITE" "s3://$BUCKET" --delete --only-show-errors \
  "${FORA[@]}" --exclude index.html \
  --cache-control 'public, max-age=300'
# index.html por último: só depois de os arquivos que ele referencia existirem.
aws_ s3 cp "$SITE/index.html" "s3://$BUCKET/index.html" --only-show-errors \
  --cache-control 'no-cache' --content-type 'text/html; charset=utf-8'
ok "arquivos publicados"

aws_ cloudfront create-invalidation --distribution-id "$DISTRIBUICAO" --paths '/*' >/dev/null
ok "invalidação criada na distribuição $DISTRIBUICAO"
