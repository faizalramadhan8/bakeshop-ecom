import { SATU_TOKO_ONLINE } from "@/components/PilihTempat";
// AdminEcomSettings — Sprint 4 Chunk 5 (31 Jul 2026).
// Konfigurasi storefront (min order, WA contact, announcement bar, payment
// toggles, store info). Singleton row di BE (id='default').

import { useEffect, useMemo, useState, useRef } from "react";
import {
  Save, Loader2, Info, MessageCircle, ShoppingCart, Store,
  Megaphone, CreditCard, Mail, AlertCircle, Home, Package, Tag, X, Search,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  adminApi, decodeToken,
  type EcomSettings, type EcomAdminProduct, type EcomCategoryAdmin,
} from "@/lib/api";
import { AdminShell } from "@/components/AdminShell";
import { PALET } from "@/lib/brandTheme";
import { urlUtama } from "@/lib/alamat";

const ECOM_ADMIN_ROLES = ["ecom_admin", "ecom_superadmin", "superadmin"];

export function AdminEcomSettings() {
  useEffect(() => {
    const claims = decodeToken();
    if (!claims || !ECOM_ADMIN_ROLES.includes(claims.role || "")) {
      window.location.href = urlUtama("/masuk");
    }
  }, []);

  const [data, setData] = useState<EcomSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  // Toko yang sedang diatur. Tiap tempat punya nama, logo, warna, nomor WA,
  // dan ALAMAT JEMPUT sendiri — satu alamat untuk dua toko berarti ongkir
  // salah satunya dihitung dari titik yang keliru, diam-diam.
  const [tempat, setTempat] = useState<"home" | "store">("store");

  // Sprint 5 Chunk 7 — lookup untuk Homepage CMS section (pinned products + featured cats).
  const [products, setProducts] = useState<EcomAdminProduct[]>([]);
  const [categories, setCategories] = useState<EcomCategoryAdmin[]>([]);

  // Nomor permintaan terakhir. Pindah tab cepat (Rumah → Bekasi) bisa
  // membuat jawaban tab lama datang BELAKANGAN dan menimpa form tab baru;
  // menekan Simpan lalu menulis pengaturan Rumah ke baris Bekasi.
  const nomorMuat = useRef(0);
  useEffect(() => {
    const nomor = ++nomorMuat.current;
    setLoading(true);
    setDirty(false);
    adminApi.getSettings(tempat)
      .then((s) => { if (nomor === nomorMuat.current) setData(s); })
      .catch((err) => { if (nomor === nomorMuat.current) toast.error(err instanceof Error ? err.message : "Gagal load"); })
      .finally(() => { if (nomor === nomorMuat.current) setLoading(false); });
  }, [tempat]);

  // Pindah tab membuang isian yang belum disimpan, jadi tanya dulu.
  const gantiTempat = (t: "home" | "store") => {
    if (t === tempat) return;
    if (dirty && !window.confirm("Perubahan di tab ini belum disimpan. Pindah tab dan buang perubahannya?")) return;
    setTempat(t);
  };

  useEffect(() => {
    // Lookup untuk Homepage section — tidak bergantung tempat.
    adminApi.listProducts({ limit: 200 })
      .then((res) => setProducts(res.items || []))
      .catch(() => {}); // silent — Homepage CMS tetap works dengan input teks manual
    adminApi.listCategories()
      .then((rows) => setCategories(rows || []))
      .catch(() => {});
  }, []);

  // Functional updater, BUKAN `{ ...data, ... }`.
  //
  // Bug 12 Okt 2026: Titik Lokasi tersimpan lalu hilang setelah refresh.
  // Penyebabnya di sini — memanggil patch dua kali berturut-turut dalam satu
  // penanganan kejadian (latitude lalu longitude) membuat panggilan kedua
  // memakai `data` yang masih versi lama dari closure, sehingga perubahan
  // pertama tertimpa. Yang tersimpan cuma longitude; latitude hilang diam-diam,
  // dan tanpa keduanya kurir instan tidak pernah muncul.
  //
  // Jebakan ini berlaku untuk SEMUA isian, bukan cuma koordinat — siapa pun
  // yang nanti mengubah dua field sekaligus akan kena hal yang sama.
  const patch = <K extends keyof EcomSettings>(k: K, v: EcomSettings[K]) => {
    setData((prev) => (prev ? { ...prev, [k]: v } : prev));
    setDirty(true);
  };

  const save = async () => {
    if (!data) return;
    // Validate WA number kalau ada — normalize supaya konsisten E.164 Indonesia.
    if (data.wa_contact_number) {
      const digits = data.wa_contact_number.replace(/\D/g, "");
      if (digits.length < 9) {
        toast.error("Nomor WA tidak valid (min 9 digit)");
        return;
      }
    }
    if (data.announcement_bar_enabled && !(data.announcement_bar_text || "").trim()) {
      toast.error("Teks announcement bar wajib diisi kalau di-enable");
      return;
    }
    setSaving(true);
    const nomor = nomorMuat.current;
    try {
      const resp = await adminApi.updateSettings(data, tempat);
      // Tab sudah berganti selagi menyimpan: jangan timpa form tab baru
      // dengan jawaban tab lama (Simpan berikutnya akan menulis baris salah).
      if (nomor !== nomorMuat.current) { toast.success("Pengaturan tersimpan"); return; }
      setData(resp);
      setDirty(false);
      toast.success("Pengaturan tersimpan");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal simpan");
    } finally {
      setSaving(false);
    }
  };

  if (loading || !data) {
    return (
      <AdminShell title="Pengaturan Storefront">
        <div className="py-16 text-center text-ink-500 text-sm">
          <Loader2 size={20} className="animate-spin mx-auto mb-2" />
          Memuat pengaturan…
        </div>
      </AdminShell>
    );
  }

  return (
    <AdminShell
      title="Pengaturan Storefront"
      subtitle="Konfigurasi min order, kontak WA, banner, dan metode pembayaran."
      headerRight={
        <button
          type="button"
          onClick={save}
          disabled={saving || !dirty}
          className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl text-sm font-black text-white bg-gradient-to-r from-cherry-500 to-cherry-600 hover:from-cherry-600 hover:to-cherry-700 shadow disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {saving ? <><Loader2 size={14} className="animate-spin" />Menyimpan…</> : <><Save size={14} />Simpan</>}
        </button>
      }
    >
      <div className="max-w-3xl flex flex-col gap-4 pb-8">
        {/* Pemilih toko — selalu tampil. Tanpa penandanya, mengubah nama toko
            di layar yang sama terlihat seperti mengubah satu-satunya toko,
            padahal yang berubah cuma salah satu. */}
        <div className="flex flex-wrap items-center gap-2">
          {!SATU_TOKO_ONLINE && <PilihTempatToko value={tempat} onChange={gantiTempat} />}
          <span className="text-xs text-ink-500">
            Pengaturan di bawah berlaku untuk toko yang dipilih saja.
          </span>
        </div>

        {/* Alamat jemput kosong = ongkir dihitung dari alamat cadangan di
            server, yang isinya alamat toko satunya. Salah tanpa pesan salah —
            jadi diperingatkan di sini, bukan dibiarkan ketahuan dari tarif
            yang ganjil. */}
        {(!(data.store_pickup_address || "").trim() || !(data.store_pickup_area_id || "").trim()) && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-start gap-2 text-xs text-amber-900">
            <AlertCircle size={14} className="shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              <b>Alamat jemput toko ini belum lengkap.</b> Selama Alamat Pickup dan
              Biteship Area ID kosong, ongkir tidak bisa dihitung dan customer
              tidak bisa memilih kurir. Isi di bagian Info Toko di bawah, plus
              Titik Lokasi supaya Gojek dan Grab ikut muncul.
            </span>
          </div>
        )}

        {/* Saklar tayang. Ditaruh di atas semuanya karena ini yang paling
            menentukan: selama mati, produk toko ini tidak muncul di mana pun
            di storefront — tidak di beranda, tidak di pencarian, tidak lewat
            tautan langsung, dan tidak bisa masuk keranjang. */}
        <div className={`rounded-xl border p-3 flex items-start gap-3 ${
          data.storefront_enabled ? "border-emerald-200 bg-emerald-50" : "border-cherry-200 bg-white"
        }`}>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-black text-ink-900">
              {data.storefront_enabled ? "Tayang di storefront" : "Belum tayang di storefront"}
            </p>
            <p className="text-xs text-ink-500 mt-0.5 leading-relaxed">
              {data.storefront_enabled
                ? "Produk toko ini muncul di beranda dan bisa dibeli customer."
                : "Produk toko ini tidak muncul di storefront sama sekali. Nyalakan setelah alamat jemputnya terisi — ongkir dihitung dari sana."}
            </p>
          </div>
          <span className={`shrink-0 self-center text-xs font-black ${data.storefront_enabled ? "text-emerald-700" : "text-ink-500"}`} aria-hidden="true">
            {data.storefront_enabled ? "Tayang" : "Mati"}
          </span>
          <button
            type="button"
            role="switch"
            aria-label="Tayangkan toko ini di storefront"
            aria-checked={!!data.storefront_enabled}
            onClick={() => {
              const nyala = !data.storefront_enabled;
              // Menyalakan tanpa alamat jemput = ongkir dihitung dari alamat
              // toko satunya, tanpa pesan salah. Ditolak di sini, bukan
              // dibiarkan ketahuan dari tarif yang ganjil berminggu-minggu.
              if (nyala && !(data.store_pickup_address || "").trim()) {
                toast.error("Isi Alamat Pickup dulu — ongkir dihitung dari sana.");
                return;
              }
              // Tanpa Area ID backend menolak menghitung ongkir (tidak lagi
              // memakai tarif cadangan), jadi toko yang tayang tanpa area
              // tidak bisa menerima pesanan kirim sama sekali.
              if (nyala && !(data.store_pickup_area_id || "").trim()) {
                toast.error("Isi Biteship Area ID dulu — tanpa itu ongkir tidak bisa dihitung.");
                return;
              }
              patch("storefront_enabled", nyala);
            }}
            className={`relative shrink-0 w-12 h-7 rounded-full transition-colors ${
              data.storefront_enabled ? "bg-emerald-500" : "bg-ink-300"
            }`}
          >
            <span
              className={`absolute top-1 w-5 h-5 rounded-full bg-white shadow transition-all ${
                data.storefront_enabled ? "left-6" : "left-1"
              }`}
            />
          </button>
        </div>

        {dirty && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-start gap-2 text-xs text-amber-800">
            <AlertCircle size={14} className="shrink-0 mt-0.5" aria-hidden="true" />
            <span>Ada perubahan yang belum disimpan. Klik <b>Simpan</b> di kanan atas.</span>
          </div>
        )}

        {/* Section: Store Info */}
        <Section icon={<Store size={16} />} title="Info Toko" desc="Muncul di email order + slip pengiriman.">
          <Field label="Nama Toko" required>
            <input
              type="text"
              value={data.store_name}
              onChange={(e) => patch("store_name", e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-cherry-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-cherry-500/30"
            />
          </Field>
          {/* Logo. Disimpan sebagai URL hasil upload, bukan berkas di kode —
              Bu Santi minta logonya bisa diganti sendiri tanpa deploy. */}
          <Field label="Logo Toko" hint="Tampil di bagian atas storefront. Kosongkan untuk memakai logo bawaan.">
            <LogoUploader
              nilai={data.store_logo || null}
              onGanti={(url) => patch("store_logo", url)}
            />
          </Field>
          {(
            <>
          {/* Warna merek. Pilihan terbatas, bukan pemilih warna bebas: tiap
              palet butuh dua belas nada yang serasi, dan satu warna bebas
              akan menghasilkan kombinasi yang kontrasnya gagal dan
              tulisannya tidak terbaca. */}
          <Field label="Warna Toko" hint="Warna toko online yang dipilih di atas, di alamat cabangnya sendiri.">
            <div className="flex flex-wrap gap-2">
              {PALET.map((p) => {
                const dipilih = (data.brand_color || "") === p.v;
                return (
                  <button
                    key={p.v || "bawaan"}
                    type="button"
                    onClick={() => patch("brand_color", p.v)}
                    aria-pressed={dipilih}
                    className={`inline-flex items-center gap-2 min-h-11 px-4 rounded-xl border text-sm font-bold transition-colors ${
                      dipilih ? "border-ink-900 text-ink-900" : "border-cherry-200 text-ink-500"
                    }`}
                  >
                    <span
                      className="w-4 h-4 rounded-full shrink-0 border border-black/10"
                      style={{ background: p.contoh }}
                      aria-hidden="true"
                    />
                    {p.label}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-ink-500 mt-2 leading-relaxed">
              Warnanya baru berubah setelah ditekan <b>Simpan</b>. Pengunjung yang
              sedang membuka toko melihatnya paling lama lima menit kemudian.
            </p>
          </Field>
          <Field label="Email Toko" hint="Untuk reply-to email order confirmation.">
            <input
              type="email"
              value={data.store_email || ""}
              onChange={(e) => patch("store_email", e.target.value)}
              placeholder="cs@tbksanti.id"
              className="w-full h-11 px-3 rounded-xl border border-cherry-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-cherry-500/30"
            />
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Alamat Pickup" hint="Kurir jemput di sini.">
              <textarea
                value={data.store_pickup_address || ""}
                onChange={(e) => patch("store_pickup_address", e.target.value)}
                rows={3}
                placeholder="Jl. Contoh No. 123, Kel. …"
                className="w-full px-3 py-2 rounded-xl border border-cherry-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-cherry-500/30 resize-none"
              />
            </Field>
            <div className="flex flex-col gap-3">
              <Field label="No HP Pickup">
                <input
                  type="tel"
                  value={data.store_pickup_phone || ""}
                  onChange={(e) => patch("store_pickup_phone", e.target.value)}
                  placeholder="0812…"
                  className="w-full h-11 px-3 rounded-xl border border-cherry-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-cherry-500/30"
                />
              </Field>
              <Field label="Biteship Area ID" hint="ID area toko untuk hitung ongkir kurir.">
                <input
                  type="text"
                  value={data.store_pickup_area_id || ""}
                  onChange={(e) => patch("store_pickup_area_id", e.target.value)}
                  placeholder="IDNP6IDNC115IDND2222"
                  className="w-full h-11 px-3 rounded-xl border border-cherry-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-cherry-500/30 font-mono"
                />
              </Field>
              <Field
                label="Titik Lokasi (untuk Gojek / Grab)"
                hint="Tempel link Google Maps atau koordinat. Tanpa ini, Gojek dan Grab tidak akan muncul di pilihan ongkir."
              >
                <TitikLokasi
                  lat={data.store_pickup_latitude ?? null}
                  lng={data.store_pickup_longitude ?? null}
                  onChange={(lat, lng) => {
                    patch("store_pickup_latitude", lat);
                    patch("store_pickup_longitude", lng);
                  }}
                />
              </Field>
            </div>
          </div>
            </>
          )}
        </Section>

        {/* Section: Checkout Rules */}
        <Section icon={<ShoppingCart size={16} />} title="Aturan Checkout" desc="Batasan minimum order untuk customer.">
          <Field label="Minimum Order (Rp)" hint="Checkout ditolak kalau subtotal < ini. 0 = tidak ada minimum.">
            <input
              type="number"
              inputMode="numeric"
              value={data.min_order_amount || 0}
              onChange={(e) => patch("min_order_amount", Number(e.target.value) || 0)}
              min={0}
              step={10000}
              className="w-full h-11 px-3 rounded-xl border border-cherry-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-cherry-500/30 tabular-nums"
            />
          </Field>
        </Section>

        {/* Section: WhatsApp Contact */}
        {/* Bagian di bawah berlaku untuk SELURUH storefront, bukan per toko:
            nomor WA mengambang, banner, tampilan beranda, dan mode pembayaran
            cuma ada satu untuk situs ini — dan rekening penampungnya pun satu
            (keputusan 30 Okt 2026). Disembunyikan saat mengatur Toko Bekasi,
            bukan ditampilkan sebagai isian yang tersimpan tapi tidak pernah
            dibaca; isian semacam itu lebih berbahaya daripada fitur yang
            belum ada, karena terlihat sudah beres. */}
        {/* Sejak Tahap 3 (5 Des 2026) tiap toko online punya alamatnya
            sendiri, jadi WA, banner, tampilan beranda, warna, dan metode
            pembayaran ikut per toko — dibaca dari baris pengaturan toko yang
            alamatnya dibuka customer. */}
        {(
          <>
        <Section icon={<MessageCircle size={16} />} title="Kontak WhatsApp" desc="Nomor untuk floating button WA di storefront.">
          <Field label="Nomor WhatsApp" hint="Format Indonesia (08xxx atau 628xxx). Diconvert otomatis ke wa.me link.">
            <input
              type="tel"
              value={data.wa_contact_number}
              onChange={(e) => patch("wa_contact_number", e.target.value)}
              placeholder="6281574273040"
              className="w-full h-11 px-3 rounded-xl border border-cherry-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-cherry-500/30 tabular-nums"
            />
          </Field>
          <Field label="Teks default pesan" hint="Auto-fill kalau customer klik floating WA button.">
            <textarea
              value={data.wa_pretext || ""}
              onChange={(e) => patch("wa_pretext", e.target.value)}
              rows={2}
              maxLength={200}
              placeholder="Halo Bu Santi, saya customer TBK Santi. Mau tanya..."
              className="w-full px-3 py-2 rounded-xl border border-cherry-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-cherry-500/30 resize-none"
            />
          </Field>
        </Section>

        {/* Section: Homepage CMS — Sprint 5 Chunk 7 */}
        <Section
          icon={<Home size={16} />}
          title="Tampilan Homepage"
          desc="Edit hero banner + curate produk pilihan yang tampil di halaman utama storefront."
        >
          <Field label="Kicker (label kecil di atas judul)" hint="Contoh: 'Promo Bulan Ini', 'Spesial Ramadan'. Kosongkan → default 'Promo Bulan Ini'.">
            <input
              type="text"
              value={data.hero_kicker || ""}
              onChange={(e) => patch("hero_kicker", e.target.value)}
              maxLength={80}
              placeholder="Promo Bulan Ini"
              className="w-full h-11 px-3 rounded-xl border border-cherry-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-cherry-500/30"
            />
          </Field>
          <Field label="Judul Hero" hint="Pakai enter untuk baris baru. Kosongkan → default 'Bahan Kue Lengkap / Kirim Seluruh Indonesia'.">
            <textarea
              value={data.hero_title || ""}
              onChange={(e) => patch("hero_title", e.target.value)}
              rows={2}
              maxLength={200}
              placeholder={"Bahan Kue Lengkap\nKirim Seluruh Indonesia"}
              className="w-full px-3 py-2 rounded-xl border border-cherry-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-cherry-500/30 resize-none"
            />
          </Field>
          <Field label="Subtitle Hero">
            <input
              type="text"
              value={data.hero_subtitle || ""}
              onChange={(e) => patch("hero_subtitle", e.target.value)}
              maxLength={300}
              placeholder="Belanja mudah, harga grosir, stok fresh."
              className="w-full h-11 px-3 rounded-xl border border-cherry-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-cherry-500/30"
            />
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Label CTA">
              <input
                type="text"
                value={data.hero_cta_label || ""}
                onChange={(e) => patch("hero_cta_label", e.target.value)}
                maxLength={50}
                placeholder="Mulai Belanja"
                className="w-full h-11 px-3 rounded-xl border border-cherry-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-cherry-500/30"
              />
            </Field>
            <Field label="URL CTA">
              <input
                type="text"
                value={data.hero_cta_url || ""}
                onChange={(e) => patch("hero_cta_url", e.target.value)}
                maxLength={200}
                placeholder="/kategori"
                className="w-full h-11 px-3 rounded-xl border border-cherry-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-cherry-500/30 font-mono"
              />
            </Field>
          </div>

          {/* Pinned products — daftar produk di panel ini hanya katalog
              rumah, jadi untuk tab Bekasi pemilihnya disembunyikan:
              memilih produk rumah untuk beranda Bekasi tidak akan pernah
              tampil (katalog Bekasi disaring per toko). */}
          {(
          <div className="pt-2 border-t border-cherry-100">
            <MultiSelectChips
              icon={<Package size={13} />}
              label="Produk Pilihan (max 12)"
              hint="Kalau ada, akan gantikan section 'Terbaru' otomatis. Kosongkan → auto tampilkan 8 produk terbaru."
              selectedIDs={data.pinned_product_ids || []}
              options={products.map((p) => ({ id: p.id, label: p.name, sub: p.sku }))}
              onChange={(ids) => patch("pinned_product_ids", ids.slice(0, 12) as any)}
              searchPlaceholder="Cari nama produk atau SKU…"
              disabled={saving}
              max={12}
            />
          </div>
          )}

          {/* Featured categories */}
          <div className="pt-2 border-t border-cherry-100">
            <MultiSelectChips
              icon={<Tag size={13} />}
              label="Kategori Unggulan (max 12)"
              hint="Urutan sesuai pilihan. Kosongkan → tampilkan semua kategori aktif (behavior lama)."
              selectedIDs={data.featured_category_ids || []}
              options={categories.map((c) => ({ id: c.id, label: c.name_id || c.name, sub: `${c.product_count} produk` }))}
              onChange={(ids) => patch("featured_category_ids", ids.slice(0, 12) as any)}
              searchPlaceholder="Cari kategori…"
              disabled={saving}
              max={12}
            />
          </div>
        </Section>

        {/* Section: Announcement Bar */}
        <Section icon={<Megaphone size={16} />} title="Announcement Bar" desc="Banner sticky di atas storefront (mis. flash sale, gratis ongkir).">
          <label className="flex items-start gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={data.announcement_bar_enabled}
              onChange={(e) => patch("announcement_bar_enabled", e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-cherry-500"
            />
            <div>
              <p className="text-sm font-black text-ink-900">Aktifkan announcement bar</p>
              <p className="text-xs text-ink-500">Muncul di semua halaman customer, di atas header.</p>
            </div>
          </label>
          {data.announcement_bar_enabled && (
            <div className="pl-6 flex flex-col gap-3 border-l-2 border-cherry-200 mt-2">
              <Field label="Teks banner" required>
                <input
                  type="text"
                  value={data.announcement_bar_text || ""}
                  onChange={(e) => patch("announcement_bar_text", e.target.value)}
                  maxLength={200}
                  placeholder="Gratis ongkir untuk pembelian di atas Rp 200.000!"
                  className="w-full h-11 px-3 rounded-xl border border-cherry-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-cherry-500/30"
                />
              </Field>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label="Label CTA (opsional)">
                  <input
                    type="text"
                    value={data.announcement_bar_cta_label || ""}
                    onChange={(e) => patch("announcement_bar_cta_label", e.target.value)}
                    maxLength={50}
                    placeholder="Lihat produk"
                    className="w-full h-11 px-3 rounded-xl border border-cherry-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-cherry-500/30"
                  />
                </Field>
                <Field label="URL CTA (opsional)">
                  <input
                    type="text"
                    value={data.announcement_bar_cta_url || ""}
                    onChange={(e) => patch("announcement_bar_cta_url", e.target.value)}
                    placeholder="/kategori/tepung"
                    className="w-full h-11 px-3 rounded-xl border border-cherry-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-cherry-500/30 font-mono"
                  />
                </Field>
              </div>
            </div>
          )}
        </Section>

        {/* Section: Payment Methods */}
        <Section icon={<CreditCard size={16} />} title="Metode Pembayaran" desc="Toggle channel yang tersedia untuk customer di checkout.">
          <ToggleRow
            label="Payment Gateway Midtrans"
            desc="Customer memilih VA, QRIS, e-wallet, atau kartu di halaman Midtrans."
            checked={data.payment_pg_enabled}
            onChange={(v) => patch("payment_pg_enabled", v)}
          />
          <ToggleRow
            label="Transfer Manual"
            desc="Customer transfer ke rekening + upload bukti."
            checked={data.payment_manual_enabled}
            onChange={(v) => patch("payment_manual_enabled", v)}
          />
          {!data.payment_pg_enabled && !data.payment_manual_enabled && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-2.5 text-xs text-red-700 flex items-start gap-2">
              <AlertCircle size={12} className="shrink-0 mt-0.5" aria-hidden="true" />
              Minimal salah satu metode pembayaran harus aktif, kalau tidak customer tidak bisa checkout.
            </div>
          )}
        </Section>

        {/* Section: Notification */}
          </>
        )}

        <Section icon={<Mail size={16} />} title="Notifikasi" desc="Toggle email + push saat status order berubah.">
          <ToggleRow
            label="Email Konfirmasi Order"
            desc="Kirim email ke customer setelah order sukses + saat status berubah (paid/shipped/delivered)."
            checked={data.notif_order_email_enabled}
            onChange={(v) => patch("notif_order_email_enabled", v)}
          />
        </Section>

        {/* Bottom save (mobile — supaya tidak perlu scroll ke atas) */}
        <div className="sm:hidden mt-2">
          <button
            type="button"
            onClick={save}
            disabled={saving || !dirty}
            className="w-full h-12 rounded-xl text-sm font-black text-white bg-gradient-to-r from-cherry-500 to-cherry-600 hover:from-cherry-600 hover:to-cherry-700 shadow disabled:opacity-40 flex items-center justify-center gap-2"
          >
            {saving ? <><Loader2 size={14} className="animate-spin" />Menyimpan…</> : <><Save size={14} />Simpan</>}
          </button>
        </div>

        {/* Info footer */}
        <div className="mt-2 bg-cherry-50/60 border border-cherry-100 rounded-xl p-3 text-xs text-ink-700 flex items-start gap-2">
          <Info size={12} className="shrink-0 mt-0.5 text-cherry-500" aria-hidden="true" />
          <div>
            <b>Catatan:</b> perubahan langsung berlaku untuk semua customer setelah Simpan.
            Kalau ada masalah, contact developer via WhatsApp.
          </div>
        </div>
      </div>
    </AdminShell>
  );
}

// ─── Sub-components ──────────────────────────────────────────────────

// TitikLokasi — satu kotak isian yang menerima link Google Maps ATAU koordinat.
//
// Dua kotak angka mentah (lat & lng) adalah cara paling cepat salah: Bu Santi
// harus tahu mana yang lintang dan mana yang bujur, dan tertukar berarti titik
// jemputnya mendarat di benua lain tanpa pesan salah apa pun. Menempel link
// peta adalah yang benar-benar dia lakukan sehari-hari.
//
// Diterima: "-6.445156, 106.856954" dan URL Google Maps yang memuat
// "@lat,lng" atau "?q=lat,lng". Link pendek (maps.app.goo.gl) TIDAK memuat
// koordinat, jadi ditolak dengan petunjuk cara mendapatkan yang panjang.
function TitikLokasi({
  lat, lng, onChange,
}: {
  lat: number | null;
  lng: number | null;
  onChange: (lat: number | null, lng: number | null) => void;
}) {
  const [teks, setTeks] = useState("");
  const [error, setError] = useState<string | null>(null);
  // Sebelum diketik, kotak ini mengikuti nilai yang tersimpan. Tanpa ini
  // isinya selalu kosong setelah refresh — pengaturan termuat belakangan
  // (asinkron), jadi saat komponen pertama dipasang lat/lng masih kosong,
  // dan tidak ada yang mengisinya lagi setelah data datang.
  const [disentuh, setDisentuh] = useState(false);
  const terisi = typeof lat === "number" && typeof lng === "number";

  useEffect(() => {
    if (!disentuh && terisi) setTeks(`${lat}, ${lng}`);
  }, [lat, lng, terisi, disentuh]);

  const baca = (nilai: string) => {
    setDisentuh(true);
    setTeks(nilai);
    const v = nilai.trim();
    if (!v) { setError(null); onChange(null, null); return; }

    // Urutan penting: "@lat,lng" dulu (link peta panjang), baru pasangan
    // angka biasa — kalau dibalik, URL bisa salah terbaca dari potongan lain.
    const m =
      v.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) ||
      v.match(/[?&]q=(-?\d+\.\d+),\s*(-?\d+\.\d+)/) ||
      v.match(/^(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)$/);

    if (!m) {
      setError(
        v.includes("goo.gl") || v.includes("maps.app")
          ? "Link pendek tidak memuat koordinat. Buka link itu dulu di peta, lalu salin alamat dari bilah browser."
          : "Belum terbaca. Tempel link Google Maps, atau ketik koordinat seperti -6.445156, 106.856954",
      );
      return;
    }
    const la = parseFloat(m[1]), ln = parseFloat(m[2]);
    // Batas wilayah Indonesia — menangkap lintang/bujur yang tertukar, yang
    // merupakan kesalahan paling umum saat menyalin koordinat.
    if (la < -11 || la > 6 || ln < 95 || ln > 141) {
      setError("Koordinat di luar Indonesia. Mungkin lintang dan bujurnya tertukar?");
      return;
    }
    setError(null);
    onChange(la, ln);
  };

  return (
    <div>
      <input
        type="text"
        value={teks}
        onChange={(e) => baca(e.target.value)}
        placeholder="Tempel link Google Maps di sini"
        className="w-full h-11 px-3 rounded-xl border border-cherry-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-cherry-500/30"
      />
      {error && (
        <p role="alert" className="mt-1.5 text-xs font-semibold text-red-600">{error}</p>
      )}
      {terisi && !error && (
        <p className="mt-1.5 text-xs text-green-700 font-semibold">
          Titik tersimpan: {lat!.toFixed(6)}, {lng!.toFixed(6)}{" "}
          <a
            href={`https://www.google.com/maps?q=${lat},${lng}`}
            target="_blank"
            rel="noopener noreferrer"
            className="underline font-bold"
          >
            Periksa di peta
          </a>
        </p>
      )}
    </div>
  );
}

function Section({
  icon, title, desc, children,
}: {
  icon: React.ReactNode; title: string; desc: string; children: React.ReactNode;
}) {
  return (
    <section className="bg-white border border-cherry-100 rounded-2xl p-5 flex flex-col gap-3">
      <div className="flex items-start gap-3 pb-2 border-b border-cherry-100">
        <div className="w-9 h-9 rounded-lg bg-cherry-50 text-cherry-500 flex items-center justify-center shrink-0">
          {icon}
        </div>
        <div className="min-w-0">
          <h2 className="text-sm font-black text-ink-900">{title}</h2>
          <p className="text-xs text-ink-500 mt-0.5">{desc}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

function Field({
  label, hint, required, children,
}: {
  label: string; hint?: string; required?: boolean; children: React.ReactNode;
}) {
  return (
    <div>
      <label className="block text-xs font-black uppercase tracking-wider text-ink-500 mb-1">
        {label} {required && <span className="text-cherry-500">*</span>}
      </label>
      {children}
      {hint && <p className="text-xs text-ink-500 mt-1">{hint}</p>}
    </div>
  );
}

function ToggleRow({
  label, desc, checked, onChange,
}: {
  label: string; desc: string; checked: boolean; onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-start gap-3 p-3 rounded-xl border border-cherry-100 hover:bg-cherry-50/40 cursor-pointer select-none">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 w-4 h-4 accent-cherry-500"
      />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-black text-ink-900">{label}</p>
        <p className="text-xs text-ink-500">{desc}</p>
      </div>
    </label>
  );
}

// MultiSelectChips — pilih beberapa dari daftar dengan search + preserve order.
// Sprint 5 Chunk 7 (2 Aug 2026) — untuk Homepage CMS (pinned products + featured cats).
interface MultiSelectOption {
  id: string;
  label: string;
  sub?: string;
}
function MultiSelectChips({
  icon, label, hint, selectedIDs, options, onChange, searchPlaceholder, disabled, max,
}: {
  icon: React.ReactNode;
  label: string;
  hint?: string;
  selectedIDs: string[];
  options: MultiSelectOption[];
  onChange: (ids: string[]) => void;
  searchPlaceholder: string;
  disabled?: boolean;
  max?: number;
}) {
  const [search, setSearch] = useState("");
  const selectedSet = useMemo(() => new Set(selectedIDs), [selectedIDs]);
  const byId = useMemo(() => new Map(options.map((o) => [o.id, o])), [options]);

  const filtered = useMemo(() => {
    const s = search.trim().toLowerCase();
    // Exclude already-selected + apply search.
    return options.filter((o) => {
      if (selectedSet.has(o.id)) return false;
      if (!s) return true;
      return (
        o.label.toLowerCase().includes(s) ||
        (o.sub && o.sub.toLowerCase().includes(s))
      );
    }).slice(0, 30);
  }, [options, search, selectedSet]);

  const canAdd = !max || selectedIDs.length < max;

  const toggle = (id: string) => {
    if (selectedSet.has(id)) {
      onChange(selectedIDs.filter((x) => x !== id));
    } else if (canAdd) {
      onChange([...selectedIDs, id]);
    }
  };

  const move = (index: number, dir: -1 | 1) => {
    const swapIdx = index + dir;
    if (swapIdx < 0 || swapIdx >= selectedIDs.length) return;
    const next = [...selectedIDs];
    [next[index], next[swapIdx]] = [next[swapIdx], next[index]];
    onChange(next);
  };

  return (
    <div>
      <label className="block text-xs font-black uppercase tracking-wider text-ink-500 mb-1 flex items-center gap-1">
        {icon}{label}
      </label>

      {/* Selected chips — ordered, dengan tombol reorder + remove */}
      {selectedIDs.length > 0 && (
        <div className="flex flex-col gap-1.5 mb-2">
          {selectedIDs.map((id, i) => {
            const opt = byId.get(id);
            return (
              <div
                key={id}
                className="flex items-center gap-2 px-3 py-2 rounded-lg bg-cherry-50 border border-cherry-200"
              >
                <span className="w-6 h-6 rounded bg-cherry-500 text-white text-xs font-black flex items-center justify-center shrink-0">
                  {i + 1}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-ink-900 truncate">
                    {opt?.label || `(hilang: ${id.slice(0, 8)})`}
                  </p>
                  {opt?.sub && <p className="text-xs text-ink-500 truncate">{opt.sub}</p>}
                </div>
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => move(i, -1)}
                    disabled={disabled || i === 0}
                    className="w-7 h-7 rounded flex items-center justify-center text-ink-500 hover:bg-white hover:text-ink-900 disabled:opacity-30"
                    aria-label="Naikkan urutan"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    onClick={() => move(i, 1)}
                    disabled={disabled || i === selectedIDs.length - 1}
                    className="w-7 h-7 rounded flex items-center justify-center text-ink-500 hover:bg-white hover:text-ink-900 disabled:opacity-30"
                    aria-label="Turunkan urutan"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    onClick={() => toggle(id)}
                    disabled={disabled}
                    className="w-7 h-7 rounded flex items-center justify-center text-red-500 hover:bg-red-50 disabled:opacity-30"
                    aria-label="Hapus"
                  >
                    <X size={12} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Search + list */}
      {canAdd ? (
        <div className="relative">
          <Search
            size={13}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-500 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            disabled={disabled}
            placeholder={searchPlaceholder}
            className="w-full h-10 pl-9 pr-3 rounded-lg border border-cherry-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-cherry-500/30"
          />
          {search && filtered.length > 0 && (
            <div className="mt-1 border border-cherry-200 rounded-lg bg-white max-h-64 overflow-y-auto shadow-sm">
              {filtered.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => { toggle(o.id); setSearch(""); }}
                  className="w-full text-left px-3 py-2 hover:bg-cherry-50 border-b border-cherry-100 last:border-b-0"
                >
                  <p className="text-sm font-bold text-ink-900 truncate">{o.label}</p>
                  {o.sub && <p className="text-xs text-ink-500 truncate">{o.sub}</p>}
                </button>
              ))}
            </div>
          )}
          {search && filtered.length === 0 && (
            <p className="text-xs text-ink-500 mt-1 px-1">Tidak ada hasil.</p>
          )}
        </div>
      ) : (
        <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          Sudah mencapai batas maksimum {max} item. Hapus salah satu untuk menambah baru.
        </p>
      )}

      {hint && <p className="text-xs text-ink-500 mt-1">{hint}</p>}
    </div>
  );
}


// ─── Pengunggah logo ──────────────────────────────────────────────────────
//
// Berkasnya lewat endpoint upload yang sudah ada, sama seperti foto produk
// dan bukti transfer; yang disimpan di pengaturan cuma URL-nya.
//
// Pratinjau memakai latar kotak-kotak supaya logo berlatar putih atau
// transparan tetap kelihatan batasnya — logo Bu Santi bundar dengan latar
// putih, dan tanpa ini tampak seperti tidak ada gambar yang terunggah.
function LogoUploader({
  nilai, onGanti,
}: {
  nilai: string | null;
  onGanti: (url: string | null) => void;
}) {
  const [unggah, setUnggah] = useState(false);
  const [salah, setSalah] = useState<string | null>(null);
  const ref = useRef<HTMLInputElement>(null);

  const pilih = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // boleh pilih berkas sama lagi setelah gagal
    if (!file) return;
    if (!/^image\/(png|jpeg|webp|svg\+xml)$/i.test(file.type)) {
      setSalah("Logo harus berupa gambar PNG, JPG, WEBP, atau SVG.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setSalah("Ukuran logo maksimal 2 MB.");
      return;
    }
    setSalah(null);
    setUnggah(true);
    try {
      const { url } = await adminApi.uploadImage(file, "store-logo");
      onGanti(url);
      toast.success("Logo terunggah — jangan lupa tekan Simpan");
    } catch (err) {
      setSalah(err instanceof Error ? err.message : "Gagal mengunggah logo.");
    } finally {
      setUnggah(false);
    }
  };

  return (
    <div>
      <div className="flex items-center gap-3 flex-wrap">
        <div
          className="w-20 h-20 rounded-xl border border-cherry-200 grid place-items-center overflow-hidden shrink-0"
          style={{
            backgroundImage:
              "linear-gradient(45deg,#eee 25%,transparent 25%),linear-gradient(-45deg,#eee 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#eee 75%),linear-gradient(-45deg,transparent 75%,#eee 75%)",
            backgroundSize: "12px 12px",
            backgroundPosition: "0 0,0 6px,6px -6px,-6px 0",
          }}
        >
          {nilai ? (
            <img src={nilai} alt="Logo toko" className="w-full h-full object-contain" />
          ) : (
            <span className="text-[11px] text-ink-500 text-center px-1 leading-tight">
              belum ada
            </span>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => ref.current?.click()}
            disabled={unggah}
            className="min-h-11 px-4 rounded-xl border border-cherry-300 text-sm font-bold text-cherry-700 disabled:opacity-40 active:scale-[0.98]"
          >
            {unggah ? "Mengunggah…" : nilai ? "Ganti Logo" : "Unggah Logo"}
          </button>
          {nilai && (
            <button
              type="button"
              onClick={() => onGanti(null)}
              disabled={unggah}
              className="min-h-11 px-4 rounded-xl border border-cherry-200 text-sm font-bold text-ink-500 disabled:opacity-40"
            >
              Pakai logo bawaan
            </button>
          )}
        </div>
      </div>

      <input
        ref={ref}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/svg+xml"
        onChange={pilih}
        className="hidden"
      />

      {salah && (
        <p role="alert" className="text-xs font-bold text-red-700 mt-2 leading-relaxed">
          {salah}
        </p>
      )}
      <p className="text-xs text-ink-500 mt-2 leading-relaxed">
        Paling bagus gambar persegi, minimal 256&times;256 px. Maksimal 2 MB.
      </p>
    </div>
  );
}


/**
 * Pemilih toko di layar Pengaturan.
 *
 * Tidak memakai PilihTempat yang umum: di sini TIDAK ADA pilihan "Gabungan".
 * Pengaturan selalu milik satu toko — nama, logo, warna, alamat jemput tidak
 * punya versi gabungan, dan menawarkannya hanya akan menghasilkan layar yang
 * tidak tahu harus menyimpan ke mana.
 */
function PilihTempatToko({
  value, onChange,
}: { value: "home" | "store"; onChange: (v: "home" | "store") => void }) {
  const opsi = [
    { v: "home" as const, label: "Online Rumah" },
    { v: "store" as const, label: "Online Bekasi" },
  ];
  return (
    <div role="group" aria-label="Pilih toko" className="inline-flex gap-1 p-1 rounded-xl bg-cherry-50 border border-cherry-100">
      {opsi.map((o) => (
        <button
          key={o.v}
          type="button"
          onClick={() => onChange(o.v)}
          aria-pressed={value === o.v}
          className={`px-3 min-h-9 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
            value === o.v ? "bg-white text-ink-900 shadow-sm" : "text-ink-500 hover:text-ink-700"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
