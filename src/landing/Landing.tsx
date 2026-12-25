import { useEffect, useMemo, useState } from "react";
import { MapPin, Clock, Phone, Navigation, ShoppingBag, Plus, Loader2, LocateFixed, Store, ArrowRight } from "lucide-react";
import { decodeToken } from "@/lib/api";
import { urlKasir, urlTokoCabang } from "@/lib/alamat";

/**
 * Landing page tbksanti.id (2 Des 2026, desain ulang 5 Des 2026).
 *
 * Aturan isi: TIDAK ADA data toko yang ditulis di sini. Alamat, jam buka,
 * WA, titik peta, dan foto cabang semuanya dari GET /branches/public, yang
 * diisi Bu Santi di POS → Pengaturan → Cabang. Isian kosong tidak
 * ditampilkan, bukan diganti tebakan.
 *
 * Yang ditulis di sini hanya yang bisa dibuktikan dari foto Bu Santi sendiri
 * (spanduk "Bahan Kue TERLENGKAP & MURAH? Disini aja..!", rak Goldenfil,
 * produk Bu Santi) dan dari cara toko online memang bekerja sekarang
 * (transfer manual + kirim bukti, ongkir otomatis, harga grosir, lacak
 * paket, ambil di toko per cabang). Kalau Midtrans produksi hidup, ubah
 * langkah 4 dan FAQ pembayaran.
 *
 * Warna memakai token santi-* / ivory / arang-* (index.css), bukan cherry-*:
 * cherry ikut warna merek per toko, pintu depan selalu merah spanduk.
 */

type Branch = {
  id: string;
  slug: string;
  name: string;
  area: string;
  type: "offline" | "online" | "hybrid";
  address?: string;
  phone?: string;
  latitude?: number;
  longitude?: number;
  opening_hours?: string;
  photo_url?: string;
  pickup_enabled: boolean;
  shop_url: string;
};

type Lokasi =
  | { s: "idle" }
  | { s: "mencari" }
  | { s: "ok"; lat: number; lng: number }
  | { s: "ditolak" }
  | { s: "gagal" };

const IMG = "/shop/landing";
// Lebar isi landing (6 Des 2026): max-w-6xl (1152 px) menyisakan ±180 px
// kosong di tiap sisi layar laptop 1512 px, dan Fai menilainya "terlalu ke
// tengah". 88rem (1408 px) mengisi layar laptop; paragraf tetap dibatasi
// lebarnya sendiri (max-w-lg dst.), jadi baris teks tidak ikut memanjang.
const WADAH = "mx-auto max-w-[88rem] px-4 sm:px-6 lg:px-10";

