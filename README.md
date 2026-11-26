![Agentic Workflow banner](Docbase/assets/agentic-workflow-banner.png)

[![Tests](https://img.shields.io/github/actions/workflow/status/bahattinyunus/agentic-workflow/test.yml?label=tests&logo=github)](https://github.com/bahattinyunus/agentic-workflow/actions/workflows/test.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![GitHub Stars](https://img.shields.io/github/stars/bahattinyunus/agentic-workflow)](https://github.com/bahattinyunus/agentic-workflow)

> [!IMPORTANT]
> Bu sistem iki temel bağımlılık gerektirir:
> - **[Backlog.md](https://github.com/MrLesk/Backlog.md)** — tüm görev yaşam döngüsü (oluşturma, önceliklendirme, geliştirme, inceleme, kapatma) Backlog.md CLI üzerinden yürütülür.
> - **[basic-memory](https://github.com/basicmachines-co/basic-memory)** — paylaşımlı ajan hafıza katmanı ve bu şablonun kaydettiği tek MCP sunucusu. Tüm istemciler (Claude, Codex, Gemini, Antigravity, Kimi, OpenCode, Cursor, GitHub Copilot) MCP üzerinden aynı `Docbase/memory/` kasasına bağlanır.
>   Kalıcı hafızada asla gizli anahtar (secret), token, `.env` değeri veya kişisel veri (PII) saklamayın; yazmadan önce maskeleyin. `uv` (Python paket yöneticisi) ve Python 3.12+ gerektirir.
>
> **[graphify](https://pypi.org/project/graphifyy/)** isteğe bağlıdır. Bootstrap onu otomatik kurmaz ve kurulu olmadığında hata vermez. Yalnızca bilgi grafiği modülünü kullanmak istiyorsanız seçin.
>
> Backlog.md ve `uv` araçlarını kendiniz kurun. `basic-memory` CLI eksikse Bootstrap kurulum sırasında yükler; `graphify` kurulumu yapmaz.

Yazılım yaşam döngüsü için çoklu istemci destekli otonom ajan iş akışı: görevi planla, uygula, farkları (diff) incele ve commit al.
Claude yalnızca desteklenen istemcilerden biridir, ürünün kendisi değildir. Codex, Gemini, Antigravity, Kimi, OpenCode, Cursor ve GitHub Copilot
aynı görev, inceleme ve commit adımlarını alır. `settings.json` içindeki hook kuralları yalnızca Claude Code çalışma zamanında otomatik çalışır;
diğer istemciler bu hook'ları kendiliğinden yürütmez.

Mevcut bir projeye entegre edebilir veya sıfırdan yeni bir proje başlatabilirsiniz. `generate.js` ortak iş akışını üretir, `transform.js` hedef istemci uyarlayıcılarını yazar, `doctor.js` ise kurulum ve çalışma alanı sağlığını denetler. `/bootstrap` kullandığınız istemcideki kurulum mülakat yüzeyi olarak çalışır; yalnızca Claude'a özgü bir ürün değildir.

## Taşınabilir Disiplinler

1. Tamamlanan ve hassas veri içermeyen işleri aynı oturumda sormadan commit edin. Kullanıcı açıkça istemedikçe push yapmayın.
2. İş akışı zinciri kırıldığında (hook reddi, dosya yolu/çalışma dizini hatası, backlog CLI hatası veya zinciri durduran bir MCP/araç hatası), durumu mutlaka bir backlog kaydı olarak açın.
3. Yanlışlanabilir bir ölçüm olmadan kök neden, sayısal eşik veya bir düzeltmenin çalıştığı iddiasında bulunmayın. Ölçülmemiş her noktayı açıkça etiketleyin.
4. Her kabul kriteri bir kanıt sınıfı ve bir sahip belirtir. Yalnızca insan tarafından doğrulanabilen kriterler ajan için tek başına "Tamamlandı" kapısı olamaz.
5. Alt ajana (subagent), yalnızca üst oturumda bulunan bir aracı çağırmasını söylemeyin.

## Çekirdek Döngü

1. **Görev (Task):** Backlog kaydını oku, yalnızca o kapsamı uygula ve kabul kriterlerinde belirtilen doğrulamaları çalıştır.
2. **İnceleme (Review):** Görevi kapatmadan önce değişiklik farklarını (diff) doğruluk, sessiz hatalar ve regresyon riski açısından denetle.
3. **Commit:** Tamamlanan ve hassas olmayan değişiklikleri aynı oturumda sormadan commit et. Kullanıcı istemedikçe push yapma.

## Neler Sağlar?

- **Otonom görev döngüsü** — Backlog'dan görev seç, planla, kodla, test et, commit al ve kapat. Tek komutla uçtan uca akış.
- **Otomatik kod incelemesi** — 3+1 ajan her değişikliği denetler: kod kalitesi, sessiz hatalar ve regresyon riski. Güvenlik değişikliklerinde koşullu Şeytanın Avukatı (Devils Advocate) perspektifi devreye girer.
- **Akıllı hata avcılığı** — Kök neden analizi, en fazla 3 hipotez sınırı, minimal düzeltme ve regresyon testi. Sonsuz deneme döngülerine girmez.
- **Canlıya çıkış güvenlik ağı** — İki katmanlı koruma: (1) localhost sızıntısı, migrasyon tutarlılığı ve ortam değişkeni senkronizasyonu için
  pre-push git hook'ları, (2) platforma özel kontroller ve geri alma (rollback) rehberi için `/{variant}-pre-deploy` ve `/{variant}-post-deploy`
  komutları (ör. `/docker-pre-deploy`, `/coolify-post-deploy`). Git hook aktivasyonu gerektirir.
- **Paylaşımlı ajan hafıza katmanı** — `basic-memory` MCP aracılığıyla tüm istemciler `Docbase/memory/` kasasındaki ortak Markdown bilgi grafiğine bağlanır. Bir ajanın yazdığı yapısal not diğer istemcilerde anında görünür. Kalıcı hafızada asla gizli anahtar, token, `.env` değeri veya kişisel veri saklamayın.
- **Codebase yapılandırma koruması** — Claude Code çalışma zamanında `codebase-guard` hook'u `Codebase` içine `.claude/`, `CLAUDE.md` veya `.mcp.json` yazılmasını otomatik olarak engeller. Tüm ajan yapılandırması yalnızca `Agentbase` altında yaşar.
- **Test zorunluluğu** — Claude Code çalışma zamanında `test-enforcer` hook'u kaynak dosyalar değiştiğinde ilgili testleri hatırlatır. Pre-push hook'u testler geçmeden push yapılmasını önler.
- **Çok dilli (Polyglot) otomatik yığın tespiti** — Node.js/TypeScript, Python (Django, FastAPI, pytest, ruff, uv), PHP (Laravel, CodeIgniter 4, Pest/PHPUnit, Pint), Go, Rust, Java/Kotlin ve Dart/Flutter projelerini deterministik olarak analiz eder ve uygun birinci sınıf modülleri otomatik etkinleştirir.
- **Çalışma alanı sağlık denetimi (`doctor`)** — `npm run doctor` komutu ön koşulları, dizin sınırlarını, `Codebase` yapılandırma sızıntılarını, manifest şemasını, canlı kod tabanı sapmasını (drift), git hook LF satır sonlarını ve çoklu istemci senkronizasyonunu tek adımda denetler.
- **Tam çapraz platform uyumluluğu** — Windows (CRLF ve ters eğik çizgi yolları dahil), macOS ve Linux ortamlarında deterministik şablon üretimi ve hook çalıştırma desteği.
- **Canlı oturum izleme** — Birden fazla paralel Claude Code oturumunu tek bir terminal ekranından takip edin.
- **Worktree dostu mimari** — `Agentbase` ve `Codebase` ayrımı sayesinde tek merkezî yapılandırma ile birden fazla git worktree üzerinde paralel geliştirme yapılabilir.
- **Genişletilmiş çoklu istemci dönüşümü** — `transform.js` ile çıktılar Gemini CLI, Antigravity 2.0, Codex CLI, Kimi CLI, OpenCode, Cursor ve GitHub Copilot formatlarına dönüştürülür. Codex hedefi bir beceri/bağlam (skill/context) yüzeyidir; ikinci bir bootstrap veya otomatik hook eşdeğerliği iddiası taşımaz.
- **Dokümantasyon senkronizasyonu** — Claude Code çalışma zamanında `doc-drift-check` hook'u kod değişikliklerinden sonra README/CHANGELOG/OpenAPI güncelliğini kontrol eder ve `service-documentation` ajanına yönlendirir.
- **Eklenti önerileri** — Yerleşik kayıt taraması, bootstrap tamamlandığında projenin yığınına uygun üçüncü parti beceri ve eklentileri önerir.
- **Otomatik CHANGELOG** — `main` dalına yapılan Conventional Commit push işlemleri otomatik sürüm akışını tetikler; oluşan `v*` etiketi ayrı bir GitHub Action başlatarak `CHANGELOG.md` dosyasını yeniden üretir ve `main` dalına geri yazar.
- **CI güvenlik taraması** — Her push ve PR işleminde Gitleaks gizli bilgi taraması ve `npm audit` bağımlılık kontrolleri çalışır. Dependabot haftalık güncellemeler sunar.

## Temel Yaklaşım

Bu depo dört ana çalışma alanı üzerine kuruludur:

| Yol | Amaç |
| --- | --- |
| `Agentbase/` | Şablonlar, üretim motoru, komutlar, tanı araçları ve yardımcı betikler |
| `Agentbase/backlog/` | Görev yaşam döngüsü — Backlog.md CLI ile yönetilen görevler |
| `Codebase/` | Üzerinde çalışılan gerçek proje kaynak kodu |
| `Docbase/agentic/` | Bootstrap tarafından üretilen manifest dosyası (`project-manifest.yaml`) |

Bu ayrımın üç kritik sonucu vardır:

- Git işlemleri proje tarafında, yalnızca `Codebase/` içinde çalışır.
- Bootstrap hiçbir zaman `Codebase/` içine dosya yazmaz; tüm çıktıları `Agentbase/` ve `Docbase/agentic/` altında üretir. Hedef çalışma alanı backlog'u da `Agentbase/backlog/` içinde oluşturulur.
- **İki-repo teslimat modeli (isteğe bağlı):** Proje kökü geliştiricinin kendi git deposu olabilir (`Agentbase` + `Docbase` sürümlenir); `Codebase/` ise müşteriye tertemiz teslim edilen bağımsız bir git deposu olarak kalır.

Not: Bu şablon deposu kendi geliştirme kararlarını kök dizindeki `backlog/` altında tutar; bootstrap tarafından hedef proje için üretilen görev listesi ise `Agentbase/backlog/` altında yaşar.

### İki-Repo Teslimat Modeli

`Agentbase/Codebase/Docbase` ayrımı, alt modül (submodule) karmaşası olmadan isteğe bağlı iki ayrı depo modelini mümkün kılar:

- **Üst kök (proje kökü)** geliştiricinin kendi git deposu olabilir; `Agentbase/` ve `Docbase/` dizinlerini (iş akışı ortamı + dokümanlar/hafıza) sürümler ve `.gitignore` ile `Codebase/` dizinini dışarıda tutar.
- **`Codebase/`** kendi bağımsız git deposudur ve müşteriye **ayrı olarak** teslim edilir.

Sonuç: geliştirici üst kök depoyu klonlar (`Agentbase` + `Docbase` gelir) ve `Codebase` deposunu **ayrı olarak** klonlar veya sembolik bağ (symlink) ile bağlar; müşteri ise yalnızca `Codebase` deposunu klonlar ve iş akışı araçlarından hiçbir iz taşımayan temiz bir teslimat alır.

Bootstrap proje kökünde hazır bir `.gitignore` üretir (`Codebase` ve worktree dizinlerini dışlar) ve isteğe bağlı `git init` yönergesi sunar; ajanlar üst kök depoya asla dokunmaz (tüm ajan git işlemleri `../Codebase/` içinde kalır).

### Worktree Avantajı

`Agentbase/Codebase` ayrımı git worktree ile paralel geliştirmeyi doğrudan destekler. Hedef `Codebase` yolu **tek bir sözleşme** üzerinden çözülür:
`Agentbase/.claude/hooks/shared-hook-utils.js` içindeki `resolveCodebaseRoot()` yardımcısı tüm hook'lar tarafından çağrılır.
Çözümleme önceliği `process.env.AGENTIC_CODEBASE_DIR` > `manifest.project.structure` > `../Codebase` şeklindedir.

```
Agentbase/                  ← SABİT — tüm worktree'ler aynı yapılandırmayı paylaşır
│
├── .claude/commands/       ← Kurallar, hook'lar ve ajanlar TEK merkezde
├── .claude/hooks/
│   └── shared-hook-utils.js  ← resolveCodebaseRoot(): env > manifest > varsayılan
├── .claude/rules/
│
Codebase/ → project (main)          ← Ana worktree
Codebase/ → Codebase-wt-feat-auth   ← git worktree add (feature/auth dalı)
Codebase/ → Codebase-wt-feat-pay    ← git worktree add (feature/payment dalı)
```

Geleneksel kurulumlarda `.claude/` proje kökünde durur; her worktree oluşturulduğunda kopyalanır ve yapılandırma değişiklikleri senkronize olmaz. `Agentbase` ayrımı bu sorunu kökten çözer:

- **Tek yapılandırma, çoklu worktree** — Hook'lar, kurallar ve ajanlar her zaman aynı kalır.
- **İzole git geçmişi** — `Agentbase` dosyaları proje commit'lerine sızmaz.
- **Paralel oturumlar** — 4 terminal, 4 worktree, 4 ajan oturumu, tek `Agentbase`.

#### Hedef Worktree Seçimi

Öncelik sırasına göre üç yöntem:

| Yöntem | Komut | Kapsam |
| --- | --- | --- |
| **Çalışma zamanı geçersiz kılma** | `export AGENTIC_CODEBASE_DIR=/abs/path/Codebase-wt-feat-auth && claude` | Tek terminal/oturum — ortam değişkenini miras alan oturum bu yolu hedefler |
| **Worktree sembolik bağı** | `rm Codebase && ln -s /new/path Codebase` | Kalıcı, manifest değişmez — kök dizindeki aktif `Codebase` hedefini değiştirir |
| **Manifest güncellemesi** | `Docbase/agentic/project-manifest.yaml` → `project.structure` düzenle + `/workflow-update` çalıştır | Kalıcı, yeniden üretim gerekir — üretilen hook varsayılanlarını günceller |

**Pratikte:** aynı anda dört worktree üzerinde çalışmak için her terminalde farklı bir `AGENTIC_CODEBASE_DIR` tanımlamanız yeterlidir. Tek `Agentbase` üzerinden her hook doğru worktree'yi hedefler.

## Depoda Neler Var?

Ana bileşenler:

- `Agentbase/.claude/commands/bootstrap.md` — Kurulum akışını başlatan ana komut
- `Agentbase/templates/` — Çekirdek şablonlar ve modül tabanlı iskelet dosyalar
- `Agentbase/generate.js` — Manifest dosyasından deterministik içerik üreten betik
- `Agentbase/transform.js` — Çıktıları Gemini/Antigravity/Codex/Kimi/OpenCode/Cursor/Copilot formatlarına dönüştüren boru hattı
- `Agentbase/bin/init.js` — Çok dilli kod tabanı tespiti, mülakat ve manifest üretimi yapan terminal sihirbazı
- `Agentbase/bin/doctor.js` — Ön koşul, sınır sızıntısı, manifest sapması ve hedef senkronizasyonunu denetleyen sağlık aracı
- `Agentbase/bin/session-monitor.js` — Canlı oturum izleme panosu
- `Agentbase/tests/` — Üretim, dönüşüm, tanı ve hook davranışlarını doğrulayan kapsamlı test paketi

Not: Bu depodaki bazı komut dosyaları çekirdek şablon niteliğindedir. Asıl komut seti bootstrap tamamlandığında hedef projenin yapısına göre üretilir.

## Gereksinimler

- Bir ajan istemcisi (Claude Code, Codex, Gemini, Antigravity, Kimi, OpenCode, Cursor veya GitHub Copilot). Üretim motoru Claude zorunluluğu taşımaz.
- [Backlog.md CLI](https://github.com/MrLesk/Backlog.md) — `npm i -g backlog.md`
- Node.js 18+ ve npm
- `uv` ve Python 3.12+ — `basic-memory` MCP sunucusu için gereklidir
- [jq](https://jqlang.github.io/jq/) — JSON işleyici, Claude istemcisindeki hook kuralları için gereklidir (`brew install jq` veya `apt install jq`)
- [graphify](https://pypi.org/project/graphifyy/) — isteğe bağlı. Bootstrap otomatik kurmaz ve eksikliğinde hata vermez.
- Git 2.38+ — pre-push hook içindeki `git merge-tree --write-tree` çakışma kontrolü için gereklidir
- Docker CLI — Docker veya Coolify dağıtım modülü etkinse gereklidir (`docker build`, `docker compose`)
- [GitHub CLI (gh)](https://cli.github.com/) — isteğe bağlı, `release.js` tarafından GitHub Release oluşturmak için kullanılır

## Hızlı Başlangıç

### Mevcut bir projeye entegre etme

```bash
git clone https://github.com/bahattinyunus/agentic-workflow
cd agentic-workflow

# Codebase yer tutucusunu yalnızca boşsa kaldırın; içinde dosya varsa durun
rm -f Codebase/.gitkeep && rmdir Codebase
ln -s /proje/yolunuz Codebase

cd Agentbase
npm install
npm run init:yes
node generate.js ../Docbase/agentic/project-manifest.yaml --output-dir .
node transform.js ../Docbase/agentic/project-manifest.yaml --targets codex --source-dir . --output-dir .
npm run doctor
```

Bu adımlar ortak iş akışı gövdesini ve aynı görev, inceleme ve commit adımlarına sahip hedef istemci dosyalarını yazar. İhtiyacınıza göre `codex` yerine `gemini`, `antigravity`, `kimi`, `opencode`, `cursor` veya `copilot` verebilirsiniz. Claude uyarlayıcısındaki hook'lar diğer istemcilerde otomatik çalışmaz.

Claude istemcisinde alternatif olarak `claude` oturumu açıp `BOOTSTRAP_COMPLETE` çıktısını görene kadar `/bootstrap` çalıştırabilirsiniz. Bu mülakat yüzeyi `graphify` kurulumu yapmaz.

### Sıfırdan yeni proje başlatma (Greenfield)

```bash
git clone https://github.com/bahattinyunus/agentic-workflow
cd agentic-workflow

# Codebase dizinini boş bırakın — Bootstrap greenfield moduna geçecektir
rm -f Codebase/.gitkeep
cd Agentbase
npm install
npm run init:dry
```

Bootstrap boş bir `Codebase` algıladığında greenfield moduna geçer: teknoloji yığını seçimi ister, iş akışı dosyalarını üretir ve başlangıç iskelet komutlarını gösterir. Dizinde gerçek proje dosyaları bulunmamalıdır; `.gitkeep` ve `.DS_Store` yer tutucu olarak yok sayılırken README veya paket manifestleri mevcut proje modunu tetikler.

## Bootstrap Akışı

### İsteğe bağlı ön adım: `npm run init` (terminal dikişi)

Büyük projelerde tüm yapılandırma yükünü modele bırakmak eksik veya hatalı çıktılara yol açabilir. Bunu önlemek için deterministik kısım (kod tabanı tespiti + mülakat + manifest doğrulama + `generate.js`) terminale taşınmıştır:

```bash
cd Agentbase
npm run init            # etkileşimli sihirbaz (gerçek terminal)
npm run init:yes        # etkileşimsiz: otomatik tespit + varsayılanlar (CI/ajan)
npm run init:dry        # tespit raporu, diske hiçbir şey yazmaz
# veya: node bin/init.js --answers init-answers.yaml   # yanıt dosyasından tekrar çalıştırma
```

`init`, manifest dosyasını `templates/manifest.schema.js` ile doğrular ve `generate.js` çalıştırarak deterministik çıktıyı üretir.
Ardından `/bootstrap` çalıştırıldığında **SLIM PATH** devreye girer: tespit, mülakat ve manifest adımları atlanarak yalnızca anlatı (`CLAUDE_FILL`)
blokları aktif istemciye bırakılır. `init` çalıştırılmazsa `/bootstrap` tüm adımları kendisi yürütür.

### `/bootstrap` adımları

`/bootstrap` komutu aşağıdaki üst düzey adımları izler (`init` çalıştıysa 2–4. adımlar atlanır):

0. **Tamamlanma kapısı.** Claude istemcisinde doğrulama döngüsü `BOOTSTRAP_COMPLETE` görülene kadar 8. adımı yeniden kontrol edebilir. Diğer istemciler aynı adımları bu otomatik döngü olmadan yürütür.
1. **Ön koşul kontrolleri.** Backlog CLI, `Codebase/` erişimi ve önceki manifest varlığı denetlenir. `graphify` zorunlu koşul değildir; eksikliğinde kurulum devam eder.
2. **Kod tabanı analizi.** Proje tipi, dizin yapısı, alt projeler, paket yöneticisi, test araçları ve modül adayları çıkarılır.
3. **Aşamalı mülakat.** Proje temelleri, teknik tercihler, geliştirici profili ve alan kuralları netleştirilir.
4. **Manifest üretimi.** `Docbase/agentic/project-manifest.yaml` dosyası oluşturulur.
5. **Dosya üretimi.** Komutlar, ajanlar, hook'lar, kurallar ve destek dokümanları manifestten üretilir. Kök dokümanlar (`PROJECT.md`, `STACK.md`,
   `DEVELOPER.md`, `ARCHITECTURE.md`, `WORKFLOWS.md`, `CLAUDE.md`, `onboarding.md`) **Agentbase kök dizinine** yazılır; `.claude/` altına yazılması
   yasaktır. Böylece tüm modeller aynı kök bağlamı okuyabilir. Kök `CLAUDE.md` diğer dokümanları `@ import <dosya>.md` satırlarıyla içeri aktarır.
   Hedef istemciler seçildiyse `transform.js` kök bağlamı `GEMINI.md`, `AGENTS.md`, `.agents/...`, `.kimi/...`, `.opencode/...`, `.cursor/...` veya
   `.github/...` yüzeylerine dönüştürür. Codex seçildiyse ikinci bir Codex bootstrap çalıştırılmaz; isteğe bağlı `/codex-verify` yalnızca dönüşüm sonrası
   hedef yüzeyi doğrular.
6. **Backlog ilklendirmesi.** `Agentbase/backlog/` altında başlangıç görevleriyle backlog oluşturulur.
7. **Tamamlanma raporu.** Başlangıç rehberi (`onboarding.md`), eklenti önerileri ve git hook aktivasyon komutu gösterilir: `cd ../Codebase && git config core.hooksPath "$(realpath ../Agentbase/git-hooks/)"`
8. **Tamamlanma doğrulama kapısı.** Gate A-H + B2 + I kontrol seti (manifest, kök doküman yolları, kök `CLAUDE.md` içe aktarma zinciri, `.claude/` çalışma zamanı
   dosyaları, `.claude-ignore`, kalan `CLAUDE_FILL` işaretçisi olmaması, backlog ilklendirmesi, boş olmayan içerik, `Codebase` sızıntısı olmaması ve
   `basic-memory` kurulumu) kabuk testleriyle denetlenir. Başarılı olduğunda `BOOTSTRAP_COMPLETE` basılır.

Yeniden çalıştırmalar `overwrite`, `merge` ve `incremental` modlarını destekler; 8. adımdaki doğrulama kapısı her modda çalışır.

## Tanı ve Sağlık Kontrolü (`doctor`)

Çalışma alanının kurulum durumunu, sınır güvenliğini ve yapılandırma tutarlılığını istediğiniz an denetleyebilirsiniz:

```bash
cd Agentbase
npm run doctor          # İnsan okunabilir sağlık raporu
npm run doctor:json     # CI ve otomasyon için JSON çıktısı
node bin/doctor.js --strict   # Uyarı (warning) varsa da çıkış kodu 1 döndürür
```

`doctor` beş ana kategoriyi denetler:

1. **Ön koşullar:** Node.js >= 18, Git >= 2.38, `backlog`, `uv`, `basic-memory` ve isteğe bağlı `jq`, `gh`, `graphify` araçları.
2. **Çalışma alanı sınırları:** `Agentbase/`, `Codebase/`, `Docbase/` varlığı ve `Codebase/` içine sızmış yasaklı ajan yapılandırmaları (`.claude`, `CLAUDE.md`, `.mcp.json`, `.claude-ignore`).
3. **Manifest ve canlı sapma (drift):** `project-manifest.yaml` şema geçerliliği, doldurulmamış `CLAUDE_FILL` işaretçileri ve canlı `Codebase` taramasıyla modül/alt proje sapma analizi.
4. **Git hook sağlığı:** Kabuk hook betiklerinde CRLF satır sonu kontrolü ve `Codebase` üzerindeki `core.hooksPath` durumu.
5. **Çoklu istemci senkronizasyonu:** Manifestte tanımlı tüm hedef istemcilerin dönüştürülmüş dosya yüzeylerinin varlığı.

## Komutlar

Bootstrap tamamlandıktan sonra kullanılabilen komutlar aşağıdadır. Bu bölüm Claude Code eğik çizgi (`/`) komut yüzeyini açıklar; `transform.js` ile üretilen diğer istemci hedefleri aynı iş akışlarını dosya, beceri (skill) veya istem (prompt) olarak alır.

### /task-plan

Bir isteği derinlemesine analiz ederek backlog görevi oluşturur. Kod tabanını tarar, etkilenen dosyaları belirler, karmaşıklık puanını hesaplar, uygun model sınıfını önerir ve kabul kriterleriyle birlikte görevi yazar. Kapsam çok büyükse birden fazla göreve böler. Yalnızca görev oluşturur, kod yazmaz — uygulama `/task-hunter` komutuna bırakılır.

```
/task-plan "Kullanıcı profil sayfasına avatar yükleme ekle"
/task-plan "API hız sınırlaması (rate limiting) uygula"
```

### /task-plan-review

Tek satır kod yazılmadan önce backlog planını inceler. Üç ajan dosya yollarını, kabul kontrollerini ve kapsamı denetler. İsteğe bağlı dördüncü ajan güvenlik, şema, API veya canlıya çıkış planlarını sorgular. Planı yazan model kendi planına puan vermez; puan kartı yalnızca inceleme raporunda yer alır. Teslim edilen kod yine `/task-review` ile incelenir.

```
/task-plan-review 42
/task-plan-review task-42 task-43
/task-plan-review --status "To Do"
```

`/task-plan`, oluşturulan her yeni görev bu incelemeden geçmeden tamamlanmaz.

### /task-master

Açık tüm görevleri 4 boyutlu puanlama (Etki, Risk, Bağımlılık ve ters Karmaşıklık) ile önceliklendirir. Aşamalı bir çalışma planı üretir: Faz 1 kritik görevler, Faz 2 önemli görevler, Faz 3 planlı görevler ve insan müdahalesi gerektiren görevler için MANUAL fazı.

```
/task-master
```

### /task-hunter

Backlog'daki bir görevi otonom olarak uygular. Görev dosyasını okur, etkilenen dosyaları keşfeder, uygulama planı hazırlar, kodu yazar, testleri çalıştırır, commit alır ve görevi kapatır. Karmaşık görevlerde paralel çalışma için alt ajanlar başlatabilir. Tamamlandığında sıcak bağlam (hot-context) puanlamasıyla sıradaki en uygun görevi önerir.

```
/task-hunter 42          # Tek görev
/task-hunter 42,43,44    # Sıralı çoklu görev
/task-hunter auth        # Anahtar kelime ile görev arama
```

### /task-conductor

Birden fazla görevi fazlar halinde orkestre eder. Varsayılan davranış yalnızca plan üretmektir (`plan`); kod değişiklikleri ve backlog güncellemeleri
yalnızca açık `run` modunda gerçekleşir. Paralel yazma işlemleri izole worktree/dal gerektirir ve `all` modu ek olarak `--confirm-all` bayrağını
zorunlu tutar. Durum dosyasından kaldığı yerden devam edebilir ve bir fazda üst üste 3 hata oluşursa durur.

```
/task-conductor plan top 5                  # En yüksek öncelikli ilk 5 görevi planla
/task-conductor plan all                    # Tüm açık görevleri planla
/task-conductor plan 3,5,8                  # Belirli görev kimliklerini planla
/task-conductor plan keyword auth           # Anahtar kelimeyle eşleşen görevleri planla
/task-conductor run top 5 --max-parallel 2  # Korumalı paralel yürütme
/task-conductor run all --confirm-all       # Açık onayla tüm görevleri yürüt
/task-conductor resume                      # Kaldığı yerden devam et
/task-conductor status                      # Durum ve kilit bilgisini oku
/task-conductor abort                       # Aktif orkestrasyonu sonlandır
```

### /task-review

Son değişiklikleri 3+1 ajanla inceler: Code Reviewer genel kod kalitesini değerlendirir, Silent Failure Hunter sessiz hataları ve kusurlu hata yakalamayı
denetler, Regression Analyzer mevcut işlevselliğin bozulma riskini ölçer. Güvenlik, kimlik doğrulama, ödeme veya migrasyon değişikliklerinde 4. ajan
(Devils Advocate) saldırgan bakış açısıyla kırılma noktalarını analiz eder. Önceden var olan sorunlar "kapsam dışı" diyerek geçiştirilmez; backlog görevi
olarak kaydedilir.

```
/task-review                    # Son commit
/task-review abc1234            # Belirli commit
/task-review HEAD~3..HEAD       # Commit aralığı
```

### /auto-review

Diff tabanlı, döngü uyumlu ve tekrar çalıştırıldığında aynı farkı yeniden incelemeyen (idempotent) denetim komutu. Özet (hash) kontrolü yapar; MINOR bulguları doğrudan düzeltip commit eder, MAJOR bulgular için backlog görevi açar. Haricî `/loop` eklentileriyle periyodik çalıştırmaya uygundur ve kendi düzeltme commit'lerini sonraki turlarda tekrar incelemez.

```
/auto-review                    # Son commit
/auto-review abc1234            # Belirli commit
/auto-review HEAD~3..HEAD       # Commit aralığı
```

### /bug-hunter

Bir hatanın kök nedenini bulur ve düzeltir. Hata tanımını alır, ilgili dosyaları bulur, en fazla 3 hipotez üretip her birini test eder.
Kök neden bulunduğunda minimal düzeltmeyi uygular, regresyon testi yazar, commit alır ve backlog görevini oluşturup kapatır.
3 hipotez sınırı sonsuz arayışa girmeyi engeller; 3 denemede bulunamazsa bulguları raporlayıp durur.

```
/bug-hunter "Kullanıcı girişinden sonra profil sayfası 500 döndürüyor"
/bug-hunter "Bildirimler sayfası sonsuz döngüye giriyor"
```

### /bug-review

Bir hata düzeltmesini 3 farklı perspektiften inceler: düzeltmenin gerçekten kök nedeni hedefleyip hedeflemediğini, yeni sessiz hatalar üretip üretmediğini ve diğer alanları bozma riskini denetler. Sonsuz döngü koruması vardır (en fazla 1 iterasyon).

```
/bug-review                     # Son commit
/bug-review abc1234            # Belirli commit
/bug-review HEAD~2..HEAD        # Commit aralığı
```

### /deep-audit

Bir alan modülünü (auth, profile, payment, messaging vb.) tüm katmanlarda (API + Veritabanı + Mobil + Frontend) uçtan uca denetler. Bulguları sınıflandırarak basit olanları doğrudan düzeltir, karmaşık olanları backlog'a kaydeder.

```
/deep-audit auth        # auth modülünü denetle
/deep-audit profile     # profile modülünü denetle
/deep-audit payment     # payment modülünü denetle
```

### /workflow-update

Mevcut iş akışı yapılandırmasını `Codebase` dizininin güncel durumuyla karşılaştırır. Tam yeniden kurulum yapmaz; yalnızca değişen kısımları (yeni modül tespiti, kaldırılan bağımlılıklar, alt proje değişiklikleri) sapma raporu olarak sunar ve kullanıcı onayıyla artımlı olarak günceller.

```
/workflow-update          # Sapma raporu + onaylı güncelleme
```

### /codex-verify

`transform.js` çalıştıktan sonra Codex hedefi için isteğe bağlı doğrulama ve uyarlama adımı. Claude oturumunda `/codex-verify` komutu olarak,
Codex hedefinde ise `codex-verify` becerisi olarak üretilir. İkinci bir Codex bootstrap yoktur; bu komut manifest dosyasını, `.agents/skills/*/SKILL.md`
dosyalarını ve `AGENTS.md` içeriğini kontrol eder ve otomatik hook eşdeğerliği iddiasında bulunmaz.

```
/codex-verify
```

### /memorize

Oturumda öğrenilen yapısal bilgileri kalıcı hafızaya kaydeder. Rutin işlemleri değil, tekrarlama riski taşıyan bilgileri yazar: beklenmedik tuzaklar,
kullanıcı tercihleri, mimari kararlar, şaşırtıcı keşifler ve yeni araç notları. Her kayıt `Why` (neden önemli) ve `How to apply` (nasıl uygulanır)
alanlarını içerir. Kalıcı hafızada asla gizli anahtar, token, `.env` değeri veya kişisel veri saklamayın.

```
/memorize
```

### /session-status

Aktif, boşta ve kapalı tüm Claude Code oturumlarını tablo halinde gösterir. Her oturumun PID değerini, mevcut görevini, araç kullanım istatistiklerini, hata sayısını ve alt ajan durumunu listeler. Canlı pano için `node bin/session-monitor.js` kullanılır.

```
/session-status
```

### /deadcode

Projedeki kullanılmayan kodları tespit eder ve temizlik önerir. Çağrılmayan fonksiyonları, içe aktarılmayan modülleri ve ulaşılamayan dalları tarar. Her bulgu güven düzeyine göre sınıflandırılır: HIGH (hiçbir yerde referans yok), MEDIUM (yalnızca testlerden referans var), LOW (dinamik import/yansıma ile kullanılıyor olabilir).

```
/deadcode
/deadcode api/src/services/    # Belirli dizin
```

### /api-smoke

API uç noktalarını hızlıca doğrular. Canlıya çıkış sonrasında veya bağımsız olarak her an çalıştırılabilir. Temel URL adresini manifestten okur (veya özel URL kabul eder) ve kritik uç noktalarda duman (smoke) testleri koşar.

```
/api-smoke                               # Manifestteki varsayılan URL
/api-smoke staging                       # Staging ortamı
/api-smoke https://custom-url.com        # Özel URL
```

### Ajanlar

Bootstrap tarafından üretilen ve komutların otomatik olarak çağırdığı uzman ajanlar:

| Ajan | Rol |
|-------|------|
| `code-review` | Genel kod kalitesi ve desen uyumluluğu |
| `silent-failure-hunter` | Sessiz hatalar, yutulan istisnalar ve hatalı geri dönüşler |
| `regression-analyzer` | Mevcut işlevselliği bozma riski analizi |
| `devils-advocate` | Güvenlik/kimlik doğrulama/ödeme değişiklikleri için saldırgan perspektif (koşullu) |
| `frontend-expert` | Frontend mimarisi ve performans kararları |
| `backend-expert` | Backend API tasarımı ve veritabanı kararları |
| `mobile-expert` | Mobil platforma özgü mimari kararlar |
| `service-documentation` | Değişiklik sonrası dokümantasyon güncelleme önerileri |

### Modüler Komutlar

Bootstrap tarafından tespit edilen modüllere göre üretilen ve her projede bulunmayan ek komutlar (çakışmayı önlemek için `/{variant}-{command}` ön eki kullanılır):

| Komut | Modül | Ne Yapar? |
|---------|--------|-------------|
| `/docker-pre-deploy`, `/coolify-pre-deploy`, `/vercel-pre-deploy` | Deploy | Canlıya çıkış öncesi kontrol. Docker/Coolify: derleme, test, migrasyon, ortam senkronizasyonu, imaj inşası. Vercel: TypeScript, derleme, ortam senkronizasyonu, edge-runtime. PASS/FAIL/WARN raporu üretir. |
| `/docker-post-deploy`, `/coolify-post-deploy` | Deploy | Canlıya çıkış sonrası doğrulama: sağlık kontrolü, duman testi ve geri alma rehberi. Sunucusuz mimari nedeniyle Vercel için üretilmez. |
| `/security-idor-scan` | Security | API uç noktalarında IDOR güvenlik açığı taraması — 5 noktalı kontrol matrisi. |
| `/monorepo-review-module <ad>` | Monorepo | Bir modülü uçtan uca denetler — 4 paralel ajan, katmanlar arası analiz. |

## Canlı Oturum İzleme

Paralel çalışan birden fazla Claude Code oturumunu terminal panosundan canlı izleyin.

**Ön koşul:** Bootstrap tamamlandığında `session-tracker` hook'u `.claude/hooks/` altına kopyalanır ve her araç çağrısında oturum durumunu `.claude/tracking/sessions/` dizinine yazar. Pano bu dosyaları okur:

```bash
cd Agentbase && node bin/session-monitor.js
```

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ AGENTIC WORKFLOW  [Timeline] [Agent Radar]  2 active 1 idle 17:05           │
├──────────────────────────────────────────────────────────────────────────────┤
│ › ● 45012  TASK-24 Merge conflict management  [implement]  42min            │
│   Action: Edited workflow-lifecycle.skeleton.md                             │
│   Backlog: In Progress · high · AC 1/2  |  no wait  |  err 0  |  mates 1   │
│                                                                              │
│   ○ 45078  TASK-11 Auto-review loop  [waiting]  18min                       │
│   Action: Test failed: npm test                                             │
│   Backlog: In Progress · medium · AC 2/5  |  wait test  |  err 1           │
├──────────────────────────────────────────────────────────────────────────────┤
│ Tab Switch  j/k Select  Enter Detail  c Toggle closed  h Help  q Quit       │
└──────────────────────────────────────────────────────────────────────────────┘
```

- Varsayılan `Timeline` görünümü ajan odaklıdır: hangi ajanın hangi görevde, hangi aşamada olduğunu ve neden beklediğini gösterir.
- `Tab` tuşuyla `Agent Radar` görünümüne geçilir: yoğun tablo + olay akışı.
- Oturum durumu yerel `backlog/` dosyalarıyla zenginleştirilir; görev durumu, öncelik, bağımlılık ve kabul kriteri ilerlemesi gösterilir.
- Sıfır haricî bağımlılık — saf Node.js ve ANSI kaçış kodları.

## Desteklenen Modül Aileleri

Şablon sistemi modülerdir ve yalnızca tespit edilen teknoloji aileleri için içerik üretir:

### Birinci Sınıf Destek

Bu yığınlar için Bootstrap çerçeveye özgü hook'lar, kurallar ve koruma mekanizmaları üretir (`init` sırasında da otomatik etkinleştirilir):

- **ORM:** Prisma, Eloquent, Django ORM, TypeORM
- **Deploy:** Docker, Coolify, Vercel
- **Backend:** Express, Fastify, NestJS, Laravel, CodeIgniter 4, Django, FastAPI
- **Frontend:** Next.js, React SPA, saf HTML/CSS/JS
- **Mobil:** Expo, React Native, Flutter
- **Bilgi grafiği:** Graphify — isteğe bağlı modül. Yalnızca seçildiğinde üretilir; CLI kurulumu zorunlu değildir.
- **Ek modüller:** Monorepo (`package.json` workspaces, `pnpm-workspace.yaml`, Cargo workspaces), güvenlik taraması, CI/CD (GitHub Actions, GitLab CI), izleme (Sentry, Datadog), API dokümantasyonu (OpenAPI, GraphQL)

### Genel (Generic) Bootstrap Desteği

Aşağıdaki yığınlar otomatik tespit edilip manifeste yazılır; ancak çerçeveye özel hook/kural şablonları yerine çekirdek iş akışı komutları ve genel korumalar (gizli anahtar taraması, kilit dosyası koruması vb.) üretilir:

- **Frontend:** Vue, Svelte
- **Backend / Sistem Dilleri:** Flask, Go (`go.mod`), Rust (`Cargo.toml`), Java/Kotlin (`pom.xml`, `build.gradle`, `build.gradle.kts`)
- **ORM:** Sequelize, Drizzle, SQLAlchemy, GORM, Diesel, SeaORM, Hibernate

## Çoklu İstemci Dönüşümü (Multi-CLI Transform)

`transform.js` ile `.claude/` çıktıları diğer istemci ve IDE ajan formatlarına dönüştürülür. Hedef araçlar bootstrap sırasında seçilebilir veya doğrudan `--targets` bayrağıyla çalıştırılabilir:

```bash
cd Agentbase && node transform.js ../Docbase/agentic/project-manifest.yaml --targets gemini,antigravity,codex,kimi,opencode,cursor,copilot --source-dir . --output-dir .
```

| Hedef İstemci | Komut / İstem Formatı | Ajan Formatı | Bağlam / Kural Dosyası |
|-----------|--------------|---------------|----------------|
| **Gemini CLI** | `.gemini/commands/*.toml` | `.gemini/agents/*.md` | `GEMINI.md` |
| **Antigravity 2.0** | `.agents/workflows/*.md` | `.agents/skills/*/SKILL.md` | `GEMINI.md` + `.agents/rules/*.md` |
| **Codex CLI** | `.agents/skills/*/SKILL.md` | — | `AGENTS.md` |
| **Kimi CLI** | `.kimi/skills/*/SKILL.md` | `.kimi/agents/*.yaml` | `default.yaml` üzerinden `.kimi/agents/default-prompt.md` |
| **OpenCode** | `.opencode/skills/*/SKILL.md` | `.opencode/agents/*.md` | `.opencode/AGENTS.md` |
| **Cursor** | `.cursor/commands/*.md` | `.cursor/agents/*.md` | `AGENTS.md` + `.cursor/rules/*.mdc` |
| **GitHub Copilot** | `.github/prompts/*.prompt.md` | `.github/agents/*.agent.md` | `.github/copilot-instructions.md` |

Dönüşüm süreci `.claude/` çıktısını ana kaynak olarak alır ve hedef aracın formatına uyarlar: çağırma sözdizimi (`/` → `$`, `@`, `/skill:` vb.), dosya yolu referansları ve TOML/YAML/MDC/Markdown serileştirmeleri otomatik yapılır. `generate.js` çıktısı değiştirilmez; dönüşüm üretim sonrasında ayrı bir geçiş olarak çalışır.

Antigravity hedefi Gemini CLI hedefinden ayrıdır: Gemini `.gemini/commands/*.toml` alırken, Antigravity 2.0 komutları `.agents/workflows/*.md`, ajanları `.agents/skills/*/SKILL.md` ve kuralları `.agents/rules/*.md` olarak alır.

Codex için çıktı `Agentbase/.agents/skills/*/SKILL.md` ve `Agentbase/AGENTS.md` dosyalarıdır. İkinci bir Codex bootstrap yoktur:
`manifest.targets` içindeki `codex` değeri mevcut çıktının Codex için dönüştürülmesi anlamına gelir. Codex hedefi bir komut çalışma zamanı değil,
beceri/bağlam (skill/context) yüzeyidir; yerel eğik çizgi komutu garantisi verilmez ve otomatik hook eşdeğerliği iddia edilmez.
Dönüşüm sonrasında isteğe bağlı `/codex-verify` komutuyla beceri üstbilgileri ve yol uyarlamaları doğrulanabilir.

## Üretimde Kanıtlanmış Desenler

Bu şablondaki her kural gerçek bir üretim deneyiminden doğmuştur:

| Desen | Hikâyesi |
|---------|-------|
| `prisma db push` yasağı | Üretim ortamında 7 tablo ve 3 sütun kaybı |
| 3 hipotez sınırı | Sonsuz kök neden arayışının önlenmesi |
| 4 boyutlu puanlama | Tutarlı ve tekrarlanabilir görev önceliklendirme |
| 3+1 ajan paralel inceleme | Tek ajanın kaçırdığı sessiz hataları yakalama ve güvenlik değişikliklerinde saldırgan bakış açısı |
| Faz tabanlı orkestrasyon | İzole worktree/dal korumalı, önce plan üreten çoklu görev yürütmesi |
| Hata kaskad tablosu | Aynı hatada 10+ kez tekrar deneme döngüsüne girilmesinin önlenmesi |
| Yıkıcı migrasyon tespiti | `DROP TABLE` ifadelerinin fark edilmeden üretime çıkmasının engellenmesi |
| `db-migration-discipline` | Şema değişikliklerinde migrasyon dosyası, dry-run, geri alma betiği ve yıkıcı SQL taramasının zorunlu kılınması |
| Önceden var olan bulgu kuralı | Güvenlik açıklarının "kapsam dışı" denilerek göz ardı edilmesinin önlenmesi |

## Geliştirme ve Doğrulama

```bash
cd Agentbase && npm test                                                    # Tam test paketi
cd Agentbase && npm run doctor                                              # Çalışma alanı sağlık raporu
cd Agentbase && node bin/session-monitor.js                                 # Canlı oturum izleme

# Bootstrap sonrasında — manifest üretildikten sonra çalışır:
cd Agentbase && node generate.js ../Docbase/agentic/project-manifest.yaml --dry-run  # Dry run
cd Agentbase && node transform.js ../Docbase/agentic/project-manifest.yaml --targets gemini,codex,cursor,copilot --dry-run  # İstemci dönüşümü
```

### Sürümleme ve CHANGELOG

```bash
cd Agentbase && node bin/release.js auto            # Otomatik: commit geçmişinden sürüm artış tipini belirle
cd Agentbase && node bin/release.js patch           # Manuel: yama sürümü (1.2.3 → 1.2.4)
cd Agentbase && node bin/release.js minor           # Manuel: küçük sürüm (1.2.3 → 1.3.0)
cd Agentbase && node bin/release.js major           # Manuel: büyük sürüm (1.2.3 → 2.0.0)
cd Agentbase && node bin/release.js auto --dry-run  # Dry run (dosya değişikliği yapmaz)
```

`release.js` sırasıyla şu adımları yürütür: sürüm artışı → CHANGELOG üretimi → commit → etiket (tag) → push → GitHub Release oluşturma (`gh` CLI kurulu değilse atlanır).

GitHub Actions tarafında akış iki aşamalıdır: `main` dalına yapılan push `auto-release.yml` iş akışını çalıştırarak sürüm artışını hesaplar ve etiketi oluşturur; oluşan `v*` etiketi ise `changelog.yml` iş akışını tetikleyerek güncel `CHANGELOG.md` dosyasını `main` dalına geri yazar (`[Unreleased]` bölümü korunur).

```bash
cd Agentbase && node bin/changelog.js --all          # Tüm etiketlerden CHANGELOG üret
cd Agentbase && node bin/changelog.js --from v1.0.0  # Belirli etiketten itibaren üret
cd Agentbase && node bin/changelog.js --release v2.0.0 --dry-run  # Dry run
```

## Katkıda Bulunma

Katkı yönergeleri için [CONTRIBUTING.md](CONTRIBUTING.md) dosyasına göz atın.

## Güvenlik

Güvenlik açığı bildirimleri için [SECURITY.md](SECURITY.md) dosyasını inceleyin. Lütfen herkese açık bir issue **açmayın** — bildirimlerinizi hello@varien.software adresine iletin.

## Lisans

Bu proje [MIT](LICENSE) lisansı ile lisanslanmıştır. Telif Hakkı (c) 2026 Varien Software.
