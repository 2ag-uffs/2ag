#!/usr/bin/env bash
# sobe a pilha do compose com os dados de demonstracao e roda os testes da pasta e2e num Chrome sem janela,
# contra https://localhost (nginx, postgres e cookie __Host-session, como no servidor)
# antes dele: npm ci --ignore-scripts na pasta e2e
set -euo pipefail

# troca o .env e no fim apaga o banco do compose: no computador de alguem isso perderia dado
if [ "${CI:-}" != "true" ]; then
    echo "este script so roda no ci. no seu computador siga o e2e/README.md" >&2
    exit 1
fi

# o seed so vale com https em localhost: a api ignora ele em qualquer outro endereco https
# sem ADMIN_EMAIL de proposito: com ele a administracao de demonstracao nasce desativada
cat > .env <<EOF
POSTGRES_DB=doisag
POSTGRES_USER=admindoisag
POSTGRES_PASSWORD=senha-do-banco-do-ci
JWT_SECRET=chave-de-mentira-do-ci-com-tamanho-suficiente-pra-assinar-0123456789
SEED_DADOS_TESTE=true
SESSION_SECURE_COOKIE=true
PUBLIC_URL=https://localhost
CLINIC_NAME=Clinica de Teste do CI
CLINIC_CNPJ=00.000.000/0000-00
CLINIC_DPO_CONTACT=encarregado-ci@email.com
EOF

cleanup() {
    local status=$?
    if [ "$status" -ne 0 ]; then
        # a 443 do runner ja apareceu ocupada uma vez: mostra quem escuta nas portas
        sudo ss -ltnp || true
        docker compose logs --no-color || true
    fi
    docker compose down -v || true
}
trap cleanup EXIT

# o nginx n sobe sem certificado
./scripts/gerar-certificado-local.sh localhost

# o --wait espera os healthchecks: banco, api e o nginx
docker compose up --build --wait --wait-timeout 300

# a api responde antes de o seed acabar, entao espera a linha q ele escreve no fim
# o grep le o log inteiro de proposito: com -q ele fecha antes e o pipefail acusa erro
seeded=false
for attempt in $(seq 1 60); do
    if docker compose logs --no-color api | grep "seed de desenvolvimento criou os dados de demonstracao" > /dev/null; then
        seeded=true
        break
    fi
    sleep 2
done
[ "$seeded" = "true" ] || { echo "os dados de demonstracao n foram criados"; exit 1; }

(cd e2e && E2E_URL=https://localhost npm test)
