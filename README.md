# Ramin Orujov — Portfolio

Framer saytının ([raminux.framer.website](https://raminux.framer.website/)) təmiz HTML / CSS / JavaScript ilə yazılmış versiyası.
Heç bir framework, `npm install` və ya build addımı lazım deyil: qovluğu istənilən statik hostinqə yükləmək kifayətdir.

## Struktur

```
portfolio/
├── index.html              # Səhifənin bütün strukturu və mətnləri, SEO meta teqləri
├── css/styles.css          # Ümumi stil, responsiv breakpoint-lər (1200 / 810 px)
├── js/
│   ├── main.js             # Komponentləri işə salır; email və CV linki buradadır
│   ├── components/         # Animasiyalı komponentlər (Framer-dəki kod komponentlərinin portu)
│   │   ├── particles.js    #   hero arxasındakı partikul fonu
│   │   ├── cursor.js       #   xüsusi kursor
│   │   ├── social-rail.js  #   sağ yuxarıdakı sosial ikonlar (WhatsApp daxil)
│   │   ├── gradient-button.js / glass-button.js   # hero düymələri
│   │   ├── stats.js        #   30+ / 4+ / 20 / 98% sayğacları
│   │   ├── experience.js   #   iş təcrübəsi siyahısı
│   │   ├── projects.js     #   layihə kartları
│   │   ├── brand.js        #   sol yuxarıdakı "Ro." loqosu, ad və vəzifə
│   │   ├── services.js     #   "What I do" xidmətlər siyahısı
│   │   └── cta.js          #   "Have a project in mind?" bloku
│   └── vendor/lenis.min.js # Smooth scroll kitabxanası
└── assets/images/          # Layihə şəkilləri, CV, favicon, OG şəkli
```

## Məzmunu dəyişmək

| Nəyi                         | Harada                                           |
|------------------------------|--------------------------------------------------|
| Email, CV faylının yolu      | `js/main.js` → `site`                            |
| Hero başlığı, footer         | `index.html`                                     |
| Statistika rəqəmləri         | `js/components/stats.js` → default `items`       |
| İş təcrübəsi                 | `js/components/experience.js` → default `items`  |
| Layihələr (şəkil, link)      | `js/components/projects.js` → default `items`    |
| "What I do" xidmətləri      | `js/components/services.js` → default `items`    |
| Ad, vəzifə (header)          | `js/components/brand.js` → defaults              |
| Splash screen (loqo, yazı, müddət) | `index.html` → `.splash`, `css/styles.css` → "Splash screen" bölməsi |
| Sosial linklər, telefon      | `js/components/social-rail.js` → defaults        |

**CV:** öz CV faylınızı `assets/Ramin-Orujov-CV.pdf` adı ilə qoyun ("Download CV" düyməsi ona baxır).

**Domen:** `index.html`-də `<link rel="canonical" href="https://example.com/">` sətrində `example.com` əvəzinə öz domeninizi yazın.
Sosial şəbəkələrdə paylaşımda şəklin çıxması üçün `og:image` dəyərini də tam URL ilə yazmaq yaxşıdır: `https://domeniniz.com/assets/images/og-image.png`.

## Lokal baxış

Modullar `file://` ilə açılmır, kiçik server lazımdır:

```bash
cd portfolio
python3 -m http.server 5173
```

Sonra brauzerdə `http://localhost:5173` açın.

## Deploy + şəxsi domen

İstənilən statik hostinq işləyir. Ən sadə pulsuz variantlar:

### Variant A — Cloudflare Pages / Netlify (sürüklə-burax)
1. **Netlify:** <https://app.netlify.com/drop> səhifəsinə `portfolio` qovluğunu sürükləyin.
   **Cloudflare Pages:** Workers & Pages → Create → Pages → *Upload assets* → qovluğu yükləyin.
2. Layihənin **Domain management / Custom domains** bölməsində domeninizi əlavə edin.
3. Domeni aldığınız yerdə (registrar) DNS qeydlərini hostinqin göstərdiyi kimi yazın, adətən:
   - `www` → **CNAME** → `<layihə-adı>.netlify.app` (və ya `<layihə>.pages.dev`)
   - kök domen (`@`) → hostinqin verdiyi **A** qeydi və ya ALIAS/ANAME
   Cloudflare Pages-də domen Cloudflare-ə köçürülübsə, DNS avtomatik qurulur.
4. HTTPS sertifikatı avtomatik verilir (bir neçə dəqiqə – 24 saat).

### Variant B — GitHub Pages
1. Yeni repo yaradın, `portfolio` qovluğunun **içindəkiləri** repo-nun kökünə yükləyin.
2. Settings → Pages → *Deploy from a branch* → `main` / `root`.
3. *Custom domain* sahəsinə domeninizi yazın, DNS-də:
   - `www` → CNAME → `<istifadəçi-adı>.github.io`
   - `@` → A qeydləri: `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
4. *Enforce HTTPS* qutusunu işarələyin.

### Variant C — Adi hostinq (cPanel və s.)
`portfolio` qovluğunun içindəkiləri File Manager və ya FTP ilə `public_html` qovluğuna yükləyin.
