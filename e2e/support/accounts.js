import {readFileSync} from "node:fs";

// as contas da tabela contas do plano de testes, criadas pelo seed (DevDataSeed e DevDemoData)
// a senha delas n eh copiada pra ca, so lida de la
const plan = readFileSync(new URL("../../docs/qa/plano-de-testes.md", import.meta.url), "utf8");
export const DEMO_PASSWORD = plan.match(/todas com a senha `([^`]+)`/)[1];

export const ANA = {email: "prescritor@email.com", name: "Ana Lima"};
export const CARLOS = {email: "carlos.pereira@email.com", name: "Carlos Pereira"};
export const ADMIN = {email: "admin@email.com"};
export const MARIA = {email: "paciente@email.com", name: "Maria Souza", cpf: "52998224725"};
export const JOAO = {email: "joao.almeida@email.com", name: "João Pedro Almeida"};
export const RENATA = {email: "renata.dias@email.com", name: "Renata Dias Carvalho"};
// so o CT-02 entra com esta conta, pq ele deixa o login dela bloqueado
export const PAULO = {email: "paulo.nunes@email.com", name: "Paula Nunes", civilName: "Paulo Nunes"};
export const CARLA = {email: "carla.menezes@email.com", name: "Carla Menezes"};
export const PATIENTS = [MARIA, JOAO, RENATA, PAULO, CARLA];
