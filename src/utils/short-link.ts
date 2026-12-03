/**
 * Kısa link köprüsü — ahmetenes.com/<kod> → 9816-links çözücüsü (go.ahmetenes.com).
 *
 * Next.js döneminde src/app/[slug]/route.ts bu işi yapıyordu; 2026-09-21'deki Astro/EmDash
 * göçünde aktarılmadı ve ahmetenes.com/ne-izlesem gibi kısa linkler 404'e düşüyordu (links
 * veritabanında son başarılı yönlendirme 2026-09-19). [slug].astro sayfa ya da yazı
 * bulamazsa buraya sorar: çözücü 30x + Location dönerse o hedef, bilinmeyen kodda (404) null →
 * sitenin kendi 404'ü; çözücüye ulaşılamazsa çözücünün kendi adresi.
 *
 * Çözücü üzerinden gidilir (veritabanına doğrudan değil): hit sayacı ve hits_log orada tutulur.
 */
const RESOLVER = "https://go.ahmetenes.com";
const CODE_RE = /^[a-z0-9-]{1,40}$/i;

export async function resolveShortLink(code: string): Promise<string | null> {
  if (!CODE_RE.test(code)) return null;
  const url = `${RESOLVER}/${encodeURIComponent(code)}`;
  // 3 Ara 2026: çözücüye Cloudflare üzerinden gidiliyor; tek bir ağ/kenar aksaklığında
  // (çözücüye hiç ulaşılmadan) Instagram'dan gelen ziyaretçi /ne-izlesem'de sitenin 404'ünü gördü.
  // Yalnız çözücünün kendi 404'ü "bilinmeyen kod" sayılır; ulaşılamazsa bir kez daha denenir,
  // yine olmazsa ziyaretçi doğrudan çözücüye gönderilir (kod yoksa orada 404 görür).
  for (let deneme = 0; deneme < 2; deneme++) {
    try {
      const res = await fetch(url, {
        redirect: "manual", // yönlendirmeyi izleme, Location'ı oku
        signal: AbortSignal.timeout(4000),
      });
      if ([301, 302, 303, 307, 308].includes(res.status)) {
        const location = res.headers.get("location");
        // Hedef sahibin kendi link veritabanından gelir; yine de yalnız mutlak http(s).
        if (location && /^https?:\/\//i.test(location)) return location;
        return null;
      }
      if (res.status === 404) return null;
    } catch {
      /* çözücüye ulaşılamadı → yeniden dene */
    }
  }
  return url;
}

/**
 * Kısa link yönlendirmesi: kenarda 5 dk (eski sitedeki gibi), tarayıcıda önbelleksiz — link
 * hedefi değişirse en geç 5 dk'da yayılır. Ara katman yalnız 200/404 HTML'e başlık ekler.
 */
export function shortLinkRedirect(target: string): Response {
  return new Response(null, {
    status: 302,
    headers: {
      Location: target,
      "Cache-Control": "public, max-age=0, s-maxage=300",
      "Cloudflare-CDN-Cache-Control": "max-age=300",
    },
  });
}
