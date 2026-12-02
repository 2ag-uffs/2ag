import {ANA, JOAO, MARIA} from "../support/accounts.js";
import {findPatientId, patientReads, prescriberReads} from "../support/chart.js";
import {
    callApi,
    expectAddressDenied,
    expectAllShown,
    expectApiDenied,
    expectScreenDenied,
    getJson,
} from "../support/denied.js";
import {expect, test} from "../support/fixtures.js";

// o q a Ana ve no historico do Joao
const JOAO_CHART = [JOAO.name, "João", "Almeida", "Transtorno de ansiedade", "Crises de ansiedade"];
const JOAO_DATA = [...JOAO_CHART, JOAO.email];

test("CT-10 Maria n ve as escalas de outro paciente", async ({pageOf}) => {
    const ana = await pageOf(ANA);
    const joaoId = await findPatientId(ana, JOAO);
    const joaoResponses = await getJson(ana, "/patients/" + joaoId + "/scales/responses");
    await ana.goto("/paciente/" + joaoId + "/historico");
    await expect(ana.getByRole("heading", {name: JOAO.name})).toBeVisible();
    await expectAllShown(ana, JOAO_CHART);

    // nas dela a Maria entra
    const maria = await pageOf(MARIA);
    await maria.getByRole("navigation", {name: "Menu principal"}).getByRole("link", {name: "Escalas"}).click();
    await expect(maria.getByRole("heading", {name: "Minhas avaliações clínicas"})).toBeVisible();
    await expect(maria.getByRole("main")).toContainText("Índice de qualidade do sono de Pittsburgh");
    const ownAddress = new URL(maria.url()).pathname;
    const mariaId = Number(ownAddress.split("/")[2]);
    expect(ownAddress).toBe("/pacientes/" + mariaId + "/escalas");
    expect(mariaId).not.toBe(joaoId);
    for (const path of patientReads(mariaId)) {
        expect((await callApi(maria, "GET", path)).status, "Maria em " + path).toBe(200);
    }

    // trocando o numero do endereco
    await maria.goto("/pacientes/" + joaoId + "/escalas");
    await expectScreenDenied(maria, JOAO_DATA);
    await expect(maria.getByRole("main")).not.toContainText("Minhas avaliações clínicas");

    for (const path of [...patientReads(joaoId), ...prescriberReads(joaoId)]) {
        await expectApiDenied(maria, "GET", path, undefined, JOAO_DATA);
    }
    await expectApiDenied(maria, "GET", "/scales/responses/" + joaoResponses[0].id, undefined, JOAO_DATA);
    await expectAddressDenied(maria, "/patients/" + joaoId + "/scales", JOAO_DATA);

    // a recusa n derruba a sessao dela
    await maria.goto("/pacientes/" + mariaId + "/escalas");
    await expect(maria.getByRole("heading", {name: "Minhas avaliações clínicas"})).toBeVisible();
});

test("CT-10 o botao do cartao leva a Maria pro inicio dela", async ({pageOf}) => {
    const ana = await pageOf(ANA);
    const joaoId = await findPatientId(ana, JOAO);
    const maria = await pageOf(MARIA);
    await maria.goto("/pacientes/" + joaoId + "/escalas");
    await expectScreenDenied(maria, JOAO_DATA);
    await maria.getByRole("alert").getByRole("link", {name: "Ir para o início"}).click();
    await expect(maria).toHaveURL("/painel-paciente");
    await expect(maria.getByRole("heading", {name: "Olá, Maria"})).toBeVisible();
});
