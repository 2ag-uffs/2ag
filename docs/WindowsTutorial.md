# 2ag

sistema livre para acompanhamento terapêutico longitudinal de pacientes em tratamento com óleo de Cannabis sativa. O 2ag digitaliza o ciclo de cuidado de uma clínica que prescreve fitocanabinoides: triagem por anamnese, registro de consulta e prescrição, aplicação das escalas clínicas padronizadas com cálculo dos escores, envio automatizado dos formulários de acompanhamento ao longo dos 90 dias de tratamento e visualização gráfica da evolução dos sintomas.

## projeto

sistema desenvolvido como ação de extensão no componente GCH1993 — Projeto de Integração de Extensão da Universidade Federal da Fronteira Sul (UFFS), campus Chapecó.

o que o sistema precisa fazer está em [`docs/requisitos-v2.md`](./requisitos-v2.md).

## o que você precisa instalar

o jeito mais fácil é com docker:

- docker e docker compose

para rodar sem docker:

- jdk 17 (o maven não precisa, o repositório já tem o `mvnw`)
- node 22.22 ou mais novo
- postgres

---

## rodando com docker

**1.** copie o arquivo de exemplo das configurações:

```bash
cp .env.example .env
```

**2.** abra o `.env` e preencha:

- `POSTGRES_PASSWORD`: uma senha para o banco
- `JWT_SECRET`: a chave que assina a sessão. para gerar uma, use `openssl rand -base64 48`
- `ADMIN_EMAIL` e `ADMIN_PASSWORD`: a conta administrativa, criada na primeira subida. é ela que cria as contas de prescritor
- `PUBLIC_URL`: o endereço onde as pessoas abrem o sistema, com https. vai nos links enviados por e-mail. no seu computador, `https://localhost`
- `CLINIC_NAME`, `CLINIC_CNPJ` e `CLINIC_DPO_CONTACT`: a razão social, o CNPJ e o contato do encarregado de dados, que entram no termo de consentimento. no seu computador use valores de treino, que não são de clínica nenhuma, como os do `scripts/ci-compose-smoke.sh`: `Clinica de Teste do CI`, `00.000.000/0000-00` e `encarregado-ci@email.com`
- `MAIL_HOST`, `MAIL_USERNAME`, `MAIL_PASSWORD` e `MAIL_FROM`: o servidor de e-mail que manda o link de senha nova e o link que confirma a troca do e-mail de acesso. sem `MAIL_HOST` o e-mail não sai e o log mostra só o destinatário e o assunto, sem o link

