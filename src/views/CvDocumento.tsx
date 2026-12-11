// Stampa unione di una compravendita: documento dai modelli di Impostazioni → Compravendite.
import { useMemo } from 'react';
import type { Ctx } from '../App';
import type { Compravendita, ParteCv } from '../types';
import { CAMPI_CV, etichettaCv, partiCv, valoriUnioneCv } from '../compravendite';
import { DocumentoUnione } from './LocDocumento';

export function CvDocumento({ ctx, c, modelloId }: { ctx: Ctx; c: Compravendita; modelloId?: string }) {
  const { data, today } = ctx;
  const valori = useMemo(() => valoriUnioneCv(c, today, data.fisco), [c, today, data.fisco]);
  return (
    <DocumentoUnione
      ctx={ctx}
      modelli={data.cvCfg.modelli}
      proposto={modelloId}
      valori={valori}
      campi={CAMPI_CV}
      ruoli={['Il Venditore', 'I Venditori', 'L\'Acquirente', 'Gli Acquirenti']}
      parti={[partiCv(c, 'venditore').map((p: ParteCv) => p.nome), partiCv(c, 'acquirente').map((p: ParteCv) => p.nome)]}
      nomeFile={`${c.rif} - ${etichettaCv(c).replace(/[\\/:*?"<>|]/g, '')}`}
      indietro={{ label: `${c.rif} · ${etichettaCv(c)}`, apri: () => ctx.cv.apri(c.id) }}
      senzaModelli="Nessun modello. Crearne uno in Impostazioni → Compravendite."
      notaModelli="i modelli si cambiano in Impostazioni → Compravendite."
      onLog={(testo: string) => ctx.cv.aggiorna(c.id, x => ({ ...x, storico: [...x.storico, { data: today, testo }] }))}
    />
  );
}
