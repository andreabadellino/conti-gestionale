// Finestre di dialogo: fatture, pagamenti, voci, parti e pratiche di Pagamenti, conferme generiche e scelta dei report.
import type { ChangeEvent, KeyboardEvent } from 'react';
import { X } from 'lucide-react';
import type { Ctx } from '../App';
import { ROLES, TIPI, agenteVoce, fmtE, isProv, nextFattura, nextRif, numInput, parseImporto, registraPagamento, rimborsoProposto, uid, updParte, updVoce } from '../logic';
import type { Parte, Pratica, TipoPratica, Voce } from '../types';
import { Cerca } from './Cerca';
import { NomeSuggerito } from './NomeSuggerito';
import type { KindLoc } from './LocForm';
import type { TipoStampa } from './Stampa';

/** Campi dei moduli (valori come testo, come nelle caselle). */
export interface CampiModal {
  // fattura
  n?: string;
  data?: string;
  // pagamento
  agente?: string;
  modalita?: string;
  importoPag?: string;
  scadResiduo?: string;
  // voce
  voce?: string;
  descr?: string;
  importo?: string;
  scadenza?: string;
  rimborso?: string;
  /** '1' = rimborso calcolato in automatico dalla voce. */
  rimbAuto?: string;
  incasso?: string;
  // parte
  ruolo?: string;
  nome?: string;
  prov?: string;
  perc?: string;
  // nuova pratica
  tipo?: TipoPratica;
  immobile?: string;
  nomeA?: string;
  provA?: string;
  nomeB?: string;
  provB?: string;
  // conferma
  titolo?: string;
  ok?: string;
  testo?: string;
  // stampa dei report delle locazioni
  loc?: KindLoc;
}

interface ModalBase {
  /** Pratica (o progetto / scheda delle locazioni per la stampa). */
  pid?: string;
  /** Indice della parte nella pratica. */
  pi?: number;
  /** Id della voce. */
  rid?: string;
  f?: CampiModal;
  /** Messaggio di errore della convalida. */
  err?: string;
  azione?: () => void;
}

/** Finestra aperta (null = nessuna). */
export type ModalState = ModalBase & (
  | { kind: 'fattura' | 'incasso' | 'modificaVoce' | 'eliminaVoce'; pid: string; pi: number; rid: string }
  | { kind: 'rata' | 'modificaParte' | 'eliminaParte'; pid: string; pi: number }
  | { kind: 'aggiungiParte' | 'eliminaPratica'; pid: string }
  | { kind: 'nuova'; f: CampiModal }
  | { kind: 'conferma'; f: CampiModal; azione: () => void }
  | { kind: 'stampa'; pid?: string }
);

type KindModal = ModalState['kind'];
type CampoTesto = Exclude<keyof CampiModal, 'tipo' | 'loc'>;

/** Titolo e testo del pulsante di conferma. */
const TITOLI: Record<KindModal, [string, string]> = {
  fattura: ['Registra fattura', 'Segna fatturata'],
  incasso: ['Registra incasso', 'Segna incassata'],
  rata: ['Aggiungi voce', 'Aggiungi'],
  modificaVoce: ['Modifica voce', 'Salva'],
  modificaParte: ['Modifica parte', 'Salva'],
  nuova: ['Nuova pratica', 'Crea pratica'],
  eliminaVoce: ['Rimuovi voce', 'Rimuovi'],
  eliminaPratica: ['Elimina pratica', 'Elimina'],
  aggiungiParte: ['Aggiungi parte', 'Aggiungi'],
  eliminaParte: ['Elimina parte', 'Elimina'],
  conferma: ['Conferma', 'Conferma'],
  stampa: ['Stampa report', 'Chiudi'],
};