export function Landing() {
  const [branches, setBranches] = useState<Branch[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [lokasi, setLokasi] = useState<Lokasi>({ s: "idle" });

  const muat = () =>
    fetch("/api/v1/branches/public")
      .then(r => (r.ok ? r.json() : Promise.reject(r.status)))
      .then(j => setBranches(Array.isArray(j.body) ? j.body : []))
      .catch(() => setLoadError(true));

  useEffect(() => { muat(); }, []);

  // Data terstruktur per cabang bertoko fisik, supaya tiap cabang bisa muncul
  // sendiri di pencarian "toko bahan kue terdekat".
  useEffect(() => {
    if (!branches) return;
    const toko = branches.filter(b => b.type !== "online" && b.address);
    if (toko.length === 0) return;
    const el = document.createElement("script");
    el.type = "application/ld+json";
    el.text = JSON.stringify(toko.map(b => ({
      "@context": "https://schema.org",
      "@type": "Store",
      name: b.name,
      url: "https://tbksanti.id/",
      image: "https://tbksanti.id/shop/landing/toko-depan.jpg",
      address: { "@type": "PostalAddress", streetAddress: b.address, addressLocality: b.area, addressCountry: "ID" },
      ...(b.phone ? { telephone: "+" + waNumber(b.phone) } : {}),
      ...(b.latitude != null && b.longitude != null
        ? { geo: { "@type": "GeoCoordinates", latitude: b.latitude, longitude: b.longitude } } : {}),
      ...(jamBukaSchema(b.opening_hours) ? { openingHours: jamBukaSchema(b.opening_hours) } : {}),
    })));
    document.head.appendChild(el);
    return () => { el.remove(); };
  }, [branches]);

  const bisaBelanja = useMemo(() => (branches ?? []).filter(b => b.shop_url), [branches]);
  const adaPickup = (branches ?? []).some(b => b.pickup_enabled);

  const keLokasi = () => document.getElementById("lokasi")?.scrollIntoView({ behavior: "smooth" });

  // Izin lokasi HANYA diminta setelah tombol ditekan, tidak saat halaman
  // dibuka. Pop-up izin yang muncul tanpa alasan membuat orang menolak.
  const cariTerdekat = () => {
    keLokasi();
    if (!("geolocation" in navigator)) { setLokasi({ s: "gagal" }); return; }
    setLokasi({ s: "mencari" });
    navigator.geolocation.getCurrentPosition(
      p => setLokasi({ s: "ok", lat: p.coords.latitude, lng: p.coords.longitude }),
      e => setLokasi({ s: e.code === e.PERMISSION_DENIED ? "ditolak" : "gagal" }),
      { timeout: 10000, maximumAge: 300000 },
    );
  };

  // Satu cabang yang bisa dibelanjai → langsung ke sana. Lebih dari satu →
  // pilih dulu di daftar (diurutkan dari yang terdekat).
  const mulaiBelanja = () => {
    if (bisaBelanja.length === 1) { window.location.href = urlTokoCabang(bisaBelanja[0].slug); return; }
    if (bisaBelanja.length > 1) { cariTerdekat(); return; }
    keLokasi();
  };

  return (
    <div className="min-h-dvh bg-white text-arang-900 antialiased">
      <a href="#utama" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:bg-white focus:px-3 focus:py-2 focus:rounded">
        Langsung ke isi
      </a>

      <Header onMulai={mulaiBelanja} />

      <main id="utama">
        {/* ─── Hero ─────────────────────────────────────────── */}
        <section className="bg-ivory border-b border-garis">
          <div className={`${WADAH} py-10 sm:py-14 lg:py-20 grid gap-10 lg:grid-cols-12 lg:gap-12 lg:items-center`}>
            <div className="lg:col-span-6">
              <Eyebrow>Toko Bahan Kue Santi</Eyebrow>
              {/* Kalimat spanduk toko sendiri, bukan klaim buatan. */}
              <h1 className="mt-5 text-[2.5rem] leading-[1.05] sm:text-5xl lg:text-[3.5rem] font-extrabold tracking-tight text-balance">
                Bahan kue terlengkap &amp; murah? <span className="text-santi-600">Di sini aja.</span>
              </h1>
              {/* Kalimat dari Bu Santi sendiri (6 Des 2026), menggantikan
                  "Susu UHT, filling cokelat, ladyfinger…". */}
              <p className="mt-5 text-lg text-arang-700 max-w-lg leading-relaxed">
                Tersedia bahan kue seperti butter dan margarine, cokelat DCC dan
                bubuk, susu UHT dan susu kue, keju, filling dan selai, dan lainnya.
              </p>
              <div className="mt-8 flex flex-col xs:flex-row gap-3">
                <button onClick={mulaiBelanja}
                  className="h-12 px-6 rounded-md bg-santi-600 hover:bg-santi-700 text-white font-bold inline-flex items-center justify-center gap-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-santi-600">
                  Mulai Belanja <ArrowRight size={18} aria-hidden />
                </button>
                <button onClick={cariTerdekat}
                  className="h-12 px-6 rounded-md border border-arang-900/20 bg-white hover:border-arang-900/40 font-bold inline-flex items-center justify-center gap-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-santi-600">
                  <MapPin size={18} aria-hidden className="text-santi-600" /> Cari Toko
                </button>
              </div>
              {branches && branches.length > 0 && (
                <p className="mt-8 pt-6 border-t border-garis text-sm text-arang-700">
                  Melayani dari {daftarArea(branches)}.
                </p>
              )}
            </div>
            <figure className="lg:col-span-6">
              <img src={`${IMG}/toko-depan.jpg`} alt="Depan Toko Bahan Kue Santi di Ruko Puri Gading II, spanduk merah di atas pintu kaca"
                width={720} height={960} fetchPriority="high"
                className="w-full aspect-[4/3] lg:aspect-[3/4] object-cover object-[50%_15%] rounded-md bg-ivory-200" />
              <figcaption className="mt-3 text-sm text-arang-700 inline-flex items-center gap-1.5">
                <Store size={15} className="text-santi-600" aria-hidden /> Toko kami di Bekasi
              </figcaption>
            </figure>
          </div>
        </section>

        {/* ─── Dari rak kami ────────────────────────────────── */}
        <section className={`${WADAH} py-16 sm:py-20`}>
          <JudulBagian judul="Dari rak kami"
            sub="Sebagian kecil dari yang ada di toko. Ketersediaan dan harga mengikuti cabang yang kamu pilih." />
          {/* Foto produk baru Bu Santi (6 Des 2026), menggantikan foto rak lama.
              Kategorinya mengikuti kalimat Bu Santi di bagian atas. Cokelat DCC
              belum punya foto; tambahkan tile kelima kalau fotonya ada. */}
          <ul className="mt-10 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
            <Rak src={`${IMG}/rak-butter.jpg`} judul="Butter & margarine" ket="Anchor, Orchid, dan lainnya"
              alt="Kemasan Anchor Unsalted Butter 200 gram" />
            <Rak src={`${IMG}/rak-susu-kue.jpg`} judul="Susu kue" ket="Susu bubuk untuk roti dan kue"
              alt="Kemasan Indomilk susu bubuk full cream 250 gram" />
            <Rak src={`${IMG}/rak-keju.jpg`} judul="Keju" ket="Cream cheese, cheddar, parmesan"
              alt="Dua bungkus Anchor Processed Cheddar Cheese Slices" />
            <Rak src={`${IMG}/rak-filling.jpg`} judul="Filling & selai" ket="Goldenfil, Collins, dan lainnya"
              alt="Ember Goldenfil Chocolate Spread" />
          </ul>
        </section>

        {/* ─── Cara belanja ─────────────────────────────────── */}
        <section id="cara" className="bg-ivory border-y border-garis scroll-mt-16">
          <div className={`${WADAH} py-16 sm:py-20`}>
            <JudulBagian judul="Cara belanja online" />
            <ol className="mt-10 grid gap-8 lg:grid-cols-4 lg:gap-8">
              <Langkah n={1} judul="Pilih cabang"
                isi="Pilih cabang terdekat di daftar lokasi. Tiap cabang punya katalog dan stoknya sendiri." />
              <Langkah n={2} judul="Pilih produk"
                isi="Masukkan barang ke keranjang. Harga grosir otomatis terpakai kalau jumlahnya cukup." />
              <Langkah n={3} judul={adaPickup ? "Kirim atau ambil" : "Pilih kurir"}
                isi={adaPickup
                  ? "Pilih kurir, ongkirnya dihitung dari alamatmu. Atau ambil sendiri di toko tanpa ongkir."
                  : "Pilih kurir. Ongkirnya dihitung otomatis dari alamatmu."} />
              <Langkah n={4} judul="Transfer & kirim bukti"
                isi="Transfer ke rekening cabang di halaman pesanan, lalu unggah buktinya. Pesanan diproses setelah transfermu kami cocokkan." />
            </ol>
          </div>
        </section>

        {/* ─── Lokasi toko ──────────────────────────────────── */}
        <section id="lokasi" className="scroll-mt-16">
          <div className={`${WADAH} py-16 sm:py-20`}>
            <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-5">
              <JudulBagian judul="Lokasi toko" sub="Pilih cabang untuk belanja online, atau datang langsung." />
              {lokasi.s !== "ok" && (
                <button onClick={cariTerdekat} disabled={lokasi.s === "mencari"}
                  className="h-11 px-4 rounded-md border border-arang-900/20 hover:border-arang-900/40 font-bold text-sm inline-flex items-center justify-center gap-2 disabled:opacity-60 shrink-0">
                  {lokasi.s === "mencari"
                    ? <Loader2 size={16} className="animate-spin" aria-hidden />
                    : <LocateFixed size={16} aria-hidden className="text-santi-600" />}
                  {lokasi.s === "mencari" ? "Mencari lokasimu…" : "Urutkan dari yang terdekat"}
                </button>
              )}
            </div>

            <div aria-live="polite">
              {lokasi.s === "ditolak" && (
                <Pesan>Izin lokasi tidak diberikan, jadi semua cabang ditampilkan. Kamu tetap bisa memilih sendiri.</Pesan>
              )}
              {lokasi.s === "gagal" && (
                <Pesan>Lokasimu belum bisa dibaca. Semua cabang ditampilkan di bawah.</Pesan>
              )}
            </div>

            <DaftarCabang branches={branches} error={loadError} lokasi={lokasi}
              onRetry={() => { setLoadError(false); muat(); }} />
          </div>
        </section>

        {/* ─── FAQ ──────────────────────────────────────────── */}
        <section id="faq" className="bg-ivory border-t border-garis scroll-mt-16">
          <div className="mx-auto max-w-3xl px-4 sm:px-6 py-16 sm:py-20">
            <JudulBagian judul="Pertanyaan yang sering ditanyakan" />
            <div className="mt-8 border-t border-garis">
              <Tanya q="Bagaimana cara membayar?">
                Transfer ke rekening cabang yang tertera di halaman pesananmu, lalu unggah foto bukti transfer
                di halaman yang sama. Pesanan diproses setelah transfernya kami cocokkan dengan mutasi rekening.
              </Tanya>
              <Tanya q="Berapa ongkos kirimnya?">
                Dihitung otomatis saat checkout, sesuai alamatmu dan kurir yang kamu pilih. Kamu melihat
                totalnya sebelum membayar.
              </Tanya>
              {adaPickup && (
                <Tanya q="Bisa ambil sendiri di toko?">
                  Bisa, di cabang yang menyediakan Ambil di toko. Pilih saat checkout, tanpa ongkir. Kami
                  kabari saat pesananmu siap diambil, jadi datanglah setelah dikabari.
                </Tanya>
              )}
              <Tanya q="Kenapa barang di cabang lain bisa berbeda?">
                Tiap cabang punya stok dan katalognya sendiri. Toko online sebuah cabang hanya menampilkan
                barang yang memang ada di cabang itu.
              </Tanya>
              <Tanya q="Bisa dapat harga grosir?">
                Bisa untuk produk tertentu. Harga paketnya tertulis di halaman produk, misalnya beli 3 dengan
                harga tertentu, dan otomatis terpakai di keranjang.
              </Tanya>
              <Tanya q="Bagaimana melacak paket?">
                Setelah kurir mengeluarkan nomor resi, buka pesananmu lalu pilih Lacak Paket.
              </Tanya>
            </div>
          </div>
        </section>

        {/* ─── Penutup ──────────────────────────────────────── */}
        <section className="bg-santi-700 text-white">
          <div className={`${WADAH} py-12 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6`}>
            <div>
              <p className="text-2xl sm:text-3xl font-extrabold tracking-tight">Siap belanja bahan kue?</p>
              <p className="mt-1 text-white/80">Pilih cabang, lalu belanja dari katalognya.</p>
            </div>
            <button onClick={mulaiBelanja}
              className="h-12 px-6 rounded-md bg-white text-santi-700 hover:bg-santi-50 font-bold inline-flex items-center justify-center gap-2 shrink-0">
              Mulai Belanja <ArrowRight size={18} aria-hidden />
            </button>
          </div>
        </section>
      </main>

      <Footer branches={branches} />
    </div>
  );
}

/**
 * Tombol masuk di header. Satu halaman login untuk semua role (/masuk); yang
 * sudah login langsung diberi jalan pintas ke tempatnya. Karyawan yang
 * membuka tbksanti.id dari kebiasaan lama (dulu alamat kasir) tidak tersesat.
 */
function TombolMasuk() {
  const role = decodeToken()?.role || "";
  const karyawan = ["superadmin", "admin", "staff", "cashier"].includes(role);
  const adminOnline = role === "ecom_admin" || role === "ecom_superadmin";
  const [href, label] = karyawan ? [urlKasir(), "Buka Kasir"]
    : adminOnline ? ["/shop/admin", "Panel Toko"]
    : role === "user" ? ["/shop/akun", "Akun Saya"]
    : ["/masuk", "Masuk"];
  return (
    // Selalu tampil: dulu disembunyikan di bawah 384px, padahal banyak HP
    // Android lebarnya 360px, dan customer di sana tidak punya jalan masuk.
    <a href={href} className="inline-flex h-11 items-center px-2 xs:px-3 text-sm font-bold text-arang-900 hover:text-santi-600 whitespace-nowrap">
      {label}
    </a>
  );
}

function Header({ onMulai }: { onMulai: () => void }) {
  return (
    <header className="sticky top-0 z-40 bg-white border-b border-garis">
      <div className={`${WADAH} h-16 flex items-center gap-3`}>
        <a href="/" className="flex items-center gap-3 min-w-0 shrink-0" aria-label="Toko Bahan Kue Santi, beranda">
          <img src={`${IMG}/logo.svg`} alt="" width={53} height={38} className="w-[53px] h-[38px] shrink-0" />
          {/* Di HP logo sudah memuat nama toko; teksnya cuma akan terpotong. */}
          <span className="hidden sm:inline text-[15px] font-extrabold tracking-tight">Toko Bahan Kue Santi</span>
        </a>
        <nav aria-label="Navigasi utama" className="hidden md:flex flex-1 justify-center items-center gap-8 text-sm font-semibold text-arang-700">
          <a href="#cara" className="py-2 hover:text-arang-900">Cara Belanja</a>
          <a href="#lokasi" className="py-2 hover:text-arang-900">Lokasi Toko</a>
          <a href="#faq" className="py-2 hover:text-arang-900">FAQ</a>
        </nav>
        <div className="ml-auto md:ml-0 flex items-center gap-1 xs:gap-2">
          <TombolMasuk />
          <button onClick={onMulai}
            className="h-10 px-3 xs:px-4 rounded-md bg-santi-600 hover:bg-santi-700 text-white text-sm font-bold whitespace-nowrap transition-colors">
            <span className="xs:hidden">Belanja</span>
            <span className="hidden xs:inline">Mulai Belanja</span>
          </button>
        </div>
      </div>
    </header>
  );
}

function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-center gap-3 text-xs font-bold uppercase tracking-[0.14em] text-santi-700">
      <span aria-hidden className="h-px w-8 bg-santi-600" />
      {children}
    </p>
  );
}

