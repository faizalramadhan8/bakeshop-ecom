import { useCallback, useEffect, useRef } from "react";

/**
 * Bilah aksi bawah (tombol Bayar di Checkout, Beli di Produk, Checkout di
 * Keranjang) melaporkan seberapa tinggi ia menutupi layar dari bawah lewat
 * variabel CSS `--bilah-bawah`. FloatingWA memakainya supaya selalu berada di
 * atas bilah, alih-alih tertutup (laporan Fai 6 Des 2026: WA tertutup di
 * Checkout).
 *
 * Diukur, bukan ditebak: tinggi bilah berbeda per halaman, per lebar layar,
 * dan berubah saat isinya berubah (mis. baris potongan voucher muncul).
 * Bilah yang tersembunyi (`md:hidden` di desktop) terukur 0.
 *
 * Callback ref, bukan useRef: beberapa bilah baru dipasang belakangan
 * (Keranjang hanya saat isinya ada).
 */
export function useBilahBawah() {
  const lepas = useRef<(() => void) | null>(null);

  const ref = useCallback((el: HTMLElement | null) => {
    lepas.current?.();
    lepas.current = null;
    const root = document.documentElement;
    if (!el) {
      root.style.removeProperty("--bilah-bawah");
      return;
    }
    const ukur = () => {
      const r = el.getBoundingClientRect();
      const tutup = r.height > 0 ? Math.max(0, window.innerHeight - r.top) : 0;
      root.style.setProperty("--bilah-bawah", `${Math.round(tutup)}px`);
    };
    ukur();
    const ro = new ResizeObserver(ukur);
    ro.observe(el);
    window.addEventListener("resize", ukur);
    lepas.current = () => {
      ro.disconnect();
      window.removeEventListener("resize", ukur);
    };
  }, []);

  // Halaman ditinggalkan → bilahnya hilang, WA kembali ke posisi biasa.
  useEffect(() => () => {
    lepas.current?.();
    document.documentElement.style.removeProperty("--bilah-bawah");
  }, []);

  return ref;
}
