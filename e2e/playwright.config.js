import {defineConfig} from "@playwright/test";

// os testes criam contas e bloqueiam logins, entao so rodam contra o proprio computador
const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]"];

const address = new URL(process.env.E2E_URL || "http://localhost:5173");
if (!LOCAL_HOSTS.includes(address.hostname)) {
    throw new Error("o E2E_URL aponta pra " + address.hostname + ", e estes testes so rodam em "
        + LOCAL_HOSTS.join(", "));
}

export default defineConfig({
    testDir: "./tests",
    // um teste de cada vez: eles dividem o msm banco e o msm limite de login
    workers: 1,
    retries: 0,
    forbidOnly: Boolean(process.env.CI),
    // a espera pelo limite de login do nginx passa de um minuto
    timeout: 240_000,
    expect: {timeout: 15_000},
    reporter: "list",
    use: {
        baseURL: address.origin,
        // o Chrome q ja esta instalado, nenhum navegador eh baixado
        channel: "chrome",
        headless: true,
        // um redirecionamento pra outra maquina n segue: o Chrome so resolve o proprio computador
        launchOptions: {
            args: ["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1, EXCLUDE ::1"],
        },
        locale: "pt-BR",
        timezoneId: "America/Sao_Paulo",
        // o certificado do compose em https://localhost eh autoassinado
        ignoreHTTPSErrors: address.origin === "https://localhost",
        actionTimeout: 15_000,
        navigationTimeout: 30_000,
    },
});
