import {expect, test as base} from "@playwright/test";
import {expectLoggedIn, sessionOf} from "./auth.js";

export {expect};

export const test = base.extend({
    // janela anonima: cada pagina nasce num contexto so dela
    // erro de javascript ou resposta 5xx em qualquer uma derruba o teste
    newPage: async ({browser}, use) => {
        const contexts = [];
        const problems = [];
        await use(async (storageState) => {
            const context = await browser.newContext({storageState});
            contexts.push(context);
            context.on("weberror", (webError) => {
                problems.push("erro de javascript: " + webError.error().message);
            });
            context.on("response", (response) => {
                if (response.status() >= 500) {
                    problems.push(response.status() + " em " + new URL(response.url()).pathname);
                }
            });
            return context.newPage();
        });
        for (const context of contexts) {
            await context.close();
        }
        expect(problems).toEqual([]);
    },

    // pagina ja logada na conta, aberta na tela inicial dela
    pageOf: async ({newPage}, use) => {
        await use(async (account) => {
            const page = await newPage(await sessionOf(account.email, newPage));
            await page.goto("/");
            await expectLoggedIn(page);
            return page;
        });
    },
});
