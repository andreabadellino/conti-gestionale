import { describe, expect, it } from 'vitest';
import { confrontaVersioni, leggiRelease, urlAffidabile } from '../electron/aggiornamenti';

const BASE = 'https://github.com/andreabadellino/conti-gestionale/releases/download';
const release = (tag: string, extra: object = {}) => ({
  tag_name: tag, body: '## Novità\n- Rubrica', published_at: '2026-12-12T10:00:00Z', html_url: `https://github.com/andreabadellino/conti-gestionale/releases/tag/${tag}`,
  assets: [
    { name: `CONTI-Gestionale-Setup-${tag.slice(1)}.zip`, browser_download_url: `${BASE}/${tag}/x.zip`, size: 10 },
    { name: `CONTI-Gestionale-Setup-${tag.slice(1)}.exe`, browser_download_url: `${BASE}/${tag}/CONTI-Gestionale-Setup-${tag.slice(1)}.exe`, size: 1234, digest: `sha256:${'ab'.repeat(32)}` },
  ],
  ...extra,
});

describe('aggiornamenti', () => {
  it('confronta le versioni', () => {
    expect(confrontaVersioni('v2.14.0', '2.13.0')).toBeGreaterThan(0);
    expect(confrontaVersioni('2.13.10', '2.13.9')).toBeGreaterThan(0);
    expect(confrontaVersioni('2.13.0', '2.13.0')).toBe(0);
    expect(confrontaVersioni('2.9.0', '2.13.0')).toBeLessThan(0);
    expect(confrontaVersioni('3', '2.99.99')).toBeGreaterThan(0);
  });

  it('propone solo versioni più recenti con installer', () => {
    const a = leggiRelease(release('v2.14.0'), '2.13.0');
    expect(a).toMatchObject({ versione: '2.14.0', data: '2026-12-12', file: { dimensione: 1234, sha256: 'ab'.repeat(32) } });
    expect(a?.file.nome).toMatch(/\.exe$/);
    expect(leggiRelease(release('v2.14.0'), '2.14.0')).toBeNull();
    expect(leggiRelease(release('v2.12.0'), '2.13.0')).toBeNull();
    expect(leggiRelease(release('v2.15.0', { prerelease: true }), '2.14.0')).toBeNull();
    expect(leggiRelease(release('v2.15.0', { assets: [] }), '2.14.0')).toBeNull();
  });

  it('accetta download solo dal repository del programma', () => {
    expect(urlAffidabile(`${BASE}/v2.14.0/a.exe`)).toBe(true);
    expect(urlAffidabile('https://example.com/CONTI-Gestionale-Setup-9.0.0.exe')).toBe(false);
    const r = release('v2.15.0');
    r.assets[1].browser_download_url = 'https://example.com/CONTI-Gestionale-Setup-2.15.0.exe';
    expect(leggiRelease(r, '2.14.0')).toBeNull();
  });
});
