import {ANA, DEMO_PASSWORD, MARIA} from "../support/accounts.js";
import {expectLoggedIn, waitForAuthSlot} from "../support/auth.js";
import {todayInBrasilia} from "../support/chart.js";
import {callApi} from "../support/denied.js";
import {expect, test} from "../support/fixtures.js";

const INVALID_INVITE = "Este convite não vale mais: ele pode ter vencido ou já ter sido usado.";
const REFUSED_MESSAGE = "Não foi possível criar a conta com esses dados. Confira o e-mail e o CPF. "
    + "Se você já tem conta, entre pela tela de login, que também tem o Esqueci minha senha";
const THIS_YEAR = Number(todayInBrasilia().slice(0, 4));

const ADULT = {
    name: "Paciente Teste Convite",
    email: "teste.convite@email.com",
    cpf: "12345678909",
    birthDate: THIS_YEAR - 30 + "-01-01",
};
const CHILD = {
    name: "Paciente Teste Menor",
    email: "teste.menor@email.com",
    cpf: "98765432100",
    birthDate: THIS_YEAR - 10 + "-01-01",
};
const GUARDIAN = {name: "Responsavel Teste", relationship: "mãe"};

async function openInviteDialog(page) {
    await page.getByRole("button", {name: "Convidar paciente"}).click();
    return page.getByRole("dialog", {name: "Convidar paciente"});
}

async function generateLink(dialog) {
    await dialog.getByRole("button", {name: "Gerar link de convite"}).click();
    const linkField = dialog.getByLabel("Link de convite");
    await expect(linkField).toHaveValue(/\/cadastro\?convite=.+/);
    return linkField.inputValue();
}

function ownDataGroup(page) {
    return page.getByRole("group", {name: /^(Seus dados|Dados do paciente)$/});
}

async function fillSignUp(page, person) {
    const ownData = ownDataGroup(page);
    await ownData.getByLabel("Nome completo").fill(person.name);
    await ownData.getByLabel("CPF").fill(person.cpf);
    await ownData.getByLabel("Data de nascimento").fill(person.birthDate);
    await ownData.getByLabel("Telefone com DDD").fill("49999990000");
    const address = page.getByRole("group", {name: "Endereço"});
    await address.getByLabel("Rua").fill("Rua de Teste");
    await address.getByLabel("Número").fill("100");
    await address.getByLabel("Cidade").fill("Chapecó");
    await address.getByLabel("Estado").selectOption("SC");
    const access = page.getByRole("group", {name: "Acesso"});
    await access.getByLabel("E-mail").fill(person.email);
    await access.getByLabel("Senha", {exact: true}).fill(DEMO_PASSWORD);
    await access.getByLabel("Repita a senha").fill(DEMO_PASSWORD);
}

// o q foi digitado continua no formulario dps da recusa
async function expectFormKept(page, person) {
    const ownData = ownDataGroup(page);
    const shownCpf = person.cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
    await expect(ownData.getByLabel("Nome completo")).toHaveValue(person.name);
    await expect(ownData.getByLabel("CPF")).toHaveValue(shownCpf);
    await expect(ownData.getByLabel("Data de nascimento")).toHaveValue(person.birthDate);
    await expect(ownData.getByLabel("Telefone com DDD")).toHaveValue("(49) 99999-0000");
    const address = page.getByRole("group", {name: "Endereço"});
    await expect(address.getByLabel("Rua")).toHaveValue("Rua de Teste");
    await expect(address.getByLabel("Número")).toHaveValue("100");
    await expect(address.getByLabel("Cidade")).toHaveValue("Chapecó");
    await expect(address.getByLabel("Estado")).toHaveValue("SC");
    const access = page.getByRole("group", {name: "Acesso"});
    await expect(access.getByLabel("E-mail")).toHaveValue(person.email);
    await expect(access.getByLabel("Senha", {exact: true})).toHaveValue(DEMO_PASSWORD);
    await expect(access.getByLabel("Repita a senha")).toHaveValue(DEMO_PASSWORD);
}

