// Aggiornamenti: controlla l'ultima versione pubblicata su GitHub, scarica l'installer e lo avvia.
// Le funzioni pure (confronto versioni, scelta del file) sono separate per poterle verificare nei test.

export const REPO = 'andreabadellino/conti-gestionale';
export const URL_ULTIMA = `https://api.github.com/repos/${REPO}/releases/latest`;

/** Nuova versione disponibile. */
export interface Aggiornamento {
  versione: string;
  /** Note della versione (testo markdown della release). */
  note: string;
  data: string;
  /** Pagina della release. */
  pagina: string;
  file: { nome: string; url: string; dimensione: number; sha256: string };
}

/** Confronta due versioni "x.y.z" (anche con "v" davanti): >0 se a è più recente di b. */
export function confrontaVersioni(a: string, b: string): number {
  const n = (v: string) => v.trim().replace(/^v/i, '').split(/[.-]/).slice(0, 3).map(x => parseInt(x, 10) || 0);
  const x = n(a);
  const y = n(b);
  for (let i = 0; i < 3; i++) {
    if ((x[i] || 0) !== (y[i] || 0))
      return (x[i] || 0) - (y[i] || 0);
  }
  return 0;
}

interface ReleaseGitHub {
  tag_name?: string;
  body?: string | null;
  published_at?: string;
  html_url?: string;
  draft?: boolean;
  prerelease?: boolean;
  assets?: { name?: string; browser_download_url?: string; size?: number; digest?: string | null }[];
}

/** Indirizzi da cui si accetta di scaricare l'installer. */
export function urlAffidabile(u: string) {
  return u.startsWith(`https://github.com/${REPO}/releases/download/`);
}

/** Legge la risposta di GitHub: restituisce l'aggiornamento se è più recente della versione in uso. */
export function leggiRelease(r: ReleaseGitHub, versioneAttuale: string): Aggiornamento | null {
  if (!r || r.draft || r.prerelease || !r.tag_name)
    return null;
  if (confrontaVersioni(r.tag_name, versioneAttuale) <= 0)
    return null;
  const versione = r.tag_name.replace(/^v/i, '');
  const asset = (r.assets || []).find(a => /^CONTI-Gestionale-Setup-.*\.exe$/i.test(a.name || '') && urlAffidabile(a.browser_download_url || ''));
  if (!asset)
    return null;
  const sha = /^sha256:([0-9a-f]{64})$/i.exec(asset.digest || '');
  return {
    versione,
    note: (r.body || '').trim(),
    data: (r.published_at || '').slice(0, 10),
    pagina: r.html_url || `https://github.com/${REPO}/releases`,
    file: { nome: asset.name as string, url: asset.browser_download_url as string, dimensione: asset.size || 0, sha256: sha ? sha[1].toLowerCase() : '' },
  };
}
