import {getJson} from "./denied.js";

// o numero do paciente, procurado pela api com a sessao da prescritora
// o seed cria na msm ordem no h2 e no postgres, mas nenhum numero fica escrito nos testes
export async function findPatientId(prescriberPage, account) {
    const patients = await getJson(prescriberPage, "/patients?archived=false");
    return patients.find((patient) => patient.name === account.name).id;
}

// os numeros da primeira consulta da Maria, a q tem prescricao e mini-exame, e dos outros registros dela
export async function findMariaRecords(prescriberPage, patientId) {
    const appointments = await getJson(prescriberPage, "/patients/" + patientId + "/appointments");
    const prescriptions = await getJson(prescriberPage, "/patients/" + patientId + "/prescriptions");
    const anamneses = await getJson(prescriberPage, "/patients/" + patientId + "/anamneses");
    const responses = await getJson(prescriberPage, "/patients/" + patientId + "/scales/responses");
    const ids = (records) => records.map((record) => record.id);
    return {
        appointmentId: Math.min(...ids(appointments)),
        futureAppointmentId: Math.max(...ids(appointments)),
        prescriptionId: Math.min(...ids(prescriptions)),
        anamnesisId: Math.min(...ids(anamneses)),
        responseId: Math.min(...ids(responses)),
    };
}

export function todayInBrasilia() {
    return new Date().toLocaleDateString("sv-SE", {timeZone: "America/Sao_Paulo"});
}

// leituras do prontuario q a propria paciente tbm pode fazer
export function patientReads(patientId) {
    const patient = "/patients/" + patientId;
    return [
        patient,
        patient + "/anamneses",
        patient + "/appointments",
        patient + "/prescriptions",
        patient + "/scales",
        patient + "/scales/overview",
        patient + "/scales/responses",
        patient + "/progress?attribute=DOR&period=TUDO",
        patient + "/progress/comments?period=TUDO",
        patient + "/progress/appointments?period=TUDO",
        patient + "/export/appointments.csv",
        patient + "/export/prescriptions.csv",
        patient + "/export/scales.csv",
        patient + "/export/anamneses.csv",
        patient + "/export/progress.csv?attribute=DOR&period=TUDO",
        "/dashboard/patient/" + patientId,
    ];
}

// leituras do prontuario q so a prescritora faz
export function prescriberReads(patientId) {
    const today = todayInBrasilia();
    return [
        "/patients/" + patientId + "/audit-events?from=" + today + "&to=" + today,
        "/patients/" + patientId + "/treatment-protocol",
        "/patients/" + patientId + "/treatment-protocol/last",
    ];
}

// leituras de um registro pelo numero dele
export function recordReads(records) {
    return [
        "/appointments/" + records.appointmentId,
        "/anamneses/" + records.anamnesisId,
        "/scales/responses/" + records.responseId,
        "/scales/mental-state-exam/appointments/" + records.appointmentId,
    ];
}

// gravacoes no prontuario, com um corpo q a validacao aceita
// hasRequiredFields: o corpo vazio eh recusado antes, com 400 e os campos
export function chartWrites(patientId, records) {
    const patient = "/patients/" + patientId;
    const appointment = "/appointments/" + records.appointmentId;
    const futureAppointment = "/appointments/" + records.futureAppointmentId;
    const reason = {reason: "Teste de isolamento"};
    const consultation = {modality: "REMOTA", clinicalObservation: "Teste de isolamento"};
    const schedule = {dateTime: todayInBrasilia() + "T23:00:00", modality: "REMOTA"};
    const prescription = {
        productDescription: "Óleo de teste",
        spectrum: "ISOLADO",
        components: [{cannabinoid: "CBD", concentration: 1, unit: "PERCENTUAL"}],
        posology: "Teste de isolamento",
    };
    const protocol = {items: [{scaleType: "REGISTRO_SONO", periodicity: "SEMANAL"}]};

    const withRequiredFields = [
        ["POST", patient + "/appointments", consultation],
        ["PUT", appointment + "/clinical-record", consultation],
        ["PUT", appointment + "/annul", reason],
        ["POST", appointment + "/prescriptions", prescription],
        ["PUT", "/prescriptions/" + records.prescriptionId + "/annul", reason],
        ["PUT", "/anamneses/" + records.anamnesisId + "/annul", reason],
        ["PUT", "/scales/responses/" + records.responseId + "/annul", reason],
        // estas duas sao so da propria paciente
        ["PUT", "/anamneses/" + records.anamnesisId, {reasonForVisit: "Teste de isolamento", treatmentAwareness: "Sim"}],
        ["PUT", "/scales/responses/" + records.responseId, {answers: {dor: 1}}],
        ["POST", "/scales/mental-state-exam/appointments/" + records.appointmentId, {answers: {registro: 3}}],
        ["POST", patient + "/scales", {scaleType: "ESCALA_HAMILTON"}],
        ["POST", patient + "/treatment-protocol", protocol],
        ["POST", "/appointments", {...schedule, patientId}],
        ["PUT", futureAppointment, schedule],
    ];
    const withoutRequiredFields = [
        ["PUT", futureAppointment + "/confirm"],
        ["PUT", futureAppointment + "/decline"],
        ["PUT", futureAppointment + "/no-show"],
        ["PUT", futureAppointment + "/cancel"],
        ["PUT", "/scales/responses/" + records.responseId + "/review"],
        ["PUT", patient + "/treatment-protocol/end"],
        ["PUT", patient + "/archive"],
        ["PUT", patient + "/reactivate"],
    ];
    return {withRequiredFields, withoutRequiredFields};
}