function JudulBagian({ judul, sub }: { judul: string; sub?: string }) {
  return (
    <div className="max-w-2xl">
      <h2 className="text-[1.75rem] sm:text-[2rem] font-extrabold tracking-tight leading-tight">{judul}</h2>
      {sub && <p className="mt-2 text-arang-700 leading-relaxed">{sub}</p>}
    </div>
  );
}

function Rak({ src, judul, ket, alt }: { src: string; judul: string; ket: string; alt: string }) {
  return (
    <li>
      <div className="overflow-hidden rounded-md bg-ivory-200 aspect-[4/3] sm:aspect-[4/5]">
        <img src={src} alt={alt} loading="lazy" width={600} height={750}
          className="w-full h-full object-cover" />
      </div>
      <h3 className="mt-4 text-lg font-extrabold">{judul}</h3>
      <p className="text-sm text-arang-700">{ket}</p>
    </li>
  );
}

function Langkah({ n, judul, isi }: { n: number; judul: string; isi: string }) {
  return (
    <li className="list-none border-l-2 border-garis pl-5 lg:border-l-0 lg:border-t-2 lg:pl-0 lg:pt-5">
      <p className="text-sm font-extrabold tabular-nums text-santi-600">Langkah {n}</p>
      <h3 className="mt-1 text-lg font-extrabold">{judul}</h3>
      <p className="mt-1.5 text-arang-700 leading-relaxed">{isi}</p>
    </li>
  );
}

