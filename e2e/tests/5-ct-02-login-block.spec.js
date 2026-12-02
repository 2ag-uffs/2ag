import {DEMO_PASSWORD, PAULO} from "../support/accounts.js";
import {expectLoggedIn, submitLogin} from "../support/auth.js";
import {expect, test} from "../support/fixtures.js";

const WRONG_TRIES = 5;
const WRONG_MESSAGE = "E-mail ou senha incorretos. Confira os dois e tente de novo";
const BLOCKED_MESSAGE = "Muitas tentativas erradas. Tente de novo em 15 minutos";

// envia a tela de entrar e devolve o q a tela mostrou e o q a api respondeu
async function tryLogin(page, email, password) {
    const response = await submitLogin(page, email, password);
    expect(response.ok(), "este login tinha q ser recusado").toBe(false);
    const body = await response.json();
    const alert = page.getByRole("alert");
    await expect(alert).toHaveText(body.message);
    return {
        status: response.status(),
        message: body.message,
        screen: await alert.textContent(),
        fields: Object.keys(body).sort(),
    };
}

// erra a senha 5 vezes e na sexta usa a senha certa
async function failUntilBlocked(page, email) {
    await page.goto("/entrar");
    const answers = [];
    for (let count = 0; count < WRONG_TRIES; count++) {
        answers.push(await tryLogin(page, email, "senha-errada-do-teste"));
    }
    answers.push(await tryLogin(page, email, DEMO_PASSWORD));
    return answers;
}

// fica por ultimo na suite pq gasta o limite de login do endereco e bloqueia a conta
test("CT-02 cinco senhas erradas bloqueiam, igual pra e-mail sem cadastro", async ({newPage}) => {
    // a conta entra com a senha certa antes, entao a recusa do fim eh do bloqueio
    const firstPage = await newPage();
    await firstPage.goto("/entrar");
    await submitLogin(firstPage, PAULO.email);
    await expectLoggedIn(firstPage);

    const known = await failUntilBlocked(await newPage(), PAULO.email);
    for (const answer of known.slice(0, WRONG_TRIES)) {
        expect(answer.status).toBe(401);
        expect(answer.screen).toBe(WRONG_MESSAGE);
    }
    expect(known[WRONG_TRIES].status).toBe(429);
    expect(known[WRONG_TRIES].screen).toBe(BLOCKED_MESSAGE);

    const unknown = await failUntilBlocked(await newPage(), "sem.cadastro@email.com");
    expect(unknown).toEqual(known);
});
