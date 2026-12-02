# e2e do 2ag

testes que abrem o sistema inteiro num Chrome sem janela, com [Playwright](https://playwright.dev). cada arquivo de `tests/` é um caso do [plano de testes](../docs/qa/plano-de-testes.md), e o plano diz [o que de cada um ainda precisa de uma pessoa](../docs/qa/plano-de-testes.md#casos-que-o-e2e-também-roda).

| arquivo | caso | o que confere |
| :--- | :--- | :--- |
| `1-ct-05-invite.spec.js` | CT-05 | convite cancelado, usado e sem link, cadastro com e-mail ou CPF repetido e o aviso à prescritora |
| `2-ct-09-carlos-on-maria-chart.spec.js` | CT-09 | prescritor nas telas e na api do prontuário de uma paciente que não é dele, a lista de pacientes dele, e o voltar do navegador na aba em que a outra prescritora saiu |
| `3-ct-10-maria-on-other-patient.spec.js` | CT-10 | paciente nas escalas de outro paciente |
| `4-ct-11-access-trail.spec.js` | CT-11 | histórico de acesso do prontuário e auditoria da administração |
| `5-ct-02-login-block.spec.js` | CT-02 | bloqueio do login, igual para o e-mail sem cadastro |

o número no começo do nome é a ordem: o Playwright roda os arquivos em ordem alfabética, e o bloqueio do login fica por último. além do que cada caso confere, qualquer erro de javascript na página ou resposta 5xx derruba o teste.

## só no próprio computador

**nunca aponte estes testes para um servidor.** eles criam contas, mexem nos convites e bloqueiam logins. o `playwright.config.js` recusa qualquer endereço que não seja `localhost`, `127.0.0.1` ou `[::1]`, e o Chrome dos testes só resolve esses três, então um redirecionamento para outra máquina não segue. um túnel ou um proxy local que leva a outra máquina passa por essa trava: não use.

## rodando

precisa do Node 22 e do Google Chrome instalado. o Playwright usa esse Chrome e não baixa navegador nenhum: não rode `playwright install`.

1. suba a api com o banco em memória e os dados de demonstração, e o front com `npm run dev`, como está em [ambiente](../docs/qa/plano-de-testes.md#ambiente).
2. espere no log da api a linha *seed de desenvolvimento criou os dados de demonstracao*.
3. rode:

```bash
cd e2e
npm ci --ignore-scripts
npm test
```

com o front em outro endereço, diga qual é. no bash, `E2E_URL=http://localhost:5192 npm test`; no PowerShell, `$env:E2E_URL='http://localhost:5192'` antes do comando. contra a pilha do compose no próprio computador, com `SEED_DADOS_TESTE=true` e o `ADMIN_EMAIL` vazio no `.env`, é `E2E_URL=https://localhost`.

- **sempre num banco recém-criado.** a suíte deixa contas criadas e um login bloqueado: antes de rodar de novo, reinicie a api (com o compose, `docker compose down -v` apaga o banco inteiro, então só num banco de teste).
- leva uns 3 minutos. o nginx deixa passar 10 logins e cadastros por minuto de cada endereço, e a suíte respeita esse limite também fora do nginx: `support/auth.js` segura a chamada que passaria dele, e cada conta entra uma vez só sempre que o caso deixa. depois de um teste que falha, o seguinte que precisa entrar espera um minuto.
- com o compose, um teste que falha às 8h ou à meia-noite de Brasília pode ser só a hora: às 8h a tarefa diária fecha as escalas vencidas, e à meia-noite muda o dia que a trilha mostra. rode de novo num banco recém-criado.
- para rodar um caso só: `npm test -- 2-ct-09`.

no ci, o job `e2e` do `ci.yml` roda o `scripts/ci-e2e.sh`, que sobe a pilha do compose, roda a suíte e derruba tudo.

## escrevendo um caso

- procure as coisas na tela pelo papel, pelo rótulo ou pelo texto que a pessoa vê, e espere pela tela com o `expect` do Playwright, sem pausa fixa.
- confira também o lado bom, com quem pode ver, para o teste não passar numa tela vazia.
- os números de paciente, consulta e resposta saem da api, com a sessão de quem pode ver.
- caso que falha porque o sistema está errado não é adaptado ao erro: a conferência fica, marcada com `test.fail()` e um comentário.
