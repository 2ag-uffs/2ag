import {ANA, CARLA, CARLOS, MARIA, PATIENTS} from "../support/accounts.js";
import {expectLoggedIn, submitLogin, logOut} from "../support/auth.js";
import {chartWrites, findMariaRecords, findPatientId, patientReads, prescriberReads, recordReads} from "../support/chart.js";
import {
    callApi,
    expectAddressDenied,
    expectAllShown,
    expectApiDenied,
    expectEmptyBodyRefused,
    expectNoneShown,
    expectScreenDenied,
    FORBIDDEN_MESSAGE,
    getJson,
    waitForScreen,
} from "../support/denied.js";
import {expect, test} from "../support/fixtures.js";

// o q a Ana ve no historico da Maria e o Carlos n pode ver em lugar nenhum
const MARIA_CHART = [MARIA.name, "Maria", "Lombalgia", "Hérnia de disco", "Dipirona", "Óleo full spectrum",
    "Óleo de CBD isolado", "Associação Flor do Oeste"];
const MARIA_DATA = [...MARIA_CHART, MARIA.email, MARIA.cpf, "529.982.247-25", "Nereu Ramos"];
// os pacientes da demonstracao sao todos da Ana
const ANA_PATIENTS = PATIENTS.flatMap((patient) => [patient.name, patient.email]);
// progresso e acompanhamento tem a frase deles
const OTHER_PATIENT_MESSAGE = "Acesso negado. Esse paciente não está na sua lista de pacientes.";

function messageOf(screen) {
    return /\/(progresso|acompanhamento)$/.test(screen) ? OTHER_PATIENT_MESSAGE : FORBIDDEN_MESSAGE;
}

async function findMaria(ana) {
    const patientId = await findPatientId(ana, MARIA);
    return {patientId, records: await findMariaRecords(ana, patientId)};
}

function chartScreens(patientId, records) {
    const patient = "/paciente/" + patientId;
    const appointment = "/consulta/" + records.appointmentId;
    return [
        patient + "/historico",
        patient + "/progresso",
        patient + "/acompanhamento",
        patient + "/auditoria",
        patient + "/impressao",
        patient + "/selecao-escalas",
        patient + "/consulta/nova",
        appointment + "/registro",
        appointment + "/prescricao",
        appointment + "/mini-exame",
        "/escalas/resposta/" + records.responseId,
    ];
}

// o prontuario inteiro visto pela Ana, pra comparar antes e dps das tentativas do Carlos
async function chartSnapshot(ana, patientId, records) {
    const snapshot = {};
    for (const path of [...patientReads(patientId), ...prescriberReads(patientId), ...recordReads(records)]) {
        // a exportacao deixa uma linha na trilha, entao so as leituras de tela entram aqui
        if (!path.includes("/export/")) {
            snapshot[path] = await getJson(ana, path);
        }
    }
    return snapshot;
}

test("CT-09 Carlos n ve nada da Maria nas telas do prontuario", async ({pageOf}) => {
    const ana = await pageOf(ANA);
    const {patientId, records} = await findMaria(ana);
    const screens = chartScreens(patientId, records);

    // pra Ana cada tela abre com a Maria
    for (const screen of screens) {
        await ana.goto(screen);
        await expect(ana.getByRole("main"), screen).toContainText(MARIA.name);
        await waitForScreen(ana);
    }
    await ana.goto("/paciente/" + patientId + "/historico");
    await expect(ana.getByRole("heading", {name: MARIA.name})).toBeVisible();
    await expectAllShown(ana, MARIA_CHART);
    // o grafico e o formulario q o Carlos n pode ver mais pra baixo
    await ana.goto("/paciente/" + patientId + "/progresso");
    await expect(ana.getByRole("application")).toBeVisible();
    await expect(ana.getByRole("main").locator("select").first()).toBeVisible();
    await ana.goto("/paciente/" + patientId + "/acompanhamento");
    await expect(ana.getByRole("button", {name: "Encerrar acompanhamento"})).toBeVisible();

    const carlos = await pageOf(CARLOS);
    for (const screen of screens) {
        await carlos.goto(screen);
        await expectScreenDenied(carlos, MARIA_DATA, messageOf(screen));
        await expect(carlos).toHaveURL(screen);
    }

    // a trilha mantem o titulo e o periodo em volta do cartao
    await carlos.goto("/paciente/" + patientId + "/auditoria");
    await expectScreenDenied(carlos, MARIA_DATA);
    await expect(carlos.getByRole("heading", {name: "Histórico de acesso"})).toBeVisible();
    await expect(carlos.getByLabel("De", {exact: true})).toBeVisible();
    await expect(carlos.getByLabel("Até", {exact: true})).toBeVisible();

    // progresso e acompanhamento mostram so o titulo e o cartao
    for (const [screen, title] of [["progresso", "Progresso"], ["acompanhamento", "Acompanhamento automático"]]) {
        await carlos.goto("/paciente/" + patientId + "/" + screen);
        await expectScreenDenied(carlos, MARIA_DATA, OTHER_PATIENT_MESSAGE);
        const main = carlos.getByRole("main");
        await expect(main.getByRole("heading")).toHaveText([title, "Sem acesso a esta tela"]);
        await expect(main.getByRole("link")).toHaveText(["Ir para o início"]);
        // o Voltar eh do layout
        await expect(main.getByRole("button")).toHaveText(["Voltar"]);
        await expect(main.locator("form, input, select, textarea, table")).toHaveCount(0);
        await expect(main.getByRole("application")).toHaveCount(0);
    }

    await carlos.getByRole("alert").getByRole("link", {name: "Ir para o início"}).click();
    await expect(carlos).toHaveURL("/painel-prescritor");
});

