// Scadenze generate dal gestionale (pagamenti, locazioni, compravendite, progetti) in un intervallo di date.
// Sono in sola lettura: si aprono nella loro scheda e si completano lì.
import type { Ctx } from '../ctx';
import { fmtE, tutteLeVoci } from '../logic';
import { etichettaImmobile, labelAdempimento, tuttiAdempimenti } from '../locazioni';
import { etichettaCv, scadenzeCv } from '../compravendite';

export type SezioneEvento = 'att' | 'cv' | 'loc' | 'pag' | 'prog';

export interface Evento {
  key: string;
  sez: SezioneEvento;
  data: string;
  ritardo: boolean;
  titolo: string;
  sotto: string;
  apri: () => void;
}

const isoGiorno = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

/** Scadenze del gestionale tra `da` e `a` (estremi inclusi; `da` = '' per includere tutte quelle precedenti). */
export function scadenzeGestionale(ctx: Ctx, da: string, a: string, sezioni: SezioneEvento[] = ['pag', 'loc', 'cv', 'prog']): Evento[] {
  const { data, today } = ctx;
  const eventi: Evento[] = [];
  const dentro = (d: string) => !!d && d >= da && d <= a;
  if (sezioni.includes('pag')) {
    tutteLeVoci(data.pratiche, today, data.preferenze.usaFatture)
      .filter(x => !x.r.incasso && dentro(x.r.scadenza))
      .forEach(x => eventi.push({
        key: `v${x.r.id}`,
        sez: 'pag',
        data: x.r.scadenza,
        ritardo: x.r.scadenza < today,
        titolo: `${x.r.voce} · ${x.pt.nome || x.pt.ruolo}`,
        sotto: `Rif. ${x.p.rif} · ${x.p.immobile} · ${fmtE(x.r.importo)}`,
        apri: () => ctx.openPratica(x.p.id),
      }));
  }
  if (sezioni.includes('loc')) {
    tuttiAdempimenti(data.loc)
      .filter(r => r.a.stato !== 'completato' && r.c.stato === 'attivo' && dentro(r.a.scadenza))
      .forEach(r => eventi.push({
        key: `l${r.a.id}`,
        sez: 'loc',
        data: r.a.scadenza,
        ritardo: r.a.scadenza < today,
        titolo: `${labelAdempimento(data.locCfg, r.a)} · ${(r.prop?.nome || '').split(' ')[0]}${r.props.length > 1 ? ' e altri' : ''}`,
        sotto: `${r.c.rif} · ${etichettaImmobile(r.imm)}${r.inqs.length ? ` · ${r.inqNomi}` : ''}`,
        apri: () => ctx.loc.apri('contratto', r.c.id),
      }));
  }
  if (sezioni.includes('cv')) {
    scadenzeCv(data.cv, data.cvCfg, today)
      .filter(s => dentro(s.data))
      .forEach((s, i) => eventi.push({
        key: `c${s.c.id}${i}`,
        sez: 'cv',
        data: s.data,
        ritardo: s.data < today,
        titolo: s.titolo,
        sotto: `${s.c.rif} · ${etichettaCv(s.c)}`,
        apri: () => ctx.cv.apri(s.c.id),
      }));
  }
  if (sezioni.includes('prog')) {
    data.progetti.filter(p => p.status !== 'venduto').forEach(p => p.milestones.filter(ms => ms.stato !== 'Completata').forEach((ms, i) => {
      // le milestone sono espresse in mesi dal rogito d'acquisto
      const [y, m] = (p.acquisto.dataRogito || '2026-01').split('-').map(Number);
      const dt = new Date(y, m - 1 + Math.round(ms.mese), 1);
      const giorno = isoGiorno(dt.getFullYear(), dt.getMonth(), 1);
      if (dentro(giorno)) {
        eventi.push({
          key: `m${p.id}${i}`,
          sez: 'prog',
          data: giorno,
          ritardo: giorno.slice(0, 7) < today.slice(0, 7),
          titolo: `${ms.nome} · ${p.comune}`,
          sotto: 'Milestone del mese',
          apri: () => ctx.progetti.apri(p.id),
        });
      }
    }));
  }
  return eventi;
}
