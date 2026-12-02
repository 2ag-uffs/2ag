import {ADMIN, ANA, CARLOS, PATIENTS, RENATA} from "../support/accounts.js";
import {findPatientId, todayInBrasilia} from "../support/chart.js";
import {callApi, getJson} from "../support/denied.js";
import {expect, test} from "../support/fixtures.js";

const ADMIN_RECORDS = ["Prontuário", "Conta de paciente", "Conta de prescritor"];
const ADMIN_OPERATIONS = ["Acesso", "Criação", "Alteração", "Anulação", "Arquivamento", "Reativação",
    "Redefinição de senha", "Desativação", "Exportação"];
const PATIENT_NAMES = PATIENTS.flatMap((patient) => [patient.name, patient.civilName, patient.email]).filter(Boolean);
// conteudo do prontuario q a trilha da administracao n pode citar
const CLINICAL_WORDS = ["Consulta", "Prescrição", "Anamnese", "Mini-Exame", "Hamilton", "Pittsburgh", "Diário",
    "Acompanhamento", "Registro de", "Escala", "Lombalgia", "Neuropatia", "Óleo"];
const EMAIL_LOOKUP = "Busca da conta pelo e-mail";
const TYPED_EMAIL = "E-mail de paciente informado no cadastro de prescritor";
const EMAIL_TAKEN = "Este e-mail já tem conta no sistema";

// as linhas da trilha aberta, dps q ela carregou
async function trailItems(page) {
    const main = page.getByRole("main");
    await expect(main.getByRole("status", {name: "Carregando a trilha"})).toHaveCount(0);
    const items = main.getByRole("listitem");
    await expect(items.first()).toBeVisible();
    return items;
}

async function openAdminAudit(page) {
    await page.goto("/administracao/auditoria");
    await expect(page.getByRole("heading", {name: "Auditoria"})).toBeVisible();
    return trailItems(page);
}

// acesso da Ana pelo historico do paciente, do jeito q a trilha dele mostra
function accessLines(items) {
    return items.filter({hasText: "Acesso · Prontuário"}).filter({hasText: "Ana Lima (Prescritor)"});
}

async function trailOf(ana, patientId) {
    const today = todayInBrasilia();
    return getJson(ana, "/patients/" + patientId + "/audit-events?from=" + today + "&to=" + today);
}

function countDetail(trail, detail) {
    return trail.events.filter((event) => event.detail === detail).length;
}

async function staffTrail(admin, page = 0) {
    const today = todayInBrasilia();
    return getJson(admin, "/admin/audit-events?from=" + today + "&to=" + today + "&page=" + page);
}

// os eventos de hj de todas as paginas da auditoria da administracao
async function allStaffEvents(admin) {
    const first = await staffTrail(admin);
    const events = [...first.events];
    for (let page = 1; page < first.totalPages; page++) {
        events.push(...(await staffTrail(admin, page)).events);
    }
    expect(events.length).toBe(first.totalEvents);
    return events;
}

// quantas aberturas de prontuario da Ana chegaram na administracao
async function countAnaAccesses(admin) {
    const events = await allStaffEvents(admin);
    return events.filter((event) => event.operation === "VISUALIZACAO" && event.recordLabel === "Prontuário"
        && event.actorName === ANA.name).length;
}

// cada linha da auditoria da administracao fala so da operacao e do tipo do registro
async function expectNothingClinical(items) {
    for (const text of await items.allInnerTexts()) {
        const [operation, record] = text.match(/(\S[^\n·]*) · ([^\n]+)/).slice(1);
        expect(ADMIN_OPERATIONS, text).toContain(operation.trim());
        expect(ADMIN_RECORDS, text).toContain(record.trim());
        if (record.trim() === "Prontuário") {
            expect(text).not.toContain("paciente nº");
        }
        for (const word of [...PATIENT_NAMES, ...CLINICAL_WORDS]) {
            expect(text.includes(word), "a auditoria mostra " + word + ": " + text).toBe(false);
        }
    }
}

test("CT-11 abrir o prontuario deixa a linha de acesso no historico dele", async ({pageOf}) => {
    const ana = await pageOf(ANA);
    const renataId = await findPatientId(ana, RENATA);
    // antes de abrir n tem acesso nenhum, entao a linha de baixo eh desta abertura
    const before = await trailOf(ana, renataId);
    expect(before.events.filter((event) => event.operation === "VISUALIZACAO")).toEqual([]);
    const admin = await pageOf(ADMIN);
    const accessesBefore = await countAnaAccesses(admin);

    const openedAt = Date.now();
    await ana.goto("/paciente/" + renataId + "/historico");
    await expect(ana.getByRole("heading", {name: RENATA.name})).toBeVisible();
    await ana.getByRole("button", {name: "Histórico de acesso"}).click();
    await expect(ana.getByText("Prontuário de " + RENATA.name)).toBeVisible();
    const items = await trailItems(ana);
    const access = accessLines(items);
    await expect(access).toHaveCount(1);
    // quem e qnd. a api manda a hora de brasilia sem o fuso, entao a conta usa a diferenca de -03:00
    const moment = await access.getByRole("time").getAttribute("datetime");
    const recordedAt = new Date(moment + "-03:00").getTime();
    expect(recordedAt).toBeGreaterThan(openedAt - 60_000);
    expect(recordedAt).toBeLessThan(Date.now() + 60_000);
    // da mais nova pra mais antiga
    const moments = await items.getByRole("time").evaluateAll((times) => times.map((time) => time.dateTime));
    expect(moments).toEqual([...moments].sort().reverse());

    // dentro de 30 minutos a segunda abertura n deixa outra linha
    await ana.goto("/paciente/" + renataId + "/historico");
    await expect(ana.getByRole("heading", {name: RENATA.name})).toBeVisible();
    await ana.goto("/paciente/" + renataId + "/auditoria");
    await expect(accessLines(await trailItems(ana))).toHaveCount(1);

    // a administracao recebeu uma linha a mais, q eh desta abertura: la ela n diz de quem eh o prontuario
    expect(await countAnaAccesses(admin)).toBe(accessesBefore + 1);
});

