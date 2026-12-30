import { useEffect, useState } from "react";
import { Store } from "lucide-react";
import { adminApi, branchApi, decodeToken, type BranchPublic } from "@/lib/api";
import { cabangDariHost, domainUtama, urlPanelCabang } from "@/lib/alamat";
import { pengelolaSemuaToko } from "@/lib/peran";

/**
 * Penanda toko online yang sedang dikelola panel (toko online per cabang,
 * 26 Des 2026).
 *
 * Toko ditentukan backend dari alamat (superadmin) atau cabang akun (admin),
 * jadi panel tidak punya pemilih tempat di dalam halaman. Yang ada:
 *  - nama toko cabangnya, selalu tampil. Tanpa penanda, mengubah pengaturan
 *    atau voucher di satu cabang terlihat seperti mengubah satu-satunya toko.
 *  - pengelola semua toko (superadmin) bisa pindah cabang. Pindah cabang =
 *    pindah alamat, sama dengan pemilih cabang di kasir.
 *  - admin cabang yang membuka panel di alamat lain dipindahkan ke alamat
 *    cabangnya, supaya logo/nama di panel sama dengan toko yang dikelola.
 */

let cacheToko: { host: string; nama: string; slug: string } | null = null;

export function TokoPanel() {
  const [toko, setToko] = useState(cacheToko?.host === window.location.host ? cacheToko : null);
  const [cabang, setCabang] = useState<BranchPublic[]>([]);
  const role = decodeToken()?.role;
  const bolehPindah = pengelolaSemuaToko(role);

  useEffect(() => {
    if (toko) return;
    adminApi.getSettings()
      .then((st) => {
        const slug = st.branch_slug || "";
        if (!bolehPindah && slug && domainUtama() && cabangDariHost() !== slug) {
          window.location.replace(urlPanelCabang(slug, window.location.pathname + window.location.search));
          return;
        }
        cacheToko = { host: window.location.host, nama: st.branch_name || st.store_name || "", slug };
        setToko(cacheToko);
      })
      .catch(() => { /* penanda saja; halaman tetap jalan */ });
  }, [toko, bolehPindah]);

  useEffect(() => {
    if (!bolehPindah) return;
    branchApi.listPublic()
      .then((list) => setCabang(list.filter((b) => b.type === "online" || b.type === "hybrid")))
      .catch(() => setCabang([]));
  }, [bolehPindah]);

  if (!toko) return null;
  const bisaPilih = bolehPindah && cabang.length > 1 && !!domainUtama();

  return (
    <div className="px-5 py-3 border-b border-cherry-100">
      <p className="text-xs text-ink-500 mb-1">Toko online yang dikelola</p>
      {bisaPilih ? (
        <label className="flex items-center gap-2">
          <Store size={14} className="text-cherry-500 shrink-0" aria-hidden="true" />
          <span className="sr-only">Pilih toko online cabang</span>
          <select
            value={toko.slug}
            onChange={(e) => {
              if (e.target.value && e.target.value !== toko.slug) {
                window.location.href = urlPanelCabang(e.target.value);
              }
            }}
            className="flex-1 min-w-0 h-10 rounded-lg border border-cherry-200 bg-white px-2 text-sm font-bold text-ink-900"
          >
            {cabang.map((b) => (
              <option key={b.id} value={b.slug}>{b.name}</option>
            ))}
          </select>
        </label>
      ) : (
        <p className="flex items-center gap-2 text-sm font-black text-ink-900">
          <Store size={14} className="text-cherry-500 shrink-0" aria-hidden="true" />
          <span className="truncate">{toko.nama}</span>
        </p>
      )}
    </div>
  );
}
