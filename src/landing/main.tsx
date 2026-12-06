import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../index.css";
import { Landing } from "./Landing";

// Landing page tbksanti.id (2 Des 2026). Sengaja TIDAK memasang warna merek
// storefront (data-brand) maupun service worker: halaman depan adalah merek
// payung Toko Bahan Kue Santi, merah seperti spanduk toko, apa pun warna
// yang dipilih tiap cabang untuk toko online-nya.
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Landing />
  </StrictMode>
);