function accountLinks(page) {
    return page.getByRole("group", {name: "Se você já tem conta"});
}

async function expectSignUpRefused(page, person) {
    await waitForAuthSlot();
    await page.getByRole("button", {name: "Criar conta"}).click();
    await expect(page.getByRole("alert")).toHaveText(REFUSED_MESSAGE);
    // uma mensagem so, sem dizer qual dos dois repetiu
    await expect(page.locator("[aria-invalid=true]")).toHaveCount(0);
    await expect(accountLinks(page).getByRole("link", {name: "Entrar"})).toHaveAttribute("href", "/entrar");
    await expect(accountLinks(page).getByRole("link", {name: "Esqueci minha senha"}))
        .toHaveAttribute("href", "/esqueci-senha");
    await expectFormKept(page, person);
}

// o link q n vale mais fica na caixa de atencao, sem formulario e sem os links de quem ja tem conta
async function expectInvalidLink(page, link) {
    await page.goto(link);
    const notice = page.getByRole("alert");
    await expect(notice).toContainText(INVALID_INVITE);
    await expect(notice).toHaveClass(/aviso--atencao/);
    await expect(page.getByLabel("Nome completo")).toHaveCount(0);
    await expect(accountLinks(page)).toHaveCount(0);
}

// a api tbm recusa o convite q n vale mais, com todo o resto certo
async function expectRegisterRefused(page, registerBody, token) {
    await waitForAuthSlot();
    const response = await callApi(page, "POST", "/auth/register", {
        ...registerBody,
        inviteToken: token,
        email: "teste.outro@email.com",
        cpf: "11122233396",
    });
    expect(response.status).toBe(400);
    expect(JSON.parse(response.text).message).toContain(INVALID_INVITE.slice(0, -1));
}

function tokenOf(link) {
    return new URL(link).searchParams.get("convite");
}

test("CT-05 convite cancelado, cadastro recusado, conta criada e convite usado", async ({newPage, pageOf}) => {
    const ana = await pageOf(ANA);
    const dialog = await openInviteDialog(ana);
    const cancelledLink = await generateLink(dialog);
    await dialog.getByRole("button", {name: "Gerar outro link para outro paciente"}).click();
    const linkField = dialog.getByLabel("Link de convite");
    await expect(linkField).not.toHaveValue(cancelledLink);
    const goodLink = await linkField.inputValue();

    // cancela o primeiro, q n eh o q esta na tela
    const openInvites = dialog.getByRole("listitem");
    await expect(openInvites).toHaveCount(2);
    await openInvites.filter({hasNotText: "É o link acima"}).getByRole("button").click();
    await expect(dialog.getByRole("status")).toContainText("Convite cancelado.");
    await expect(dialog.getByRole("status")).toContainText("O link de convite abaixo continua valendo.");
    await expect(openInvites).toHaveCount(1);
    await expect(openInvites).toContainText("É o link acima");

    const cancelledPage = await newPage();
    await expectInvalidLink(cancelledPage, cancelledLink);

    // o link q vale
    const visitor = await newPage();
    await visitor.goto(goodLink);
    await expect(visitor.getByText("Convite de " + ANA.name)).toBeVisible();

    // erro de campo n mostra os links de quem ja tem conta, e sem o aceite do termo a conta n eh criada
    await fillSignUp(visitor, ADULT);
    await visitor.getByLabel("Repita a senha").fill("outra");
    await visitor.getByRole("button", {name: "Criar conta"}).click();
    await expect(visitor.getByText("As senhas não são iguais")).toBeVisible();
    await expect(visitor.getByText("Para criar a conta, leia e aceite o termo de consentimento")).toBeVisible();
    await expect(accountLinks(visitor)).toHaveCount(0);
    await visitor.getByRole("button", {name: "Ler o termo de consentimento"}).click();
    const term = visitor.getByRole("dialog", {name: "Termo de consentimento"});
    await expect(term.getByRole("region", {name: "Texto do termo de consentimento"})).not.toBeEmpty();
    await term.getByRole("button", {name: "Li e aceito"}).click();
    await expect(visitor.getByRole("checkbox", {name: /termo de consentimento/})).toBeChecked();

    // e-mail repetido, dps cpf repetido: a msm mensagem
    const withUsedEmail = {...ADULT, email: MARIA.email};
    await fillSignUp(visitor, withUsedEmail);
    await expectSignUpRefused(visitor, withUsedEmail);
    const withUsedCpf = {...ADULT, cpf: MARIA.cpf};
    await fillSignUp(visitor, withUsedCpf);
    await expectSignUpRefused(visitor, withUsedCpf);

    // o msm link continua servindo pros dados certos
    await fillSignUp(visitor, ADULT);
    await waitForAuthSlot();
    const registerRequest = visitor.waitForRequest("**/api/auth/register");
    await visitor.getByRole("button", {name: "Criar conta"}).click();
    const registerBody = (await registerRequest).postDataJSON();
    await expect(visitor).toHaveURL("/painel-paciente");
    await expectLoggedIn(visitor);
    await expect(visitor.getByRole("heading", {name: "Olá, Paciente"})).toBeVisible();

    // a conta nasce ligada a prescritora, q recebe o aviso com a idade
    await ana.goto("/notificacoes");
    const notice = ana.getByRole("listitem").filter({hasText: ADULT.name});
    await expect(notice.getByRole("heading", {name: "Novo paciente vinculado"})).toBeVisible();
    await expect(notice).toContainText(ADULT.name + " criou a conta pelo seu convite. Idade: 30 anos.");
    await ana.goto("/lista-paciente");
    await expect(ana.getByRole("heading", {name: ADULT.name})).toBeVisible();

    // link usado n serve, nem pra conta q ja esta aberta
    const latePage = await newPage();
    await expectInvalidLink(latePage, goodLink);
    await expectInvalidLink(visitor, goodLink);
    await expect(visitor.getByRole("alert")).toContainText("Você continua conectado como " + ADULT.name);
    await expectRegisterRefused(latePage, registerBody, tokenOf(goodLink));
    await expectRegisterRefused(cancelledPage, registerBody, tokenOf(cancelledLink));
});

