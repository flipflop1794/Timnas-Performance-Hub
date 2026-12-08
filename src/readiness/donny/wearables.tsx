// V1.62 Coach Donny's athlete panel inside the hub. His screen (web/src/PanelAtlet.tsx) and the code behind it
// (dataAtlet.ts, lib/harmonizer.mjs, lib/indeks-esports.mjs with the app settings in lib/parameterApp.ts) run
// unchanged; the hub only supplies the athlete's Whoop records, from its own "whoop" server function (action
// "records": Coach Donny, the Head Coach and admins only), in the shape his own server returns them.
// Garmin is not connected in the hub, so his Garmin rows stay empty. A shadow root keeps his styles and the hub's apart.
import { createRoot } from 'react-dom/client';
import { useMemo } from 'react';
import { susunAtlet } from '../../../vendor/donny-monitoring/web/src/dataAtlet.js';
import { PanelAtlet } from '../../../vendor/donny-monitoring/web/src/PanelAtlet.js';
import { KAMUS, VERSI_KAMUS } from '../../../vendor/donny-monitoring/web/src/lib/harmonizer.mjs';
import { SCOPED } from './mount.js';

export type WhoopRecord = Record<string, unknown> & { type: string };
export type WearView = { key: string; athlete: string; loading: boolean; error: string; records: WhoopRecord[] | null; historyDone: boolean };

const LEVEL: Record<string, string> = {
  setara: 'setara: arti dan cara ukur sama di WHOOP dan Garmin',
  serupa: 'serupa: tujuan sama, rumus vendor berbeda (tidak digabung)',
  satu_sisi: 'satu sisi: hanya ada di satu vendor',
  baru: 'baru: istilah esports usulan Coach Donny (belum tervalidasi)',
  input: 'input: dari log pelatih atau atlet, bukan dari perangkat',
};

/** His dictionary (kamus istilah): every name, unit and definition the panel uses. */
export function Kamus() {
  return (
    <details className="hub-kamus">
      <summary>Kamus istilah WHOOP + Garmin (v{VERSI_KAMUS})</summary>
      <p className="hub-kecil">
        Dari Coach Donny: satu kamus untuk semua angka di panel ini. Tingkat: {Object.values(LEVEL).join(' · ')}.
      </p>
      <div className="hub-tabel">
        <table>
          <thead><tr><th>Kode</th><th>Istilah</th><th>Satuan</th><th>Definisi</th><th>Catatan</th></tr></thead>
          <tbody>
            {KAMUS.map((k) => (
              <tr key={k.kode}>
                <td><b>{k.kode}</b></td>
                <td>{k.nama}<div className="hub-kecil">{k.en} · {k.level.replace('_', ' ')}</div></td>
                <td>{k.unit}</td>
                <td>{k.definisi}</td>
                <td>{k.kaveat}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

function View({ v }: { v: WearView }) {
  const hasil = useMemo(() => (v.records && v.records.length ? susunAtlet({ athleteId: v.key, whoop: v.records, garmin: [] }) : null), [v.records, v.key]);
  let isi;
  if (v.error) isi = <div className="hub-pesan">Data WHOOP tidak bisa dibaca: {v.error}</div>;
  else if (!v.records) isi = <div className="hub-pesan">Memuat data WHOOP {v.athlete}…</div>;
  else if (!hasil || !hasil.hari.length) isi = <div className="hub-pesan">Belum ada data WHOOP untuk {v.athlete}. Data masuk beberapa menit setelah atlet login WHOOP.</div>;
  else isi = <PanelAtlet key={v.key} hasil={hasil} />;
  return (
    <div className="hub-wear">
      {!v.historyDone && v.records && <div className="hub-pesan hub-tunggu">Riwayat 1 tahun masih ditarik dari WHOOP; panel lengkap setelah tarikan berikutnya (paling lama 3 jam).</div>}
      {isi}
      <Kamus />
    </div>
  );
}

// :host: his page colour (dark red, from his :root) stays out; his panel sits on the hub's own card.
const PANEL_FIT = `:host{background:transparent}
.shadow-body{display:block;font-family:"Plus Jakarta Sans",system-ui,sans-serif;color:#fff;background:transparent;min-height:0}
.hub-wear{display:flex;flex-direction:column;gap:12px}
.hub-pesan{padding:14px 16px;border-radius:14px;background:#121014;color:#e6e1e3;font-size:14px;line-height:1.5}
.hub-tunggu{background:#2b1d00;color:#ffe3a3}
.hub-kamus{background:#121014;border-radius:14px;padding:12px 16px;color:#e6e1e3;font-size:13px;line-height:1.45}
.hub-kamus summary{cursor:pointer;font-weight:700;color:#fff;min-height:32px;display:flex;align-items:center}
.hub-kecil{color:#a39ca0;font-size:12px}
.hub-tabel{overflow-x:auto;margin-top:8px}
.hub-tabel table{border-collapse:collapse;width:100%;min-width:640px}
.hub-tabel th,.hub-tabel td{text-align:left;vertical-align:top;padding:6px 8px;border-bottom:1px solid rgba(255,255,255,0.08)}
.hub-tabel th{color:#a39ca0;font-weight:600;font-size:12px}`;

export type WearMount = { node: HTMLElement; show(v: WearView): void; unmount(): void };
/** Made once; the hub moves `node` into the support page on every redraw, so his panel keeps its chosen day. */
export function mountWearPanel(): WearMount {
  const node = document.createElement('div'); node.className = 'donny-host wr-panel-host';
  const shadow = node.attachShadow({ mode: 'open' });
  const style = document.createElement('style'); style.textContent = SCOPED + PANEL_FIT; shadow.appendChild(style);
  const body = document.createElement('div'); body.className = 'shadow-body'; shadow.appendChild(body);
  const root = createRoot(body);
  return { node, show: (v) => root.render(<View v={v} />), unmount: () => root.unmount() };
}