/** Report dei progetti: tipo, titolo, descrizione, solo per un progetto. */
const REPORT_PROGETTI: [TipoStampa, string, string, boolean][] = [
  ['portafoglio', 'Portafoglio', 'Riepilogo di tutti i progetti con capitale, plusvalenze e ROI.', false],
  ['fiscale', 'Riepilogo fiscale', 'Regime, imposta stimata e plusvalenza netta per ogni progetto.', false],
  ['scheda', 'Scheda progetto', 'Costi, scenari di vendita e simulazione fiscale del progetto.', true],
  ['cantiere', 'Stato cantiere', 'Budget lavori per categoria, SAL fornitori e cronoprogramma.', true],
];

const REPORT_LOCAZIONI = [
  ['situazione', 'Situazione attuale', 'Dati, contratto in essere e adempimenti aperti.'],
  ['storico', 'Storico completo', 'Tutti i contratti e tutti gli adempimenti, anche conclusi.'],
] as const;

const TITOLI_LOC: Record<string, string> = {
  contratto: 'Report del contratto',
  immobile: 'Report dell\'immobile',
  proprietario: 'Report del proprietario',
  inquilino: 'Report dell\'inquilino',
};

export function ModalHost({ ctx, modal, setModal }: { ctx: Ctx; modal: ModalState; setModal: (m: ModalState | null) => void }) {
  const { data, today } = ctx;
  const usaFatture = data.preferenze.usaFatture;
  const pratica = modal.pid ? data.pratiche.find(p => p.id === modal.pid) : undefined;
  const parte = pratica && modal.pi != null ? pratica.parti[modal.pi] : undefined;
  const voce = parte && modal.rid ? parte.rate.find(r => r.id === modal.rid) : undefined;
  // valori proposti, sovrascritti da quelli già inseriti
  const f: CampiModal = {
    ...(modal.kind === 'fattura'
      ? { n: nextFattura(data.pratiche, today), data: today }
      : modal.kind === 'incasso'
        ? {
          data: today,
          agente: pratica && voce ? agenteVoce(pratica, voce) : '',
          modalita: data.config.modalita[0] || '',
          importoPag: voce ? numInput(voce.importo) : '',
          scadResiduo: voce && voce.scadenza > today ? voce.scadenza : today,
        }
        : {}),
    ...modal.f,
  };
  const campo = (k: CampoTesto) => (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setModal({ ...modal, f: { ...f, [k]: e.target.value }, err: '' });
  const errore = (err: string) => setModal({ ...modal, f, err });
  const importo = parseImporto(f.importo || '');
  // rimborso spese: 0 per la provvigione, proposto in automatico finché non viene modificato
  const rimborsoTesto = isProv(f.voce || '') ? '0' : f.rimbAuto ? numInput(rimborsoProposto(f.voce || '', importo > 0 ? importo : 0)) : f.rimborso ?? '';
  const rimborso = rimborsoTesto.trim() ? parseImporto(rimborsoTesto) : 0;
  const cambiaRimborso = (e: ChangeEvent<HTMLInputElement>) => setModal({ ...modal, f: { ...f, rimborso: e.target.value, rimbAuto: '' }, err: '' });
  const erroreRimborso = (imp: number) => {
    if (rimborso >= 0) {
      if (rimborso > imp)
        return 'Il rimborso non può superare l\'importo della voce.';
      return '';
    }
    return 'Indicare un importo di rimborso valido (0 se è tutto utile).';
  };
  const chiudi = () => setModal(null);

  // sottotitolo
  let sotto = '';
  if (pratica && parte && modal.kind === 'modificaParte')
    sotto = `Rif. ${pratica.rif} · ${parte.ruolo}`;
  else if (pratica && parte && modal.kind === 'modificaVoce')
    sotto = `Rif. ${pratica.rif} · ${parte.ruolo} ${parte.nome}`;
  else if (pratica && parte)
    sotto = `Rif. ${pratica.rif} · ${parte.ruolo} ${parte.nome}${voce ? ` · ${voce.voce}${voce.descr ? ` (${voce.descr})` : ''} ${fmtE(voce.importo)}` : ''}`;
  else if (pratica)
    sotto = `Rif. ${pratica.rif} · ${pratica.immobile}`;
  const locStampa = modal.kind === 'stampa' ? modal.f?.loc : undefined;
  const progetto = modal.kind === 'stampa' && modal.pid && !locStampa ? data.progetti.find(p => p.id === modal.pid) : undefined;
  if (modal.kind === 'stampa' && locStampa)
    sotto = TITOLI_LOC[locStampa] || '';
  else if (modal.kind === 'stampa')
    sotto = progetto ? `Progetto ${progetto.comune}${progetto.ref && progetto.ref !== 'Rif. ' ? ` · ${progetto.ref}` : ''}` : 'Report dei progetti immobiliari';
  if (modal.kind === 'nuova')
    sotto = `Verrà registrata come Rif. ${nextRif(data.pratiche, today)}`;

  const salva = (pratiche: Pratica[], toast: string) => ctx.commit({ ...data, pratiche }, toast);
  /** Prima rata di una parte, pari alla provvigione (nessuna se la provvigione è 0). */
  const rataProvvigione = (voceProv: string, imp: number): Voce[] => (imp > 0
    // come nell'originale la rata nasce senza rimborso e modalità (valgono 0 / nessuna)
    ? [{ id: uid(), voce: voceProv, descr: '', importo: imp, scadenza: f.scadenza || '', fattura: null, incasso: null, agente: null } as Voce]
    : []);

  const conferma = () => {
    const kind = modal.kind;
    if (kind === 'conferma') {
      chiudi();
      modal.azione?.();
      return;
    }
    if (kind === 'stampa')
      return chiudi();
    if (kind === 'fattura' && pratica && voce) {
      const n = (f.n || '').trim();
      if (!n || !f.data)
        return errore('Indicare numero e data della fattura.');
      const dataFattura = f.data;
      return salva(updVoce(data.pratiche, pratica.id, modal.pi, voce.id, r => ({ ...r, fattura: { n, data: dataFattura } })), `Fattura n. ${n} registrata`);
    }
    if (kind === 'incasso' && pratica && voce) {
      if (!f.data)
        return errore(usaFatture ? 'Indicare la data di incasso.' : 'Indicare la data del pagamento.');
      const pagato = parseImporto(f.importoPag || '');
      if (!(pagato > 0))
        return errore('Indicare l\'importo pagato.');
      if (pagato > voce.importo + 0.005)
        return errore(`L'importo pagato non può superare ${fmtE(voce.importo)}. Per un importo maggiore modificare prima la voce.`);
      const parziale = pagato < voce.importo - 0.005;
      if (parziale && !f.scadResiduo)
        return errore('Indicare la scadenza del residuo.');
      const nuove = registraPagamento(voce, pagato, { data: f.data, modalita: f.modalita || null, agente: f.agente }, f.scadResiduo || '');
      return salva(
        updParte(data.pratiche, pratica.id, modal.pi, pt => ({ ...pt, rate: pt.rate.flatMap(r => (r.id === voce.id ? nuove : [r])) })),
        parziale ? `Pagamento parziale registrato: restano ${fmtE(voce.importo - pagato)}` : usaFatture ? 'Incasso registrato' : 'Pagamento registrato',
      );
    }
    if (kind === 'rata' && pratica) {
      const imp = parseImporto(f.importo || '');
      if (!(imp > 0) || !f.scadenza)
        return errore('Indicare importo e scadenza.');
      if (f.voce === 'Altro' && !(f.descr || '').trim())
        return errore('Per la voce Altro indicare una descrizione.');
      if (erroreRimborso(imp))
        return errore(erroreRimborso(imp));
      const nuova = {
        id: uid(),
        voce: f.voce || '',
        descr: (f.descr || '').trim(),
        importo: imp,
        scadenza: f.scadenza,
        fattura: null,
        incasso: null,
        agente: f.agente || pratica.agente,
        rimborso,
      } as Voce; // come nell'originale, senza modalità
      return salva(updParte(data.pratiche, pratica.id, modal.pi, pt => ({ ...pt, rate: [...pt.rate, nuova] })), `Voce "${f.voce}" aggiunta`);
    }
    if (kind === 'modificaVoce' && pratica && voce) {
      const imp = parseImporto(f.importo || '');
      if (!(imp > 0) || !f.scadenza)
        return errore('Indicare importo e scadenza.');
      if (f.voce === 'Altro' && !(f.descr || '').trim())
        return errore('Per la voce Altro indicare una descrizione.');
      if (erroreRimborso(imp))
        return errore(erroreRimborso(imp));
      if (usaFatture && voce.fattura && (!(f.n || '').trim() || !f.data))
        return errore('Indicare numero e data della fattura.');
      if (voce.incasso && !f.incasso)
        return errore(usaFatture ? 'Indicare la data di incasso.' : 'Indicare la data del pagamento.');
      const scadenza = f.scadenza;
      return salva(updVoce(data.pratiche, pratica.id, modal.pi, voce.id, r => ({
        ...r,
        voce: f.voce || '',
        descr: (f.descr || '').trim(),
        importo: imp,
        scadenza,
        agente: f.agente || r.agente,
        rimborso,
        modalita: r.incasso ? f.modalita || null : r.modalita,
        fattura: r.fattura && usaFatture ? { n: (f.n || '').trim(), data: f.data || '' } : r.fattura,
        incasso: r.incasso ? f.incasso || null : null,
      })), 'Voce aggiornata');
    }
    if (kind === 'modificaParte' && pratica && parte) {
      const prov = parseImporto(f.prov || '');
      const percTesto = (f.perc || '').replace('%', '').trim();
      const perc = percTesto ? parseImporto(percTesto) : null;
      if (!(f.nome || '').trim() || !(prov >= 0))
        return errore('Indicare nome e provvigione (0 se questa parte non paga provvigione).');
      if (perc !== null && !(perc >= 0 && perc <= 100))
        return errore('La percentuale deve essere un numero tra 0 e 100.');
      const nome = (f.nome || '').trim();
      return salva(updParte(data.pratiche, pratica.id, modal.pi, pt => ({ ...pt, nome, prov, perc: perc || null })), 'Parte aggiornata');
    }
    if (kind === 'nuova') {
      const tipo = f.tipo || 'Compravendita';
      const ruoli = ROLES[tipo];
      const provA = parseImporto(f.provA || '');
      const provB = parseImporto(f.provB || '');
      if (!(f.immobile || '').trim() || !(f.nomeA || '').trim() || !(provA > 0))
        return errore('Compilare oggetto, cliente e provvigione.');
      // seconda parte indicata (nome o provvigione)
      const conB = !!ruoli[1] && !!((f.nomeB || '').trim() || (f.provB || '').trim());
      if (conB && !(f.nomeB || '').trim())
        return errore(`Indicare il nome del ${ruoli[1].toLowerCase()} o lasciare vuota anche la provvigione.`);
      if (conB && (f.provB || '').trim() && !(provB >= 0))
        return errore(`Provvigione del ${ruoli[1].toLowerCase()} non valida.`);
      if (!f.scadenza)
        return errore('Indicare la scadenza della prima rata.');
      if (!f.agente)
        return errore('Aggiungere almeno un agente in Impostazioni.');
      const voceProv = data.config.voci[tipo][0];
      const nuovaParte = (ruolo: string, nome: string, prov: number): Parte => ({ ruolo, nome: nome.trim(), prov, perc: null, rate: rataProvvigione(voceProv, prov) });
      const parti = [nuovaParte(ruoli[0], f.nomeA || '', provA)];
      if (conB)
        parti.push(nuovaParte(ruoli[1], f.nomeB || '', provB > 0 ? provB : 0));
      const p: Pratica = {
        id: uid(),
        rif: nextRif(data.pratiche, today),
        tipo,
        immobile: (f.immobile || '').trim(),
        agente: f.agente,
        aperta: today,
        parti,
      };
      salva([p, ...data.pratiche], `Pratica ${p.rif} creata`);
      ctx.setAnno(+today.slice(0, 4));
      return ctx.openPratica(p.id);
    }
    if (kind === 'aggiungiParte' && pratica) {
      const prov = (f.prov || '').trim() ? parseImporto(f.prov || '') : 0;
      if (!(f.nome || '').trim())
        return errore('Indicare il nome.');
      if (!(prov >= 0))
        return errore('Provvigione non valida (0 se questa parte non paga provvigione).');
      if (prov > 0 && !f.scadenza)
        return errore('Indicare la scadenza della rata.');
      const voceProv = data.config.voci[pratica.tipo][0];
      const nuovaParte: Parte = { ruolo: f.ruolo || '', nome: (f.nome || '').trim(), prov, perc: null, rate: rataProvvigione(voceProv, prov) };
      return salva(data.pratiche.map(p => (p.id === pratica.id ? { ...p, parti: [...p.parti, nuovaParte] } : p)), `${f.ruolo} aggiunto`);
    }
    if (kind === 'eliminaParte' && pratica && parte)
      return salva(data.pratiche.map(p => (p.id === pratica.id ? { ...p, parti: p.parti.filter((_pt, i) => i !== modal.pi) } : p)), `${parte.ruolo} ${parte.nome} eliminato`);
    if (kind === 'eliminaVoce' && pratica && voce)
      return salva(updParte(data.pratiche, pratica.id, modal.pi, pt => ({ ...pt, rate: pt.rate.filter(r => r.id !== voce.id) })), `Voce "${voce.voce}" rimossa`);
    if (kind === 'eliminaPratica' && pratica) {
      return ctx.commit({
        ...data,
        pratiche: data.pratiche.filter(p => p.id !== pratica.id),
        attivita: data.attivita.map(a => (a.praticaId === pratica.id ? { ...a, praticaId: '' } : a)),
      }, `Pratica ${pratica.rif} eliminata`);
    }
    chiudi();
  };
  /** Invio in una casella conferma la finestra. */
  const tasti = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT')
      conferma();
  };
  const [titolo, ok] = modal.kind === 'incasso' && !usaFatture
    ? ['Registra pagamento', 'Segna pagata']
    : modal.kind === 'conferma'
      ? [f.titolo || 'Conferma', f.ok || 'Conferma']
      : TITOLI[modal.kind];
  const pericolo = modal.kind === 'conferma' || modal.kind === 'eliminaVoce' || modal.kind === 'eliminaPratica' || modal.kind === 'eliminaParte';
  const ruoliNuova = modal.kind === 'nuova' ? ROLES[f.tipo || 'Compravendita'] : [];
  // agente o modalità non più in elenco: restano selezionabili
  const agenti = f.agente && !data.config.agenti.includes(f.agente) ? [...data.config.agenti, f.agente] : data.config.agenti;
  const modalita = f.modalita && !data.config.modalita.includes(f.modalita) ? [...data.config.modalita, f.modalita] : data.config.modalita;
  const campoModalita = (
    <label className="field">Modalità di pagamento
      <select className="select" value={f.modalita ?? ''} onChange={campo('modalita')}>
        <option value="">Non indicata</option>
        {modalita.map(m => <option key={m} value={m}>{m}</option>)}
      </select>
    </label>
  );
  const sceltaAgente = (v: string) => setModal({ ...modal, f: { ...f, agente: v }, err: '' });
  const campoAgente = <div className="field">Agente<Cerca ariaLabel="Agente" value={f.agente ?? ''} options={agenti.map(a => ({ value: a, label: a }))} onChange={sceltaAgente} /></div>;
  const notaStampa = <span className="small muted">Nella finestra di stampa scegliere "Microsoft Print to PDF" per salvare un PDF.</span>;
  return (
    <div className="overlay" onMouseDown={chiudi}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={titolo} onMouseDown={e => e.stopPropagation()} onKeyDown={tasti}>
        <div className="modal-head">
          <div className="stack" style={{ gap: 4 }}>
            <h3>{titolo}</h3>
            <span className="note">{sotto}</span>
          </div>
          <button className="icon-btn" onClick={chiudi} aria-label="Chiudi"><X size={18} strokeWidth={1.5} /></button>
        </div>
        <div className="modal-body">
          {modal.kind === 'fattura' && (
            <div className="grid2">
              <label className="field">Numero fattura<input className="input" autoFocus value={f.n} onChange={campo('n')} /></label>
              <label className="field">Data fattura<input className="input" type="date" value={f.data} onChange={campo('data')} /></label>
            </div>
          )}
          {modal.kind === 'incasso' && voce && (() => {
            const pagato = parseImporto(f.importoPag || '');
            const parziale = pagato > 0 && pagato < voce.importo - 0.005;
            return (
              <>
                <div className="grid2">
                  <label className="field">{usaFatture ? 'Data incasso' : 'Data del pagamento'}<input className="input" type="date" autoFocus value={f.data} onChange={campo('data')} /></label>
                  <label className="field">Importo pagato (€)<input className="input" inputMode="decimal" value={f.importoPag} onChange={campo('importoPag')} /></label>
                </div>
                {parziale && (
                  <div className="parziale">
                    <span>Pagamento parziale: restano <strong>{fmtE(voce.importo - pagato)}</strong> da pagare, che restano nella pratica come nuova rata.</span>
                    <label className="field">Scadenza del residuo<input className="input" type="date" value={f.scadResiduo} onChange={campo('scadResiduo')} /></label>
                  </div>
                )}
                <div className="grid2">{campoModalita}{campoAgente}</div>
              </>
            );
          })()}
          {(modal.kind === 'rata' || modal.kind === 'modificaVoce') && pratica && (
            <>
              <label className="field">Voce
                <select className="select" value={f.voce} onChange={campo('voce')}>
                  {(data.config.voci[pratica.tipo].includes(f.voce || '') ? data.config.voci[pratica.tipo] : [...data.config.voci[pratica.tipo], f.voce || '']).map(v => <option key={v} value={v}>{v}</option>)}
                </select>
              </label>
              <label className="field">Descrizione<input className="input" autoFocus value={f.descr} onChange={campo('descr')} placeholder="es. Saldo al rogito, quota 50%, Comune di Bra" /></label>
              {campoAgente}
              <div className="grid2">
                <label className="field">Importo (€)<input className="input" inputMode="decimal" value={f.importo} onChange={campo('importo')} /></label>
                <label className="field">Scadenza<input className="input" type="date" value={f.scadenza} onChange={campo('scadenza')} /></label>
              </div>
              {!isProv(f.voce || '') && (
                <div className="grid2" style={{ alignItems: 'end' }}>
                  <label className="field">di cui rimborso spese (€)<input className="input" inputMode="decimal" value={rimborsoTesto} onChange={cambiaRimborso} /></label>
                  <span className="note" style={{ paddingBottom: 10 }}>{importo > 0 && rimborso >= 0 && rimborso <= importo ? (rimborso === 0 ? 'Tutto utile' : rimborso === importo ? 'Tutto rimborso, nessun utile' : `Utile ${fmtE(importo - rimborso)}`) : '0 = tutto utile'}</span>
                </div>
              )}
              {modal.kind === 'modificaVoce' && usaFatture && voce?.fattura && (
                <div className="grid2">
                  <label className="field">Numero fattura<input className="input" value={f.n} onChange={campo('n')} /></label>
                  <label className="field">Data fattura<input className="input" type="date" value={f.data} onChange={campo('data')} /></label>
                </div>
              )}
              {modal.kind === 'modificaVoce' && voce?.incasso && (
                <div className="grid2">
                  <label className="field">{usaFatture ? 'Data incasso' : 'Pagata il'}<input className="input" type="date" value={f.incasso} onChange={campo('incasso')} /></label>
                  {campoModalita}
                </div>
              )}
              {modal.kind === 'modificaVoce' && usaFatture && voce?.fattura && <span className="small muted">La voce risulta già fatturata: verificare che l'importo corrisponda alla fattura emessa.</span>}
            </>
          )}
          {modal.kind === 'modificaParte' && parte && (
            <>
              <label className="field">{parte.ruolo}<NomeSuggerito data={data} autoFocus value={f.nome ?? ''} onChange={v => setModal({ ...modal, f: { ...f, nome: v }, err: '' })} onScegli={p => setModal({ ...modal, f: { ...f, nome: p.nome }, err: '' })} placeholder="Nome e cognome" /></label>
              <div className="grid-np">
                <label className="field">Provvigione concordata (€)<input className="input" inputMode="decimal" value={f.prov} onChange={campo('prov')} /></label>
                <label className="field">% (facoltativa)<input className="input" inputMode="decimal" value={f.perc} onChange={campo('perc')} placeholder="es. 3" /></label>
              </div>
              <span className="small muted">La provvigione concordata serve per il controllo delle rate: le voci già registrate non vengono modificate. Indicare 0 se questa parte non paga provvigione.</span>
            </>
          )}
          {modal.kind === 'aggiungiParte' && pratica && (
            <>
              <div className="grid-np">
                <label className="field">{f.ruolo}<NomeSuggerito data={data} autoFocus value={f.nome ?? ''} onChange={v => setModal({ ...modal, f: { ...f, nome: v }, err: '' })} onScegli={p => setModal({ ...modal, f: { ...f, nome: p.nome }, err: '' })} placeholder="Nome e cognome" /></label>
                <label className="field">Provvigione (€)<input className="input" inputMode="decimal" value={f.prov} onChange={campo('prov')} placeholder="0 se non paga" /></label>
              </div>
              <label className="field">Scadenza della rata<input className="input" type="date" value={f.scadenza} onChange={campo('scadenza')} /></label>
              <span className="small muted">Se la provvigione è maggiore di zero viene creata una rata unica di pari importo.</span>
            </>
          )}
          {modal.kind === 'eliminaParte' && parte && (
            <span style={{ fontSize: 14 }}>
              {parte.ruolo} {parte.nome} e le sue voci ({parte.rate.length}) verranno eliminati definitivamente dalla pratica.
              {parte.rate.some(r => r.incasso) && ' Attenzione: ci sono pagamenti già registrati, che spariranno anche dai report.'}
            </span>
          )}
          {modal.kind === 'nuova' && (
            <>
              <div className="grid2">
                <label className="field">Tipo
                  <select className="select" value={f.tipo} onChange={e => setModal({ ...modal, f: { ...f, tipo: e.target.value as TipoPratica }, err: '' })}>{TIPI.map(t => <option key={t}>{t}</option>)}</select>
                </label>
                <div className="field">Agente<Cerca ariaLabel="Agente" value={f.agente ?? ''} options={data.config.agenti.map(a => ({ value: a, label: a }))} onChange={sceltaAgente} /></div>
              </div>
              <label className="field">Immobile / oggetto<input className="input" autoFocus value={f.immobile} onChange={campo('immobile')} placeholder="es. Trilocale, Via Cavour — Bra" /></label>
              <div className="grid-np">
                <label className="field">{ruoliNuova[0]}<NomeSuggerito data={data} value={f.nomeA ?? ''} onChange={v => setModal({ ...modal, f: { ...f, nomeA: v }, err: '' })} onScegli={p => setModal({ ...modal, f: { ...f, nomeA: p.nome }, err: '' })} placeholder="Nome e cognome" /></label>
                <label className="field">Provvigione (€)<input className="input" inputMode="decimal" value={f.provA} onChange={campo('provA')} /></label>
              </div>
              {ruoliNuova[1] && (
                <div className="grid-np">
                  <label className="field">{ruoliNuova[1]}<NomeSuggerito data={data} value={f.nomeB ?? ''} onChange={v => setModal({ ...modal, f: { ...f, nomeB: v }, err: '' })} onScegli={p => setModal({ ...modal, f: { ...f, nomeB: p.nome }, err: '' })} placeholder="Nome e cognome (facoltativo)" /></label>
                  <label className="field">Provvigione (€)<input className="input" inputMode="decimal" value={f.provB} onChange={campo('provB')} placeholder="0 se non paga" /></label>
                </div>
              )}
              <label className="field">Scadenza prima rata<input className="input" type="date" value={f.scadenza} onChange={campo('scadenza')} /></label>
              <span className="small muted">
                Per ogni parte che paga viene creata una rata unica pari alla provvigione; potrà suddividerla in seguito dal dettaglio pratica.
                {ruoliNuova[1] && ` Se paga solo il ${ruoliNuova[0].toLowerCase()}, lasciare vuoto il ${ruoliNuova[1].toLowerCase()} oppure indicarne il nome con provvigione 0.`}
              </span>
            </>
          )}
          {modal.kind === 'conferma' && <span style={{ fontSize: 14 }}>{f.testo}</span>}
          {modal.kind === 'stampa' && locStampa && modal.pid && (() => {
            const id = modal.pid;
            return (
              <div className="stampa-menu">
                {REPORT_LOCAZIONI.map(([modo, label, descr]) => (
                  <button key={modo} onClick={() => {
                    chiudi();
                    ctx.loc.stampa(locStampa, id, modo);
                  }}>
                    <span style={{ fontSize: 15, fontWeight: 500 }}>{label}</span>
                    <span className="note">{descr}</span>
                  </button>
                ))}
                {notaStampa}
              </div>
            );
          })()}
          {modal.kind === 'stampa' && !locStampa && (
            <div className="stampa-menu">
              {REPORT_PROGETTI.filter(r => !r[3] || progetto).map(([tipo, label, descr]) => (
                <button key={tipo} onClick={() => {
                  chiudi();
                  ctx.progetti.stampa(tipo, progetto?.id);
                }}>
                  <span style={{ fontSize: 15, fontWeight: 500 }}>{label}</span>
                  <span className="note">{descr}</span>
                </button>
              ))}
              {notaStampa}
            </div>
          )}
          {modal.kind === 'eliminaVoce' && voce && <span style={{ fontSize: 14 }}>La voce verrà rimossa definitivamente dalla pratica.</span>}
          {modal.kind === 'eliminaPratica' && pratica && <span style={{ fontSize: 14 }}>La pratica e tutte le sue voci ({pratica.parti.reduce((t, pt) => t + pt.rate.length, 0)}) verranno eliminate definitivamente. Le attività dello scadenziario collegate restano, senza pratica. Il backup giornaliero conserva comunque lo stato all'ultimo avvio.</span>}
          {modal.err && <span className="err">{modal.err}</span>}
        </div>
        <div className="modal-foot">
          {modal.kind === 'modificaParte' && pratica && parte && pratica.parti.length > 1 && <button className="link muted" style={{ marginRight: 'auto' }} onClick={() => setModal({ kind: 'eliminaParte', pid: modal.pid, pi: modal.pi })}>Elimina {parte.ruolo.toLowerCase()}</button>}
          {modal.kind === 'modificaVoce' && voce && !(usaFatture ? voce.fattura : voce.incasso) && <button className="link muted" style={{ marginRight: 'auto' }} onClick={() => setModal({ kind: 'eliminaVoce', pid: modal.pid, pi: modal.pi, rid: modal.rid })}>Rimuovi voce</button>}
          {modal.kind !== 'stampa' && <button className="btn btn-secondary" onClick={chiudi}>Annulla</button>}
          <button className={`btn ${pericolo ? 'btn-danger' : 'btn-primary'}`} style={{ padding: '0 18px' }} onClick={conferma}>{ok}</button>
        </div>
      </div>
    </div>
  );
}
