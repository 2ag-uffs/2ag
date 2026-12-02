import {expect} from "./fixtures.js";

// a msm frase na tela e na api (ErrorHandler)
export const FORBIDDEN_MESSAGE = "Sua conta não tem permissão para isso. Se precisar, fale com a clínica";

// o nginx deixa passar 20 chamadas por segundo de cada endereco na api, contando as das telas
const CALL_GAP = 100;

// chama a api de dentro da pagina, com o cookie da sessao dela, como faria quem pula a tela
export async function callApi(page, method, path, body) {
    await new Promise((resolve) => setTimeout(resolve, CALL_GAP));
    return page.evaluate(async (call) => {
        const response = await fetch("/api" + call.path, {
            method: call.method,
            headers: {"Content-Type": "application/json"},
            body: call.body === undefined ? undefined : JSON.stringify(call.body),
        });
        return {status: response.status, text: await response.text()};
    }, {method, path, body});
}

export async function getJson(page, path) {
    const response = await callApi(page, "GET", path);
    expect(response.status, path).toBe(200);
    return JSON.parse(response.text);
}

function expectNoneIn(text, privateTexts, where) {
    for (const privateText of privateTexts) {
        expect(text.includes(privateText), where + " mostra " + privateText).toBe(false);
    }
}

// tudo q a pagina tem: o html inteiro, o q esta nos campos e o q a tela guardou no historico do navegador
async function everythingOn(page) {
    const fieldValues = await page.locator("input, select, textarea").evaluateAll(
        (fields) => fields.map((field) => field.value).join("\n"),
    );
    const historyState = await page.evaluate(() => JSON.stringify(history.state));
    return [await page.content(), fieldValues, historyState].join("\n");
}

// o resto dos pedidos da tela termina antes de olhar, senao um dado q chega atrasado escapava
export async function waitForScreen(page) {
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("status", {name: /^Carregando/})).toHaveCount(0);
}

export async function expectApiDenied(page, method, path, body, privateTexts) {
    const response = await callApi(page, method, path, body);
    const call = method + " " + path;
    expect(response.status, call).toBe(403);
    expect(JSON.parse(response.text).message, call).toBe(FORBIDDEN_MESSAGE);
    expectNoneIn(response.text, privateTexts, call);
}

// a rota de gravacao com o corpo vazio responde 400 com os campos, sem gravar nem revelar nada
export async function expectEmptyBodyRefused(page, method, path, privateTexts) {
    const response = await callApi(page, method, path, {});
    const call = method + " " + path + " vazio";
    expect(response.status, call).toBe(400);
    expect(JSON.parse(response.text).errors.length, call).toBeGreaterThan(0);
    expectNoneIn(response.text, privateTexts, call);
}

// nada desses textos na tela ja carregada
export async function expectNoneShown(page, privateTexts) {
    await waitForScreen(page);
    expectNoneIn(await everythingOn(page), privateTexts, page.url());
}

// o endereco da api aberto direto na barra do navegador
export async function expectAddressDenied(page, path, privateTexts) {
    const response = await page.goto("/api" + path);
    expect(response.status(), path).toBe(403);
    await expect(page.locator("body")).toContainText(FORBIDDEN_MESSAGE);
    expectNoneIn(await everythingOn(page), privateTexts, path);
}

// o cartao de falta de acesso com o cadeado, e nenhum dado do paciente na tela ja carregada
export async function expectScreenDenied(page, privateTexts, message = FORBIDDEN_MESSAGE) {
    const title = page.getByRole("heading", {name: "Sem acesso a esta tela"});
    const card = page.getByRole("main").getByRole("alert").filter({has: title});
    await expect(card).toBeVisible();
    await expect(card).toContainText(message);
    await expect(card.locator("svg")).toBeVisible();
    await expect(card.getByRole("link", {name: "Ir para o início"})).toBeVisible();
    await expectNoneShown(page, privateTexts);
}

// o lado bom da conta: na tela de quem pode ver, cada um desses textos aparece
// sem isso o expectNoneIn passaria com um texto q o sistema nem mostra
export async function expectAllShown(page, privateTexts) {
    await waitForScreen(page);
    const text = await everythingOn(page);
    for (const privateText of privateTexts) {
        expect(text.includes(privateText), "a tela mostra " + privateText).toBe(true);
    }
}