test("CT-05 aviso do paciente menor de idade leva o responsavel", async ({newPage, pageOf}) => {
    const ana = await pageOf(ANA);
    const link = await generateLink(await openInviteDialog(ana));

    const visitor = await newPage();
    await visitor.goto(link);
    await fillSignUp(visitor, CHILD);
    const guardian = visitor.getByRole("group", {name: "Responsável legal"});
    await guardian.getByLabel("Nome", {exact: true}).fill(GUARDIAN.name);
    await guardian.getByLabel("Parentesco").fill(GUARDIAN.relationship);
    await visitor.getByRole("checkbox", {name: /Sou o responsável legal/}).check();
    await waitForAuthSlot();
    await visitor.getByRole("button", {name: "Criar conta"}).click();
    await expect(visitor).toHaveURL("/painel-paciente");

    await ana.goto("/notificacoes");
    const notice = ana.getByRole("listitem").filter({hasText: CHILD.name});
    await expect(notice.getByRole("heading", {name: "Novo paciente vinculado"})).toBeVisible();
    await expect(notice).toContainText("Idade: 10 anos, com o responsável legal " + GUARDIAN.name
        + " (" + GUARDIAN.relationship + ").");
});

test("CT-05 cadastro aberto sem link mostra a nota neutra", async ({newPage}) => {
    const visitor = await newPage();
    await visitor.goto("/cadastro");
    const note = visitor.getByText("O cadastro de paciente é feito pelo link de convite que o seu prescritor envia.");
    await expect(note).toBeVisible();
    await expect(note).not.toHaveClass(/aviso--atencao/);
    await expect(visitor.getByRole("alert")).toHaveCount(0);
    await expect(visitor.getByLabel("Nome completo")).toHaveCount(0);
    await expect(visitor.getByRole("link", {name: "Já tenho conta"})).toBeVisible();
});