function Pesan({ children }: { children: React.ReactNode }) {
  return <p className="mt-6 rounded-md bg-ivory border border-garis px-4 py-3 text-arang-700">{children}</p>;
}

function Tanya({ q, children }: { q: string; children: React.ReactNode }) {
  return (
    <details className="group border-b border-garis">
      <summary className="min-h-[60px] py-3 flex items-center justify-between gap-4 cursor-pointer list-none font-bold text-base [&::-webkit-details-marker]:hidden">
        {q}
        <Plus size={18} aria-hidden className="shrink-0 text-santi-600 transition-transform duration-200 group-open:rotate-45" />
      </summary>
      <p className="pb-5 pr-8 text-arang-700 leading-relaxed">{children}</p>
    </details>
  );
}

function Footer({ branches }: { branches: Branch[] | null }) {
  const kontak = (branches ?? []).filter(b => b.phone);
  return (
    <footer className="bg-arang-900 text-ivory">
      <div className={`${WADAH} py-12 grid gap-10 sm:grid-cols-2 lg:grid-cols-4`}>
        <div className="sm:col-span-2 lg:col-span-1">
          <img src={`${IMG}/logo.svg`} alt="Toko Bahan Kue Santi" width={67} height={48} className="w-[67px] h-12" />
          <p className="mt-4 text-sm text-ivory/70 leading-relaxed max-w-xs">
            Toko bahan kue dengan toko online di tiap cabang.
          </p>
        </div>
        <KolomFooter judul="Belanja">
          <a href="#cara" className="hover:text-white">Cara Belanja</a>
          <a href="#lokasi" className="hover:text-white">Lokasi Toko</a>
          <a href="#faq" className="hover:text-white">FAQ</a>
        </KolomFooter>
        <KolomFooter judul="Informasi">
          <a href="/shop/tentang" className="hover:text-white">Tentang Kami</a>
          <a href="/shop/syarat-ketentuan" className="hover:text-white">Syarat &amp; Ketentuan</a>
          <a href="/shop/kebijakan-privasi" className="hover:text-white">Kebijakan Privasi</a>
        </KolomFooter>
        {/* Kontak hanya dari data cabang; tidak ada nomor yang ditulis di kode. */}
        {kontak.length > 0 && (
          <KolomFooter judul="Hubungi kami">
            {kontak.map(b => (
              <a key={b.id} href={`https://wa.me/${waNumber(b.phone!)}`} target="_blank" rel="noopener noreferrer"
                className="hover:text-white inline-flex items-center gap-2">
                <Phone size={14} aria-hidden /> WhatsApp {b.area}
              </a>
            ))}
          </KolomFooter>
        )}
      </div>
      <div className="border-t border-white/10">
        <p className={`${WADAH} py-5 text-xs text-ivory/60`}>© {new Date().getFullYear()} Toko Bahan Kue Santi</p>
      </div>
    </footer>
  );
}