sem e-mail configurado, quem esquece a senha depende do administrador: em *Prescritores*, o botão **Senha nova** gera o link de recuperação na tela, para o administrador entregar à pessoa. ele pede a senha do próprio administrador e fica registrado na auditoria. o link de primeiro acesso de uma conta nova de prescritor funciona igual: sem e-mail, aparece na tela. a senha do administrador ele mesmo troca em *Perfil* enquanto lembra a atual. se esquecer e não houver e-mail, ela volta pelo `.env`: coloque uma senha nova em `ADMIN_PASSWORD`, acrescente a linha `ADMIN_PASSWORD_RESET=true` e suba de novo com `docker compose up`. entre com a senha nova, apague a linha `ADMIN_PASSWORD_RESET` e suba de novo, porque enquanto ela estiver lá a senha volta para a do `.env` a cada subida (veja *problemas comuns* no [`guia-de-deploy.md`](./guia-de-deploy.md#problemas-comuns)).

`POSTGRES_PASSWORD`, `JWT_SECRET`, `PUBLIC_URL`, `CLINIC_NAME`, `CLINIC_CNPJ` e `CLINIC_DPO_CONTACT` não têm valor padrão de propósito: sem elas a aplicação não sobe. o `PUBLIC_URL` precisa ser exatamente o endereço pelo qual as pessoas abrem o sistema — com ele errado, o login funciona e todo o resto responde `403`.

sem `ADMIN_EMAIL` e `ADMIN_PASSWORD` o sistema sobe normalmente, mas nenhuma conta é criada e ninguém consegue entrar: o autocadastro do paciente exige convite, o convite exige prescritor e o prescritor exige administrador. o log da api avisa quando isso acontece; preencha as duas e suba de novo.

**3.** gere um certificado só para o seu computador, porque o nginx não sobe sem certificado:

```bash
./scripts/gerar-certificado-local.sh
```

**4.** suba tudo:

```bash
docker compose up
```

abra https://localhost. o navegador avisa que o certificado não é confiável, porque ele acabou de ser gerado no seu computador: aceite o aviso, mas não instale o certificado como confiável, senão o navegador passa a exigir https também no `npm run dev`. o nginx do front entrega a tela pela porta 443, redireciona a 80 para https e repassa as chamadas de `/api` para o backend, então só essas duas portas ficam expostas. o banco não fica acessível de fora da rede do compose.

os dados ficam num volume e não somem quando os containers param. para parar, use `ctrl+c`.

> o `.env.example` já vem com `SESSION_SECURE_COOKIE=true`, que é o valor do servidor e do compose no computador, os dois em https. só o `npm run dev` sem docker roda em http, e aí a variável precisa ser `false` (veja a seção seguinte). a api confere na subida que o valor combina com o esquema do `PUBLIC_URL` e recusa subir quando não combina.

---

## rodando sem docker

### 1. o banco

```sql
create user admindoisag with password 'a_senha_que_voce_quiser';
create database doisag owner admindoisag;
```

há um passo a passo mais detalhado em [`database/README.md`](../database/README.md).

### 2. a api

```bash
cd backend/doisag
export DATABASE_PASSWORD='a_senha_que_voce_criou'
export JWT_SECRET="$(openssl rand -base64 48)"
export PUBLIC_URL=http://localhost:5173
export SESSION_SECURE_COOKIE=false
export SEED_DADOS_TESTE=true
export SPRING_PROFILES_ACTIVE=dev
./mvnw spring-boot:run
```

> o perfil `dev` deixa a api subir sem os dados da clínica no termo (`CLINIC_NAME`, `CLINIC_CNPJ` e `CLINIC_DPO_CONTACT`), com os colchetes no lugar deles. no servidor e no compose as três são obrigatórias.

> **aqui é http de propósito:** sem docker não tem nginx nem certificado, o vite serve a tela em http://localhost:5173, e por isso `SESSION_SECURE_COOKIE=false` e `PUBLIC_URL` com `http://`. é o único lugar onde esses dois valores são esses. no servidor e no compose eles são `true` e `https://`.

a api sobe em http://localhost:8080/api. no intellij, as variáveis vão em `run` → `edit configurations` → `environment variables`.

### 3. a tela

em outro terminal:

```bash
cd frontend
npm install
npm run dev
```

abra http://localhost:5173. em desenvolvimento o vite repassa `/api` para a porta 8080, do mesmo jeito que o nginx faz no docker.

### sem postgres, só para olhar as telas

a api também sobe com o banco em memória dos testes, no lugar dos passos 1 e 2. os dados somem quando ela para:

```bash
cd backend/doisag
./mvnw spring-boot:test-run "-Dspring-boot.run.arguments=--spring.profiles.active=test --api.seed.enabled=true --api.session.secure-cookie=false"
```

> **porta 8080 ocupada:** suba a api em outra porta (`export SERVER_PORT=8081`, ou `--server.port=8081` junto dos argumentos acima) e crie o arquivo `frontend/.env.local` com a linha `API_URL=http://localhost:8081`.

### contas de teste

com `SEED_DADOS_TESTE=true` a api cria três contas, todas com a senha `Senha@123`:

| perfil | nome | e-mail |
| :--- | :--- | :--- |
| administrador | Administrador de Teste | admin@email.com |
| prescritor | Ana Lima | prescritor@email.com |
| paciente | Maria Souza | paciente@email.com |

na primeira subida o seed também cria dados fictícios para demonstração: horários de atendimento, consultas, prescrições, dois meses de diário da Maria e mais quatro pacientes (`joao.almeida`, `renata.dias`, `paulo.nunes` e `carla.menezes`) e um segundo prescritor (`carlos.pereira`), todos `@email.com` com a mesma senha. nomes, cpfs e históricos são inventados.

com o `ADMIN_EMAIL` preenchido no `.env`, só a conta dele administra: a administração de teste (`admin@email.com`) nasce desativada, e você entra na administração com o `ADMIN_EMAIL` e a senha do `ADMIN_PASSWORD`. sem o `ADMIN_EMAIL`, como na api rodando sem docker pelo comando acima, a `admin@email.com` entra normalmente.

o seed nunca pode ser ligado em produção: no `.env` do servidor a variável `SEED_DADOS_TESTE` nem deve existir. como segunda trava, a api ignora o seed em qualquer `PUBLIC_URL` com `https://` que não seja `localhost`.

> **banco local antigo:** as migrações foram consolidadas numa base única em 13/09/2026. quem já tinha um banco de antes dessa data precisa recriá-lo: `docker compose down -v` com docker, ou `drop database doisag;` seguido de `create database doisag owner admindoisag;` sem docker.

---

## rodando os testes

```bash
cd backend/doisag
./mvnw clean install
```

não precisa de postgres: os testes usam banco em memória.

```bash
cd frontend
npm run lint
npm test
npm run build
```

os testes do front usam vitest e testing library e ficam ao lado do arquivo testado, como `initials.test.js` junto de `initials.js`. o ci do github roda tudo isso a cada push e também confere se as imagens do docker continuam montando. os testes que abrem o sistema num navegador de verdade ficam na pasta `e2e/`, e como rodar está no [README dela](../e2e/README.md).

---

## colocando no ar

o passo a passo do servidor, uma VPS alugada para a clínica (docker, domínio, certificado, `.env` de produção, primeira entrada, backup e atualização) está em [`docs/guia-de-deploy.md`](./guia-de-deploy.md). a seção *rodando com docker* acima é a receita do computador de desenvolvimento, não a do servidor.

---

## backup

o banco tem script de backup e de restauração em [`scripts/`](../scripts), e o procedimento está em [`docs/backup-e-restauracao.md`](./backup-e-restauracao.md). o backup sai cifrado com o `age` (chave pública em `BACKUP_AGE_PUBKEY` no `.env`, privada guardada fora do servidor) e roda pelo compose, sem precisar de senha nem de porta aberta:

```bash
./scripts/backup-banco.sh /var/backups/2ag
```

precisa do `age` instalado no servidor (`apt install age`). com o postgres instalado na própria máquina, sem compose, `BACKUP_VIA_COMPOSE=false` e o `pg_dump` e o `pg_restore` 17 instalados.

o backup do dia não substitui o do dia anterior, porque o prontuário tem guarda mínima de 20 anos. a pasta do servidor guarda só os últimos 30 dias, então a cópia para fora do servidor precisa existir antes disso. e backup que ninguém restaurou não vale: o documento tem a tabela onde cada teste de restauração fica registrado.

---

## onde fica cada coisa

```
backend/     a api, em java com spring boot
frontend/    a tela, em react
database/    a modelagem de 2025 e o passo a passo de instalação do banco
e2e/         os testes que abrem o sistema num navegador de verdade
docs/        requisitos, guia de deploy, backup, segurança, escalas clínicas, identidade visual e documentos da extensão
```

---

## licença

[agpl-3.0](../LICENSE). qualquer clínica pode baixar, usar e mudar. quem mudar e oferecer como serviço precisa publicar as mudanças também.