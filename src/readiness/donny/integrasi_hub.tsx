// V1.62 Stands in for Coach Donny's "Integrasi Device" page (vendor/.../web/src/pages/integrasi.tsx) inside the hub.
// His page talks to the WHOOP and Garmin servers on his own computer and falls back to a WHOOP snapshot kept in his
// repository; neither belongs in the hub's website bundle. The hub connects WHOOP itself (the "whoop" server function)
// and shows his athlete panel on the support page, so this page points there. tools/build.mjs swaps it in when the
// bundle is built; his file is not edited.

export function HalamanIntegrasiDevice() {
  return (
    <>
      <div className="judul">
        <div>
          <h1>Integrasi Device</h1>
          <p>Di Timnas Hub, perangkat atlet dihubungkan dari hub sendiri.</p>
        </div>
      </div>
      <div className="card">
        <p>
          <b>WHOOP:</b> buka <b>Performance → Tim pendukung → Kesiapan pagi · Whoop</b>. Salin link untuk tiap atlet dan
          kirim lewat WhatsApp; atlet login WHOOP sekali, lalu data masuk sendiri ke database hub. Ketuk nama atlet lalu{' '}
          <b>Panel atlet</b> untuk panel lengkap Coach Donny (IKB, IBMS, tidur, aktivitas, kamus istilah).
        </p>
        <p>
          <b>Garmin:</b> belum tersedia di hub. Login Garmin di aplikasi Coach Donny memakai kata sandi atlet lewat jalur
          tidak resmi, jadi tidak dibawa ke hub; hub menunggu akses resmi Garmin (Garmin Connect Developer Program).
        </p>
      </div>
    </>
  );
}

// His about page imports this from the same file; kept so any of his pages that use it still build.
export function AlamatSalin({ label, nilai }: { label: string; nilai: string }) {
  return (
    <p>
      {label}: <code>{nilai}</code>
    </p>
  );
}
