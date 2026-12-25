import { Link } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { Truck, ShieldCheck, Package as PackageIcon, ArrowRight, MapPin, Store } from "lucide-react";
import { publicApi, type EcomCategory, type EcomProductListItem } from "@/lib/api";
import { ProductCard } from "@/components/ProductCard";
import { CategoryIcon } from "@/components/CategoryIcon";
import { useSEO } from "@/lib/seo";
import { loadRecent } from "@/lib/recentlyViewed";
import { usePublicSettings } from "@/lib/publicSettings";

// Foto toko + rak dari Bu Santi (7 Des 2026), di public/foto/.
const FOTO = import.meta.env.BASE_URL + "foto/";
const RAK = [
  { kategori: "filling & topping", foto: "rak-goldenfil.jpg", judul: "Filling & Topping", ket: "Goldenfil, Collins", alt: "Rak Goldenfil dan Collins" },
  { kategori: "glaze", foto: "dip-glaze.jpg", judul: "Dip Glaze", ket: "Aneka rasa", alt: "Aneka dip glaze" },
];

export function Home() {
  useSEO({}); // default title/desc dari template
  const settings = usePublicSettings();
  const [categories, setCategories] = useState<EcomCategory[]>([]);
  const [featured, setFeatured] = useState<EcomProductListItem[]>([]);
  // Sprint 5 Chunk 7 — pinned products (admin-curated). Kalau kosong,
  // fallback ke `featured` (latest 8 auto).
  const [pinnedProducts, setPinnedProducts] = useState<EcomProductListItem[]>([]);
  // Sprint 3 #15 — recently viewed
  const [recentProducts, setRecentProducts] = useState<EcomProductListItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      publicApi.listCategories(),
      publicApi.listProducts({ limit: 8 }),
    ])
      .then(([cats, prods]) => {
        if (cancelled) return;
        setCategories(cats || []);
        setFeatured(prods?.items || []);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Sprint 5 Chunk 7 — fetch pinned products (parallel best-effort).
  useEffect(() => {
    const pinned = settings.pinned_product_ids || [];
    if (pinned.length === 0) {
      setPinnedProducts([]);
      return;
    }
    let cancelled = false;
    Promise.all(pinned.map((id) => publicApi.getProduct(id).catch(() => null)))
      .then((results) => {
        if (cancelled) return;
        setPinnedProducts(results.filter((p): p is EcomProductListItem => p !== null));
      });
    return () => { cancelled = true; };
  }, [settings.pinned_product_ids?.join(",")]);

  // Filter kategori berdasarkan featured_category_ids kalau admin curate.
  // Kalau kosong, tampilkan semua (behavior lama).
  const displayCategories = useMemo(() => {
    const featuredIDs = settings.featured_category_ids || [];
    if (featuredIDs.length === 0) return categories;
    const idSet = new Set(featuredIDs);
    // Preserve order dari featuredIDs (admin's curated ranking).
    const catById = new Map(categories.map((c) => [c.id, c]));
    return featuredIDs.map((id) => catById.get(id)).filter((c): c is EcomCategory => !!c);
  }, [categories, settings.featured_category_ids?.join(",")]);

  // Effective featured list: pinned kalau ada, else auto-latest.
  const displayFeatured = pinnedProducts.length > 0 ? pinnedProducts : featured;
  const featuredHeading = pinnedProducts.length > 0 ? "Pilihan Bu Santi" : "Terbaru";
  const alamatToko = (settings.store_pickup_address || "").trim();

  // Foto rak → kategori, dicocokkan lewat nama kategori.
  const rakPilihan = useMemo(() => {
    const cari = (n: string) => categories.find(
      (c) => (c.name_id || c.name || "").trim().toLowerCase() === n && c.product_count > 0);
    return RAK.flatMap((r) => {
      const c = cari(r.kategori);
      return c ? [{ ...r, id: c.id, jumlah: c.product_count }] : [];
    });
  }, [categories]);

  // Sprint 3 #15 — load recently viewed produk. Fetch parallel per ID
  // (best-effort). Skip yang gagal fetch (produk mungkin sudah tidak tersedia).
  useEffect(() => {
    let cancelled = false;
    const recent = loadRecent().slice(0, 8);
    if (recent.length === 0) return;
    Promise.all(
      recent.map((r) => publicApi.getProduct(r.id).catch(() => null))
    ).then((results) => {
      if (cancelled) return;
      setRecentProducts(results.filter((p): p is EcomProductListItem => p !== null));
    });
    return () => { cancelled = true; };
  }, []);

  return (
    <div className="flex flex-col">
      {/* Hero — 1 promo banner (bukan carousel per research) */}
      <section className="bg-gradient-to-br from-cherry-100 via-cherry-50 to-cherry-100 border-b border-cherry-100">
        <div className="max-w-6xl mx-auto px-4 py-6 sm:py-10 flex items-center gap-4">
          <div className="flex-1 min-w-0">
            {/* Hero content — admin-editable via /admin/pengaturan → tab Homepage.
                Fallback ke default hardcoded kalau setting kosong. */}
            <p className="text-xs font-bold uppercase tracking-widest text-cherry-500 mb-1">
              {settings.hero_kicker || "Promo Bulan Ini"}
            </p>
            <h1 className="text-xl sm:text-3xl font-black tracking-tight text-ink-900 leading-tight mb-2 whitespace-pre-line">
              {settings.hero_title || "Bahan Kue Lengkap\nKirim Seluruh Indonesia"}
            </h1>
            <p className="text-sm text-ink-700 mb-4">
              {settings.hero_subtitle || "Belanja mudah, harga grosir, stok fresh."}
            </p>
            <Link
              to={settings.hero_cta_url || "/kategori"}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl text-white text-sm font-bold bg-gradient-to-r from-cherry-400 to-cherry-500 hover:opacity-90 transition-opacity"
            >
              {settings.hero_cta_label || "Mulai Belanja"}
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
          {/* Foto rak toko sungguhan (7 Des 2026), menggantikan lencana logo:
              customer online perlu melihat bahwa tokonya nyata. */}
          <img
            src={FOTO + "rak-panjang.jpg"}
            alt="Rak bahan kue di Toko Bahan Kue Santi"
            width={1280} height={720}
            fetchPriority="high"
            className="hidden sm:block w-[46%] max-w-md aspect-[16/10] object-cover rounded-3xl shadow-xl shrink-0"
          />
        </div>
        <img
          src={FOTO + "rak-panjang.jpg"}
          alt=""
          width={1280} height={720}
          className="sm:hidden block w-full aspect-[16/7] object-cover"
        />
      </section>

      {/* Trust strip */}
      <section className="border-b border-cherry-100 bg-white">
        <div className="max-w-6xl mx-auto px-4 py-3 grid grid-cols-3 gap-2 text-center">
          {[
            { icon: Truck, label: "Kirim ke seluruh Indonesia" },
            { icon: ShieldCheck, label: "Pembayaran aman" },
            { icon: PackageIcon, label: "Stok fresh & terpercaya" },
          ].map((t) => (
            <div key={t.label} className="flex items-center gap-2 justify-center">
              <t.icon size={16} className="text-cherry-500 shrink-0" aria-hidden="true" />
              <p className="text-xs text-ink-700 font-semibold text-left">{t.label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Category grid */}
      <section className="py-6">
        <div className="max-w-6xl mx-auto px-4">
          <h2 className="text-base font-black text-ink-900 mb-3">Kategori</h2>
          {loading ? (
            <div className="grid grid-cols-4 sm:grid-cols-6 gap-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="aspect-square bg-cherry-50 rounded-2xl animate-pulse" />
              ))}
            </div>
          ) : displayCategories.length === 0 ? (
            <div className="py-8 text-center text-ink-500">
              <p className="text-sm">Kategori belum tersedia. Cek lagi sebentar lagi ya.</p>
            </div>
          ) : (
            <div className="grid grid-cols-4 sm:grid-cols-6 gap-3">
              {displayCategories.slice(0, 12).map((c) => (
                <Link
                  key={c.id}
                  to={`/kategori/${c.id}`}
                  className="flex flex-col items-center gap-1.5 p-3 rounded-2xl bg-white border border-cherry-100 hover:border-cherry-300 hover:shadow-sm transition-all"
                >
                  <div className="w-12 h-12 rounded-xl bg-cherry-50 flex items-center justify-center text-cherry-500">
                    <CategoryIcon nameId={c.name_id || c.name} iconName={c.icon_name} size={22} />
                  </div>
                  <p className="text-xs font-bold text-ink-900 text-center leading-tight line-clamp-2">
                    {c.name_id || c.name}
                  </p>
                  <p className="text-xs text-ink-500">{c.product_count} produk</p>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Rak pilihan — foto rak toko yang menuju kategorinya (7 Des 2026).
          Hanya tampil kalau kategorinya memang ada di toko online, supaya
          foto tidak menjanjikan barang yang tidak bisa dibeli. */}
      {rakPilihan.length > 0 && (
        <section className="py-6 border-t border-cherry-100">
          <div className="max-w-6xl mx-auto px-4">
            <h2 className="text-base font-black text-ink-900 mb-3">Dari rak kami</h2>
            <div className="grid grid-cols-2 gap-3">
              {rakPilihan.map((r) => (
                <Link
                  key={r.id}
                  to={`/kategori/${r.id}`}
                  className="group relative block overflow-hidden rounded-2xl border border-cherry-100 bg-cherry-50"
                >
                  <img
                    src={FOTO + r.foto}
                    alt={r.alt}
                    loading="lazy"
                    className="w-full aspect-[4/5] sm:aspect-[4/3] object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/40 to-transparent p-3 sm:p-4">
                    <p className="text-white text-sm sm:text-base font-black leading-tight">{r.judul}</p>
                    <p className="text-white/85 text-xs sm:text-sm">{r.ket} · {r.jumlah} produk</p>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Sprint 3 #15 — Recently Viewed. Horizontal scroll mobile, grid
          desktop. Cuma tampil kalau ada history. */}
      {recentProducts.length > 0 && (
        <section className="py-6 border-t border-cherry-100">
          <div className="max-w-6xl mx-auto px-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-black text-ink-900">Baru Kamu Lihat</h2>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {recentProducts.slice(0, 8).map((p) => (
                <ProductCard key={p.id} p={p} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Featured products */}
      <section className="py-6 border-t border-cherry-100">
        <div className="max-w-6xl mx-auto px-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-black text-ink-900">{featuredHeading}</h2>
            <Link
              to="/kategori"
              className="text-sm font-bold text-cherry-500 hover:text-cherry-600 inline-flex items-center gap-1"
            >
              Lihat semua
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>
          {loading ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {Array.from({ length: 8 }).map((_, i) => (
                <div
                  key={i}
                  className="aspect-[3/4] bg-cherry-50 rounded-2xl animate-pulse"
                />
              ))}
            </div>
          ) : displayFeatured.length === 0 ? (
            <div className="py-10 text-center">
              <div className="w-16 h-16 rounded-full bg-cherry-50 mx-auto mb-3 flex items-center justify-center">
                <PackageIcon size={30} className="text-cherry-300" aria-hidden="true" />
              </div>
              <p className="text-sm font-black text-ink-900 mb-1">Produk sedang disiapkan</p>
              <p className="text-xs text-ink-500 max-w-xs mx-auto leading-relaxed">
                Katalog kami sedang di-update. Cek lagi nanti ya, banyak bahan kue kekinian yang akan hadir.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {displayFeatured.map((p) => (
                <ProductCard key={p.id} p={p} />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Toko kami — foto toko fisik + alamat (7 Des 2026). Alamat dari
          pengaturan toko online (alamat jemput), sumber yang sama dengan
          halaman Toko; kalau kosong, bagian alamat tidak ditampilkan. */}
      <section className="py-6 border-t border-cherry-100 bg-white">
        <div className="max-w-6xl mx-auto px-4">
          <h2 className="text-base font-black text-ink-900 mb-3">Toko kami</h2>
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            {[
              { f: "toko-depan.jpg", alt: "Tampak depan Toko Bahan Kue Santi", pos: "object-top" },
              { f: "dalam-toko.jpg", alt: "Bagian dalam toko", pos: "object-center" },
              { f: "lorong.jpg", alt: "Lorong rak bahan kue", pos: "object-center" },
            ].map((x) => (
              <img
                key={x.f}
                src={FOTO + x.f}
                alt={x.alt}
                loading="lazy"
                className={`w-full aspect-[3/4] object-cover ${x.pos} rounded-2xl border border-cherry-100`}
              />
            ))}
          </div>
          <div className="mt-4 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-6">
            {alamatToko && (
              <a
                href={"https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent((settings.store_name || "") + " " + alamatToko)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-start gap-2 text-sm text-ink-700 hover:text-cherry-600"
              >
                <MapPin size={18} className="text-cherry-500 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{alamatToko} <span className="font-bold text-cherry-600 whitespace-nowrap">· Lihat peta</span></span>
              </a>
            )}
            <p className="flex items-start gap-2 text-sm text-ink-700">
              <Store size={18} className="text-cherry-500 shrink-0 mt-0.5" aria-hidden="true" />
              Belanja online, atau datang langsung ke toko.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
