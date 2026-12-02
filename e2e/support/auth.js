import {expect, test} from "@playwright/test";
import {DEMO_PASSWORD} from "./accounts.js";

// o nginx deixa passar 10 chamadas por minuto de cada endereco no login e no cadastro, somados (frontend/nginx.conf)
// o limite n eh afrouxado: quem passa dele espera aqui
const CALLS_PER_MINUTE = 10;
const ONE_MINUTE = 60_000;

let callTimes = null;

// chamar logo antes de cada envio de login ou de cadastro
export async function waitForAuthSlot() {
    if (callTimes === null) {
        // dps de um teste q falha o playwright troca de processo e a contagem se perde,
        // entao o processo novo comeca como se o minuto ja estivesse cheio
        const isFirstProcess = test.info().workerIndex === 0;
        callTimes = isFirstProcess ? [] : new Array(CALLS_PER_MINUTE).fill(Date.now());
    }
    if (callTimes.length >= CALLS_PER_MINUTE) {
        const oldest = callTimes.shift();
        const waitTime = oldest + ONE_MINUTE - Date.now();
        if (waitTime > 0) {
            await new Promise((resolve) => setTimeout(resolve, waitTime));
        }
    }
    callTimes.push(Date.now());
}

// preenche a tela de entrar q ja esta aberta, envia e devolve a resposta da api
export async function submitLogin(page, email, password = DEMO_PASSWORD) {
    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel("Senha", {exact: true}).fill(password);
    await waitForAuthSlot();
    const answer = page.waitForResponse("**/api/auth/login");
    await page.getByRole("button", {name: "Entrar"}).click();
    return answer;
}

export async function expectLoggedIn(page) {
    await expect(page.getByRole("button", {name: "Sair"})).toBeVisible();
}

// sessao de cada conta, pra entrar uma vez so em cada uma
const sessions = new Map();

export async function sessionOf(email, newPage) {
    if (!sessions.has(email)) {
        const page = await newPage();
        await page.goto("/entrar");
        await submitLogin(page, email);
        await expectLoggedIn(page);
        sessions.set(email, await page.context().storageState());
    }
    return sessions.get(email);
}

// sair encerra todas as sessoes da conta, entao a guardada tbm n vale mais
export async function logOut(page, email) {
    await page.getByRole("button", {name: "Sair"}).click();
    await expect(page.getByRole("button", {name: "Entrar"})).toBeVisible();
    sessions.delete(email);
}
