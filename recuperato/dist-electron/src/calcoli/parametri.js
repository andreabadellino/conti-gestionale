"use strict";
/**
 * Parametri fiscali usati dai calcoli (registro, sanzioni, ravvedimento, imposte d'acquisto, interessi).
 * I valori predefiniti sono stati verificati a ottobre 2026; si modificano in Impostazioni → Parametri fiscali
 * e vengono salvati nell'archivio (preferenze, chiave 'fisco').
 * Le percentuali sono espresse in punti (2 = 2%).
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.parametriDefault = exports.PARAMETRI_DEFAULT = void 0;
exports.normalizzaParametri = normalizzaParametri;
exports.ordinaFasce = ordinaFasce;
exports.avvisoTassoLegale = avvisoTassoLegale;
exports.PARAMETRI_DEFAULT = {
    verificatiIl: '2026-10-31',
    tassiLegali: [
        { dal: '1990-12-16', tasso: 10 }, { dal: '1997-01-01', tasso: 5 }, { dal: '1999-01-01', tasso: 2.5 },
        { dal: '2001-01-01', tasso: 3.5 }, { dal: '2002-01-01', tasso: 3 }, { dal: '2004-01-01', tasso: 2.5 },
        { dal: '2008-01-01', tasso: 3 }, { dal: '2010-01-01', tasso: 1 }, { dal: '2011-01-01', tasso: 1.5 },
        { dal: '2012-01-01', tasso: 2.5 }, { dal: '2014-01-01', tasso: 1 }, { dal: '2015-01-01', tasso: 0.5 },
        { dal: '2016-01-01', tasso: 0.2 }, { dal: '2017-01-01', tasso: 0.1 }, { dal: '2018-01-01', tasso: 0.3 },
        { dal: '2019-01-01', tasso: 0.8 }, { dal: '2020-01-01', tasso: 0.05 }, { dal: '2021-01-01', tasso: 0.01 },
        { dal: '2022-01-01', tasso: 1.25 }, { dal: '2023-01-01', tasso: 5 }, { dal: '2024-01-01', tasso: 2.5 },
        { dal: '2025-01-01', tasso: 2 }, { dal: '2026-01-01', tasso: 1.6 }, // DM 10/12/2025
    ],
    raccordiFoi: [
        { vecchia: 2010, nuova: 2015, coeff: 1.071 },
        { vecchia: 2015, nuova: 2025, coeff: 1.214 },
    ],
    istatNegativo: false,
    registro: {
        abitativo: 2, nonAbitativo: 2, strumentaleIva: 1, fondoRustico: 0.5,
        baseConcordato: 70, minimo: 67, impostaFissa: 67, bolloFoglio: 16, facciateFoglio: 4,
    },
    compravendita: {
        registroPrimaCasa: 2, registroAltro: 9, minimoRegistro: 1000, ipoCatFisse: 50, impostaFissaIva: 200,
        ipotecariaStrumentali: 3, catastaleStrumentali: 1, rivalutazioneRendita: 5,
        moltPrimaCasa: 110, moltAC: 120, moltB: 140, moltA10D: 60, moltC1E: 40.8,
        ivaPrimaCasa: 4, ivaAbitazioni: 10, ivaLusso: 22,
        sostitutivaPrimaCasa: 0.25, sostitutivaAltro: 2,
    },
    sanzioni: {
        regimi: [
            { dal: '2024-09-01', entro30Pct: 45, entro30Min: 0, oltrePct: 120, oltreMin: 0 }, // D.Lgs. 87/2024
            { dal: '2025-06-13', entro30Pct: 45, entro30Min: 150, oltrePct: 120, oltreMin: 250 }, // D.Lgs. 81/2025
        ],
        cedolareEntro30: 150, cedolareOltre: 250,
        omessoPct: 25, omessoEntro90Pct: 12.5, giorniRiduzioneGiornaliera: 15,
        ravvedimento: [
            { fino: 30, divisore: 10 }, { fino: 90, divisore: 9 }, { fino: 365, divisore: 8 }, { fino: null, divisore: 7 },
        ],
        divisoreRegistrazione30: 10,
        violazioniDal: '2024-09-01',
    },
    preliminare: { impostaFissa: 200, caparraPct: 0.5, accontiPct: 0.5, bolloAttoPubblico: 155 },
    codici: {
        primaRegistrazione: '1500', annualita: '1501', cessione: '1502', risoluzione: '1503', proroga: '1504', bollo: '1505',
        sanzionePrima: '1507', interessiPrima: '1508', sanzioneSuccessivi: '1509', interessiSuccessivi: '1510',
        attiRegistro: '1550', attiSanzione: '1551', attiBollo: '1552', attiSanzioneBollo: '1553', attiInteressi: '1554',
    },
};
const parametriDefault = () => JSON.parse(JSON.stringify(exports.PARAMETRI_DEFAULT));
exports.parametriDefault = parametriDefault;
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
/** Completa i parametri salvati con i predefiniti (campi mancanti o non validi). */
function normalizzaParametri(x) {
    const d = (0, exports.parametriDefault)();
    if (!x || typeof x !== 'object')
        return d;
    const o = x;
    const piatto = (src, def) => {
        const s = (src && typeof src === 'object' ? src : {});
        const out = { ...def };
        Object.entries(def).forEach(([k, v]) => {
            if (typeof v === 'number')
                out[k] = num(s[k], v);
            else if (typeof v === 'string')
                out[k] = typeof s[k] === 'string' && s[k].trim() ? s[k] : v;
        });
        return out;
    };
    const tassi = Array.isArray(o.tassiLegali)
        ? o.tassiLegali.filter(t => t && ISO.test(String(t.dal)) && Number.isFinite(+t.tasso)).map(t => ({ dal: String(t.dal), tasso: +t.tasso }))
        : d.tassiLegali;
    const raccordi = Array.isArray(o.raccordiFoi)
        ? o.raccordiFoi.filter(r => r && Number.isFinite(+r.vecchia) && Number.isFinite(+r.nuova) && +r.coeff > 0).map(r => ({ vecchia: +r.vecchia, nuova: +r.nuova, coeff: +r.coeff }))
        : d.raccordiFoi;
    const s = (o.sanzioni || {});
    const regimi = Array.isArray(s.regimi)
        ? s.regimi.filter(r => r && ISO.test(String(r.dal))).map(r => piatto(r, d.sanzioni.regimi[d.sanzioni.regimi.length - 1]))
        : d.sanzioni.regimi;
    const fasce = Array.isArray(s.ravvedimento)
        ? s.ravvedimento.filter(f => f && +f.divisore > 0).map(f => ({ fino: f.fino == null ? null : Math.max(1, Math.round(+f.fino)), divisore: +f.divisore }))
        : d.sanzioni.ravvedimento;
    return {
        verificatiIl: typeof o.verificatiIl === 'string' ? o.verificatiIl : d.verificatiIl,
        tassiLegali: (tassi.length ? tassi : d.tassiLegali).sort((a, b) => a.dal.localeCompare(b.dal)),
        raccordiFoi: raccordi,
        istatNegativo: typeof o.istatNegativo === 'boolean' ? o.istatNegativo : d.istatNegativo,
        registro: piatto(o.registro, d.registro),
        compravendita: piatto(o.compravendita, d.compravendita),
        sanzioni: {
            ...piatto(s, { ...d.sanzioni, regimi: undefined, ravvedimento: undefined }),
            regimi: (regimi.length ? regimi : d.sanzioni.regimi).sort((a, b) => a.dal.localeCompare(b.dal)),
            ravvedimento: ordinaFasce(fasce.length ? fasce : d.sanzioni.ravvedimento),
        },
        preliminare: piatto(o.preliminare, d.preliminare),
        codici: piatto(o.codici, d.codici),
    };
}
/** Fasce in ordine di giorni, con una sola fascia finale "oltre". */
function ordinaFasce(f) {
    const fin = f.filter(x => x.fino != null).sort((a, b) => a.fino - b.fino);
    const oltre = f.find(x => x.fino == null) || { fino: null, divisore: fin.length ? fin[fin.length - 1].divisore : 1 };
    return [...fin, oltre];
}
/** Avviso se manca il tasso legale dell'anno in corso (va aggiunto ogni dicembre). */
function avvisoTassoLegale(P, today) {
    const anno = today.slice(0, 4);
    return P.tassiLegali.some(t => t.dal.startsWith(anno))
        ? null
        : `Manca il tasso di interesse legale del ${anno}: aggiungilo in Impostazioni → Parametri fiscali (decreto MEF di dicembre).`;
}