test("CT-09 a api recusa o Carlos no prontuario da Maria e nada eh gravado", async ({pageOf}) => {
    const ana = await pageOf(ANA);
    const {patientId, records} = await findMaria(ana);
    const reads = [...patientReads(patientId), ...prescriberReads(patientId), ...recordReads(records)];
    for (const path of reads) {
        expect((await callApi(ana, "GET", path)).status, "Ana em " + path).toBe(200);
    }
    const before = await chartSnapshot(ana, patientId, records);

    const carlos = await pageOf(CARLOS);
    for (const path of reads) {
        await expectApiDenied(carlos, "GET", path, undefined, MARIA_DATA);
    }
    const {withRequiredFields, withoutRequiredFields} = chartWrites(patientId, records);
    for (const [method, path, body] of withRequiredFields) {
        await expectEmptyBodyRefused(carlos, method, path, MARIA_DATA);
        await expectApiDenied(carlos, method, path, body, MARIA_DATA);
    }
    for (const [method, path] of withoutRequiredFields) {
        await expectApiDenied(carlos, method, path, undefined, MARIA_DATA);
    }
    await expectAddressDenied(carlos, "/patients/" + patientId, MARIA_DATA);

    expect(await chartSnapshot(ana, patientId, records)).toEqual(before);
});

test("CT-09 a lista de pacientes do Carlos n tem paciente da Ana", async ({pageOf}) => {
    // na da Ana a Maria aparece, e a Carla no arquivo
    const ana = await pageOf(ANA);
    await ana.goto("/lista-paciente");
    await expect(ana.getByRole("heading", {name: MARIA.name})).toBeVisible();
    await ana.getByRole("button", {name: "Arquivados"}).click();
    await expect(ana.getByRole("heading", {name: CARLA.name})).toBeVisible();

    const carlos = await pageOf(CARLOS);
    await carlos.goto("/lista-paciente");
    await expect(carlos.getByText("Você ainda não tem pacientes ativos.")).toBeVisible();
    await expectNoneShown(carlos, ANA_PATIENTS);
    await carlos.getByRole("button", {name: "Arquivados"}).click();
    await expect(carlos.getByText("Nenhum paciente no arquivo.")).toBeVisible();
    await expectNoneShown(carlos, ANA_PATIENTS);

    // a api tbm n manda nenhum
    for (const path of ["/patients", "/patients?archived=false", "/patients?archived=true"]) {
        expect(await getJson(carlos, path), path).toEqual([]);
    }
});

// fica por ultimo pq o Sair da Ana encerra a sessao guardada dela
test("CT-09 Carlos aperta o voltar na aba em q a Ana saiu", async ({newPage}) => {
    const page = await newPage();
    await page.goto("/entrar");
    await submitLogin(page, ANA.email);
    await expectLoggedIn(page);
    const menu = page.getByRole("navigation", {name: "Menu principal"});

    await menu.getByRole("link", {name: "Pacientes"}).click();
    const row = page.getByRole("listitem").filter({has: page.getByRole("heading", {name: MARIA.name})});
    await row.getByRole("button", {name: "Abrir histórico"}).click();
    await expect(page.getByRole("heading", {name: MARIA.name})).toBeVisible();
    await page.getByRole("button", {name: "Histórico de acesso"}).click();
    await expect(page.getByText("Prontuário de " + MARIA.name)).toBeVisible();
    await page.reload();
    await expect(page.getByText("Prontuário de " + MARIA.name)).toBeVisible();
    const auditAddress = page.url();
    await menu.getByRole("link", {name: "Pacientes"}).click();
    await expect(page).toHaveURL("/lista-paciente");
    await logOut(page, ANA.email);

    await submitLogin(page, CARLOS.email);
    await expect(page).toHaveURL("/painel-prescritor");
    const patientAnswer = page.waitForResponse(/\/api\/patients\/\d+$/);
    const trailAnswer = page.waitForResponse(/\/api\/patients\/\d+\/audit-events/);
    await page.goBack();
    expect((await patientAnswer).status()).toBe(403);
    expect((await trailAnswer).status()).toBe(403);
    await expect(page).toHaveURL(auditAddress);
    await expect(page.getByRole("heading", {name: "Histórico de acesso"})).toBeVisible();
    await expectScreenDenied(page, [...MARIA_DATA, "Prontuário de"]);
});