test("CT-11 a auditoria da administracao n mostra nome de paciente nem conteudo clinico", async ({pageOf}) => {
    const ana = await pageOf(ANA);
    const renataId = await findPatientId(ana, RENATA);
    // sem outro teste antes, esta abertura eh q deixa a linha
    await ana.goto("/paciente/" + renataId + "/historico");
    await expect(ana.getByRole("heading", {name: RENATA.name})).toBeVisible();

    const admin = await pageOf(ADMIN);
    let items = await openAdminAudit(admin);
    // o acesso da Ana aparece na tela, sem dizer de quem eh o prontuario
    await expect(accessLines(items).first()).toBeVisible();
    await expectNothingClinical(items);
    // todas as paginas, ate a mais antiga
    const olderButton = admin.getByRole("button", {name: "Mais antigos"});
    const pages = admin.getByText(/^Página \d+ de \d+$/);
    while (await olderButton.count() > 0 && await olderButton.isEnabled()) {
        const shownPage = await pages.textContent();
        await olderButton.click();
        await expect(pages).not.toHaveText(shownPage);
        items = await trailItems(admin);
        await expectNothingClinical(items);
    }

    // a api da administracao tbm n manda nome nem numero no registro clinico, e o prontuario fica fechado pra ela
    const events = await allStaffEvents(admin);
    for (const event of events) {
        expect(ADMIN_RECORDS).toContain(event.recordLabel);
        if (event.recordLabel === "Prontuário") {
            expect(event.patientId).toBeNull();
            expect(event.detail).toBeNull();
        }
    }
    for (const name of PATIENT_NAMES) {
        expect(JSON.stringify(events)).not.toContain(name);
    }
    expect((await callApi(admin, "GET", "/patients/" + renataId)).status).toBe(403);
});

test("CT-11 busca e cadastro com e-mail de paciente deixam o numero dele na trilha", async ({pageOf}) => {
    const ana = await pageOf(ANA);
    const renataId = await findPatientId(ana, RENATA);
    const admin = await pageOf(ADMIN);
    const ownNumber = new RegExp("paciente nº " + renataId + "(?!\\d)");

    // abrir Pacientes e buscar pelo e-mail
    await admin.goto("/administracao/pacientes");
    await admin.getByLabel("E-mail da conta do paciente").fill(RENATA.email);
    await admin.getByRole("button", {name: "Buscar"}).click();
    await expect(admin.getByRole("listitem").filter({hasText: RENATA.email})).toContainText(RENATA.name);
    let items = await openAdminAudit(admin);
    await expect(items.filter({hasText: "Lista das contas desativadas"}).first())
        .toContainText("Acesso · Conta de paciente");
    const lookup = items.filter({hasText: EMAIL_LOOKUP});
    await expect(lookup).toHaveCount(1);
    await expect(lookup).toContainText("Acesso · Conta de paciente");
    await expect(lookup).toContainText(ownNumber);
    await expectNothingClinical(items);

    // prescritor com o e-mail de uma paciente e dps com o de outro prescritor
    await admin.goto("/administracao");
    await admin.getByRole("button", {name: "Novo prescritor"}).first().click();
    const form = admin.getByRole("dialog", {name: "Novo prescritor"});
    await form.getByLabel("Nome completo").fill("Prescritor Teste");
    await form.getByLabel("CPF").fill("11122233396");
    await form.getByLabel("Profissão").fill("Biomédico");
    await form.getByLabel("Número do registro").fill("99001");
    const emailField = form.getByLabel("E-mail");
    const totals = [(await staffTrail(admin)).totalEvents];
    for (const email of [RENATA.email, CARLOS.email]) {
        await emailField.fill(email);
        const answer = admin.waitForResponse("**/api/admin/prescribers");
        await form.getByRole("button", {name: "Criar conta"}).click();
        expect((await answer).status()).toBe(409);
        await expect(emailField).toHaveAttribute("aria-invalid", "true");
        await expect(form.getByText(EMAIL_TAKEN)).toBeVisible();
        totals.push((await staffTrail(admin)).totalEvents);
    }

    // so o e-mail da paciente deixou linha
    expect(totals[1]).toBe(totals[0] + 1);
    expect(totals[2]).toBe(totals[1]);
    items = await openAdminAudit(admin);
    const typed = items.filter({hasText: TYPED_EMAIL});
    await expect(typed).toHaveCount(1);
    await expect(typed).toContainText("Acesso · Conta de paciente");
    await expect(typed).toContainText(ownNumber);
    await expectNothingClinical(items);

    // e ela aparece tbm no historico de acesso do prontuario
    await ana.goto("/paciente/" + renataId + "/auditoria");
    const chartItems = await trailItems(ana);
    await expect(chartItems.filter({hasText: TYPED_EMAIL})).toContainText("Acesso · Conta de paciente");
    await expect(chartItems.filter({hasText: EMAIL_LOOKUP})).toContainText("Acesso · Conta de paciente");
    const trail = await trailOf(ana, renataId);
    expect(countDetail(trail, TYPED_EMAIL)).toBe(1);
    expect(countDetail(trail, EMAIL_LOOKUP)).toBe(1);
});