function KolomFooter({ judul, children }: { judul: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs font-bold uppercase tracking-[0.14em] text-ivory/50">{judul}</p>
      <nav aria-label={judul} className="mt-4 flex flex-col gap-3 text-sm text-ivory/85">{children}</nav>
    </div>
  );
}

/** Jarak garis lurus dalam km. Cukup untuk mengurutkan, bukan untuk ongkir. */
// "Senin-Minggu 07:00-20:00" → "Mo-Su 07:00-20:00" (format Schema.org).
// Jam buka di data cabang adalah teks bebas; Google mengabaikan nama hari
// berbahasa Indonesia, jadi yang tidak bisa diterjemahkan dilewati saja
// daripada mengirim nilai yang dianggap salah.
const HARI: Record<string, string> = {
  senin: "Mo", selasa: "Tu", rabu: "We", kamis: "Th", jumat: "Fr", "jum'at": "Fr", sabtu: "Sa", minggu: "Su", ahad: "Su",
};
function jamBukaSchema(teks?: string): string | null {
  const m = (teks ?? "").trim().toLowerCase()
    .match(/^([a-z']+)\s*(?:-|–|s\/d|sampai)\s*([a-z']+)[,\s]+(\d{1,2})[.:](\d{2})\s*(?:-|–|s\/d|sampai)\s*(\d{1,2})[.:](\d{2})$/);
  if (!m || !HARI[m[1]] || !HARI[m[2]]) return null;
  const j = (h: string, mm: string) => h.padStart(2, "0") + ":" + mm;
  return `${HARI[m[1]]}-${HARI[m[2]]} ${j(m[3], m[4])}-${j(m[5], m[6])}`;
}

function jarakKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = (d: number) => (d * Math.PI) / 180;
  const dLat = r(b.lat - a.lat), dLng = r(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

/** "Bekasi dan Cilangkap (online)" — dari data cabang, bukan ditulis tangan. */
function daftarArea(bs: Branch[]) {
  const nama = bs.map(b => b.area + (b.type === "online" ? " (online)" : ""));
  return nama.length <= 1 ? nama.join("") : nama.slice(0, -1).join(", ") + " dan " + nama[nama.length - 1];
}

const TIPE: Record<Branch["type"], string> = {
  hybrid: "Toko fisik & belanja online",
  online: "Khusus belanja online",
  offline: "Toko fisik",
};

function DaftarCabang({ branches, error, lokasi, onRetry }: {
  branches: Branch[] | null; error: boolean; lokasi: Lokasi; onRetry: () => void;
}) {
  if (error) {
    return (
      <div className="mt-10 rounded-md border border-garis p-6">
        <p className="font-bold">Daftar cabang belum bisa dimuat.</p>
        <button onClick={onRetry} className="mt-3 h-11 px-4 rounded-md bg-santi-600 hover:bg-santi-700 text-white font-bold">Coba lagi</button>
      </div>
    );
  }
  if (!branches) {
    return (
      <div className="mt-10 grid gap-6 md:grid-cols-2" aria-busy="true" aria-label="Memuat cabang">
        {[0, 1].map(i => <div key={i} className="h-64 rounded-md bg-ivory border border-garis animate-pulse" />)}
      </div>
    );
  }
  if (branches.length === 0) {
    return <Pesan>Belum ada cabang yang ditampilkan.</Pesan>;
  }

  const dgnJarak = branches.map(b => ({
    b,
    km: lokasi.s === "ok" && b.latitude != null && b.longitude != null
      ? jarakKm({ lat: lokasi.lat, lng: lokasi.lng }, { lat: b.latitude, lng: b.longitude }) : null,
  }));
  // Cabang tanpa titik (termasuk yang online saja) di belakang, urutan asli.
  if (lokasi.s === "ok") {
    dgnJarak.sort((x, y) => (x.km ?? Infinity) - (y.km ?? Infinity));
  }

  return (
    <ul className="mt-10 grid gap-6 md:grid-cols-2">
      {dgnJarak.map(({ b, km }, i) => (
        <li key={b.id} className="rounded-md border border-garis bg-white overflow-hidden flex flex-col">
          {b.photo_url && (
            <img src={b.photo_url} alt={`Foto ${b.name}`} loading="lazy" width={800} height={450}
              className="w-full aspect-[16/9] object-cover bg-ivory-200" />
          )}
          <div className="p-5 sm:p-6 flex flex-col gap-4 flex-1">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-santi-700">{TIPE[b.type]}</p>
                <h3 className="mt-1 text-xl font-extrabold tracking-tight">{b.area}</h3>
                {b.name !== b.area && <p className="text-sm text-arang-700">{b.name}</p>}
              </div>
              {km != null && (
                <p className="shrink-0 text-sm font-bold text-arang-700 tabular-nums">
                  {i === 0 && "Terdekat · "}± {km < 10 ? km.toFixed(1).replace(".", ",") : Math.round(km)} km
                </p>
              )}
            </div>

            <dl className="flex flex-col gap-2.5 text-[15px] text-arang-700">
              {b.type === "online" ? (
                <Baris label="Pengiriman" ikon={<MapPin size={16} />}>Pesanan dikirim dari {b.area}. Tidak menerima kunjungan.</Baris>
              ) : b.address ? (
                <Baris label="Alamat" ikon={<MapPin size={16} />}>{b.address}</Baris>
              ) : null}
              {b.opening_hours && <Baris label="Jam buka" ikon={<Clock size={16} />}>{b.opening_hours}</Baris>}
              {b.pickup_enabled && <Baris label="Ambil di toko" ikon={<Store size={16} />}>Bisa ambil sendiri di toko</Baris>}
            </dl>

            <div className="mt-auto pt-4 border-t border-garis flex flex-wrap gap-2">
              {b.shop_url ? (
                <a href={urlTokoCabang(b.slug)}
                  className="h-11 px-4 rounded-md bg-santi-600 hover:bg-santi-700 text-white text-sm font-bold inline-flex items-center gap-2 transition-colors">
                  <ShoppingBag size={16} aria-hidden /> Belanja di sini
                </a>
              ) : b.type !== "offline" ? (
                <p className="text-sm text-arang-700 self-center">Toko online cabang ini belum dibuka.</p>
              ) : null}
              {b.type !== "online" && b.latitude != null && b.longitude != null && (
                <a href={`https://www.google.com/maps/dir/?api=1&destination=${b.latitude},${b.longitude}`}
                  target="_blank" rel="noopener noreferrer"
                  className="h-11 px-4 rounded-md border border-arang-900/20 hover:border-arang-900/40 text-sm font-bold inline-flex items-center gap-2">
                  <Navigation size={16} aria-hidden className="text-santi-600" /> Petunjuk arah
                </a>
              )}
              {b.phone && (
                <a href={`https://wa.me/${waNumber(b.phone)}`} target="_blank" rel="noopener noreferrer"
                  className="h-11 px-4 rounded-md border border-arang-900/20 hover:border-arang-900/40 text-sm font-bold inline-flex items-center gap-2">
                  <Phone size={16} aria-hidden className="text-santi-600" /> WhatsApp
                </a>
              )}
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

function Baris({ label, ikon, children }: { label: string; ikon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2.5">
      <dt className="sr-only">{label}</dt>
      <span aria-hidden className="mt-[3px] text-santi-600 shrink-0">{ikon}</span>
      <dd className="leading-relaxed">{children}</dd>
    </div>
  );
}

/** 0815… / +62815… / 62815… → 62815… (format wa.me). */
function waNumber(p: string) {
  const d = p.replace(/\D/g, "");
  if (d.startsWith("62")) return d;
  if (d.startsWith("0")) return "62" + d.slice(1);
  return d;
}
