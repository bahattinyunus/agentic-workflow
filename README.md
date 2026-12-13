<div align="center">

![Agentic Workflow banner](Docbase/assets/agentic-workflow-banner.png)

# ⚡ Agentic Workflow

### Çok İstemcili Otonom Yazılım Mühendisliği Kontrol Düzlemi ve İş Akışı Derleyicisi

**Tek merkezî mimari. 10 yapay zekâ kodlama istemcisi. Sıfır kod tabanı kirliliği. Tam deterministik üretim.**

[![Tests](https://img.shields.io/github/actions/workflow/status/bahattinyunus/agentic-workflow/test.yml?style=for-the-badge&label=TESTLER&logo=github)](https://github.com/bahattinyunus/agentic-workflow/actions/workflows/test.yml)
[![Release](https://img.shields.io/github/v/release/bahattinyunus/agentic-workflow?style=for-the-badge&label=SÜRÜM&color=7c3aed)](https://github.com/bahattinyunus/agentic-workflow/releases)
[![Node](https://img.shields.io/badge/NODE-%3E%3D18.0-339933?style=for-the-badge&logo=node.js&logoColor=white)](Agentbase/package.json)
[![AI Hosts](https://img.shields.io/badge/AI_İSTEMCİ-10_HEDEF-0ea5e9?style=for-the-badge)](#çoklu-istemci-dönüşümü-10-hedef)
[![License: MIT](https://img.shields.io/badge/LİSANS-MIT-f59e0b?style=for-the-badge)](LICENSE)
[![GitHub Stars](https://img.shields.io/github/stars/bahattinyunus/agentic-workflow?style=for-the-badge&label=YILDIZ&color=eab308)](https://github.com/bahattinyunus/agentic-workflow)

[**Mimari**](#temel-yaklaşım-ve-mimari) ·
[**Hızlı Başlangıç**](#hızlı-başlangıç) ·
[**Birleşik CLI**](#birleşik-kontrol-merkezi-agentic-cli) ·
[**10 AI İstemci**](#çoklu-istemci-dönüşümü-10-hedef) ·
[**Risk Radarı**](#kod-tabanı-risk-ve-mimari-radarı-radar) ·
[**Worktree Motoru**](#worktree-avantajı-ve-paralel-orkestrasyon) ·
[**Komut Cephaneliği**](#komut-cephaneliği)

</div>

---

> [!IMPORTANT]
> Bu platform iki çekirdek bağımlılık üzerine inşa edilmiştir:
> - **[Backlog.md](https://github.com/MrLesk/Backlog.md)** — tüm görev yaşam döngüsü (planlama, önceliklendirme, uygulama, inceleme, kapatma) Backlog.md CLI üzerinden yürütülür.
> - **[basic-memory](https://github.com/basicmachines-co/basic-memory)** — paylaşımlı ajan hafıza katmanı ve bu şablonun kaydettiği tek MCP sunucusu. Tüm istemciler MCP üzerinden aynı `Docbase/memory/` kasasına bağlanır.
>   Kalıcı hafızada asla gizli anahtar (secret), token, `.env` değeri veya kişisel veri (PII) saklamayın; yazmadan önce maskeleyin. `uv` (Python paket yöneticisi) ve Python 3.12+ gerektirir.
>
> **[graphify](https://pypi.org/project/graphifyy/)** isteğe bağlıdır. Bootstrap onu otomatik kurmaz ve kurulu olmadığında hata vermez. Yalnızca bilgi grafiği modülünü kullanmak istiyorsanız etkinleştirin.
>
> `Backlog.md` ve `uv` araçlarını kendiniz kurun; `basic-memory` eksikse Bootstrap kurulumda tamamlar.

**Agentic Workflow**, yazılım geliştirme yaşam döngüsünü uçtan uca disipline eden çok istemcili bir otonom mühendislik kontrol düzlemidir:
görevi analiz eder, kod yazılmadan planı denetler, izole biçimde uygular, **3+1 uzman ajanla** farkları (diff) inceler ve commit alır.
Claude yalnızca desteklenen istemcilerden biridir, ürünün kendisi değildir.
**Claude Code, Gemini CLI, Antigravity 2.0, Codex CLI, Kimi CLI, OpenCode, Cursor, GitHub Copilot, Windsurf ve Cline** aynı görev, inceleme ve commit
disiplinini paylaşır. `settings.json` içindeki çalışma zamanı hook'ları yalnızca Claude Code üzerinde otomatik tetiklenir; diğer istemciler bu hook'ları
kendiliğinden yürütmez.

---

## Neden Agentic Workflow?

| Kriter | Geleneksel AI Kurulumları | ⚡ Agentic Workflow Kontrol Düzlemi |
| --- | --- | --- |
| **Kod Tabanı Hijyeni** | `.claude/`, `.cursor/`, `AGENTS.md` proje kökünü kirletir | Tüm ajan yapılandırması `Agentbase/` içinde yaşar; `Codebase/` %100 temiz kalır |
| **İstemci Bağımlılığı** | Tek araca kilitli kurallar ve komutlar | Tek kaynaktan **10 farklı AI istemcisine** deterministik derleme (`transform.js`) |
| **Paralel Geliştirme** | Her git worktree kopyasında dağılan kurallar | Tek merkezî `Agentbase`, sınırsız paralel `Codebase-wt-*` worktree (`agentic worktree`) |
| **Kalite ve Güvenlik** | Tek modelin kendi yazdığı kodu onaylaması | Plan incelemesi + **3+1 ajan** kod denetimi + yıkıcı migrasyon ve gizli anahtar kalkanları |
| **Mimari Görünürlük** | Körlemesine dosya düzenleme | Statik **Risk Radarı** (`0-100` skor), **5 katmanlı Doktor** ve **Canlı TUI Pano** |
| **Teslimat Modeli** | Müşteri deposunda kalan yapay zekâ artıkları | **İki-Repo Teslimat Modeli** ile müşteriye sıfır iz bırakan saf kod teslimi |

---

## Temel Yaklaşım ve Mimari

Platform, ajan beynini (`Agentbase`), ürün kodunu (`Codebase`) ve kurumsal hafızayı (`Docbase`) fiziksel olarak birbirinden ayırır:

```mermaid
flowchart TB
    subgraph Control["🧠 Agentbase/ (Kontrol Düzlemi ve Derleyici)"]
        CLI["⚡ agentic Birleşik CLI\ninit · doctor · radar · worktree · stats"]
        GEN["generate.js\nDeterministik İskelet Derleyici"]
        TR["transform.js\n10 İstemcili Evrensel Uyarlayıcı"]
        BL["Agentbase/backlog/\nBacklog.md Görev Yaşam Döngüsü"]
        CLI --> GEN --> TR
    end

    subgraph Knowledge["📚 Docbase/ (Manifest ve Ortak Hafıza)"]
        MAN["Docbase/agentic/project-manifest.yaml\nTek Doğruluk Kaynağı"]
        MEM["Docbase/memory/\nbasic-memory MCP Ortak Bilgi Kasası"]
    end

    subgraph Product["🚀 Codebase/ (Saf Ürün Kodu — Sıfır AI İzi)"]
        MAIN["Codebase/\nAna Git Deposu"]
        WT1["Codebase-wt-feat-auth/\nİzole Worktree #1"]
        WT2["Codebase-wt-feat-pay/\nİzole Worktree #2"]
    end

    MAN --> GEN
    Control <-->|"MCP (Okuma/Yazma)"| MEM
    Control -->|"resolveCodebaseRoot()"| MAIN
    Control -->|"AGENTIC_CODEBASE_DIR"| WT1
    Control -->|"AGENTIC_CODEBASE_DIR"| WT2
```

| Çalışma Alanı | Rol ve Sorumluluk |
| --- | --- |
| `Agentbase/` | Şablonlar, üretim motoru, birleşik `agentic` CLI, tanı araçları, hook'lar ve istemci uyarlayıcıları |
| `Agentbase/backlog/` | Görev yaşam döngüsü — Backlog.md CLI ile yönetilen aktif ve tamamlanan görevler |
| `Codebase/` | Üzerinde çalışılan gerçek ürün kaynak kodu (tüm git commit/dal işlemleri yalnızca burada çalışır) |
| `Docbase/agentic/` | Bootstrap veya `init` tarafından üretilen şema doğrulamalı `project-manifest.yaml` |
| `Docbase/memory/` | Tüm AI istemcilerinin MCP üzerinden paylaştığı kalıcı Markdown bilgi grafiği |

Not: Bu şablon deposu kendi mimari karar kayıtlarını kök `backlog/` dizininde tutar; hedef proje için üretilen görev listesi her zaman `Agentbase/backlog/` altında yaşar.

### Taşınabilir Disiplinler ve Çekirdek Döngü

1. Tamamlanan ve hassas veri içermeyen işleri aynı oturumda sormadan commit edin. Kullanıcı açıkça istemedikçe push yapmayın.
2. İş akışı zinciri kırıldığında (hook reddi, yol/dizin hatası, backlog CLI hatası veya zinciri durduran MCP/araç hatası), durumu mutlaka bir backlog kaydı olarak açın.
3. Yanlışlanabilir bir ölçüm olmadan kök neden, sayısal eşik veya bir düzeltmenin çalıştığı iddiasında bulunmayın; ölçülmemiş her noktayı etiketleyin.
4. Her kabul kriteri bir kanıt sınıfı ve bir sahip belirtir. Yalnızca insan onayına dayalı maddeler ajan için tek başına kapanış kapısı olamaz.
5. Alt ajana (subagent), yalnızca üst oturumda bulunan bir aracı çağırmasını söylemeyin.

```mermaid
flowchart LR
    P["1. /task-plan\nDerin Analiz"] --> PR["2. /task-plan-review\n3+1 Ajan Plan Kapısı"]
    PR --> H["3. /task-hunter\nİzole Uygulama + Test"]
    H --> R["4. /task-review\nKalite · Sessiz Hata · Regresyon"]
    R --> C["5. Git Hook Kalkanı\nTemiz Commit"]
```

### İki-Repo Teslimat Modeli

`Agentbase/Codebase/Docbase` ayrımı, alt modül (submodule) karmaşası olmadan kurumsal **iki ayrı git deposu** modelini destekler:

- **Üst kök (proje kökü)** geliştiricinin kendi özel iş akışı deposu olabilir; `Agentbase/` ve `Docbase/` dizinlerini sürümler ve `.gitignore` ile `Codebase/` dizinini dışarıda tutar.
- **`Codebase/`** kendi bağımsız git deposudur ve müşteriye veya üretim hattına **ayrı olarak** teslim edilir.

Sonuç olarak geliştirici üst kök depoyu klonlar ve `Codebase` deposunu **ayrı olarak** klonlar veya sembolik bağ (symlink) ile bağlar; müşteri ise yalnızca `Codebase` deposunu alır ve içeride hiçbir yapay zekâ yapılandırma izi görmez.

---

## Birleşik Kontrol Merkezi (`agentic` CLI)

Tüm mühendislik motorları sıfır haricî çalışma zamanı bağımlılığıyla tek bir ana komut altında birleştirilmiştir:

```bash
cd Agentbase && node bin/agentic.js --help
```

```text
┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓
┃  ⚡ AGENTIC WORKFLOW CLI v2.6.0                                      ┃
┃  Multi-Host Autonomous Software Engineering Control Plane            ┃
┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛

  Core Commands:
    init         Polyglot codebase detection, interview & manifest assembly
    generate     Deterministic workflow skeleton compiler
    transform    Universal multi-host adapter pipeline (10 AI hosts)
    doctor       5-layer workspace boundary, drift & prerequisite audit
    radar        Static architecture complexity, test & security risk scanner
    worktree     Parallel git worktree orchestrator (list/create/env/remove)
    stats        Multi-session agent telemetry & backlog velocity analytics
    monitor      Live ANSI terminal dashboard for parallel agent sessions
    import-ai    Migrate legacy AI configs out of Codebase into Agentbase
    targets      List all 10 supported AI coding hosts & output surfaces
```

| Komut | NPM Kısayolu | Ne Yapar? |
| --- | --- | --- |
| `node bin/agentic.js init` | `npm run init` | Çok dilli kod tabanını tarar, mülakatı yürütür, şemayı doğrular ve deterministik üretimi tamamlar |
| `node bin/agentic.js doctor` | `npm run doctor` | Ön koşulları, `Codebase` sızıntılarını, manifest sapmasını ve LF satır sonlarını denetler |
| `node bin/agentic.js radar` | `npm run radar` | `0-100` mimari sağlık puanı, karmaşıklık sıcak noktaları ve güvenlik yüzeyi raporu üretir |
| `node bin/agentic.js worktree` | `npm run worktree` | Paralel `Codebase-wt-*` worktree oluşturur, hook'ları bağlar ve kabuk komutlarını üretir |
| `node bin/agentic.js stats` | `npm run stats` | Oturum telemetrisini, araç dağılımını, hata oranını ve backlog tamamlanma hızını özetler |
| `node bin/agentic.js monitor` | `npm run monitor` | Paralel çalışan ajan oturumlarını canlı ANSI terminal panosunda izler |
| `node bin/agentic.js targets` | — | Desteklenen 10 yapay zekâ istemcisini ve ürettikleri dosya yüzeylerini listeler |

---

## Hızlı Başlangıç

### Gereksinimler

- Bir yapay zekâ istemcisi (Claude Code, Gemini, Antigravity, Codex, Kimi, OpenCode, Cursor, Copilot, Windsurf veya Cline)
- **Node.js 18+** ve npm
- **[Backlog.md CLI](https://github.com/MrLesk/Backlog.md)** — `npm i -g backlog.md`
- **`uv` ve Python 3.12+** — `basic-memory` MCP sunucusu için gereklidir
- **Git 2.38+** — pre-push çakışma kontrolü (`git merge-tree --write-tree`) için gereklidir
- **İsteğe bağlı:** `jq` (Claude çalışma zamanı hook kuralları için), `docker` (Docker/Coolify modülleri için), `gh` (GitHub Release otomasyonu için), `graphify` (bilgi grafiği modülü için)

### 1. Mevcut Bir Projeye Entegre Etme

```bash
git clone https://github.com/bahattinyunus/agentic-workflow
cd agentic-workflow

# Codebase yer tutucusunu yalnızca boşsa kaldırın; içinde dosya varsa durun
rm -f Codebase/.gitkeep && rmdir Codebase
ln -s /proje/yolunuz Codebase

cd Agentbase
npm install
npm run init:yes
node transform.js ../Docbase/agentic/project-manifest.yaml --targets cursor,copilot,codex --source-dir . --output-dir .
npm run doctor
npm run radar
```

Claude istemcisinde ayrıca `claude` oturumu açarak `BOOTSTRAP_COMPLETE` çıktısını görene kadar `/bootstrap` komutunu çalıştırabilir ve anlatı (`CLAUDE_FILL`) bloklarını projenize özel doldurtabilirsiniz.

### 2. Sıfırdan Yeni Proje Başlatma (Greenfield)

```bash
git clone https://github.com/bahattinyunus/agentic-workflow
cd agentic-workflow

# Codebase dizinini boş bırakın — sistem otomatik olarak greenfield moduna geçer
rm -f Codebase/.gitkeep
cd Agentbase
npm install
npm run init:dry
```

Bootstrap boş bir `Codebase` algıladığında greenfield moduna geçer: yığın tercihlerini sorar, iş akışı dosyalarını üretir ve proje iskeleti kurulum komutlarını sunar. `.gitkeep` ve `.DS_Store` yer tutucu olarak yok sayılırken gerçek proje dosyaları mevcut proje modunu başlatır.

---

## Kod Tabanı Risk ve Mimari Radarı (`radar`)

`Codebase/` üzerinde hiçbir dosyayı değiştirmeden saniyeler içinde statik karmaşıklık, test topolojisi, güvenlik yüzeyi ve teknik borç analizi çalıştırın:

```bash
cd Agentbase
npm run radar                                    # ANSI terminal skor kartı
npm run radar:json                               # CI/otomasyon için JSON çıktısı
node bin/radar.js --markdown ../Docbase/radar.md --fail-under 80   # Kalite kapısı + Markdown rapor
```

```text
┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓
┃  AGENTIC RADAR — Codebase Health & Risk Scorecard   [94/100 · A+]    ┃
┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛
  Files:  128 total (84 source / 44 test · ratio 0.52x)
  LOC:    14,820 source + 6,410 test
  God files (>500 LOC): 0
  [Security Surface]  critical: 0  |  high: 0  |  medium: 0
```

- **Karmaşıklık Sıcak Noktaları:** Dallanma yoğunluğu ve satır sayısına göre en riskli dosyaları ve `>500 LOC` dev dosyaları sıralar.
- **Güvenlik Yüzeyi Taraması:** Gömülü API anahtarlarını (`sk-*`, `AKIA*`, `ghp_*`, özel anahtarlar), `eval()`, `shell: true`, kaçışsız HTML (`dangerouslySetInnerHTML`, `v-html`, `{@html}`) ve ham SQL kalıplarını satır numarasıyla yakalar.
- **Test Topolojisi ve Teknik Borç:** Kaynak/test dosya oranını ölçer; `TODO/FIXME`, `@ts-ignore` ve `eslint-disable` bastırmalarını haritalar.

---

## Tanı ve Sağlık Doktoru (`doctor`)

Kurulum bütünlüğünü, dizin sınırlarını ve yapılandırma sapmasını tek komutla denetleyin:

```bash
cd Agentbase
npm run doctor                # 5 katmanlı sağlık raporu
npm run doctor:json           # Yapılandırılmış JSON çıktısı
node bin/doctor.js --strict   # Uyarı (warning) varsa da çıkış kodu 1 üretir
```

1. **Ön Koşullar:** Node.js, Git `>= 2.38`, `backlog`, `uv`, `basic-memory` ve isteğe bağlı CLI araçları.
2. **Sınır ve Sızıntı Kalkanı:** `Codebase/` içine sızmış yasaklı `.claude/`, `CLAUDE.md`, `.mcp.json` veya `.claude-ignore` dosyalarını yakalar.
3. **Manifest ve Canlı Sapma (Drift):** `project-manifest.yaml` şemasını doğrular, kalan `CLAUDE_FILL` bloklarını ve canlı kod tabanı farklarını bildirir.
4. **Git Hook Sağlığı:** Kabuk betiklerinde CRLF satır sonu bozulmalarını ve `core.hooksPath` bağlantısını kontrol eder.
5. **İstemci Senkronizasyonu:** Seçili tüm hedef AI istemcilerinin dönüştürülmüş çıktılarının tam olduğunu doğrular.

---

## Worktree Avantajı ve Paralel Orkestrasyon

### Worktree Avantajı

`Agentbase/Codebase` ayrımı git worktree ile gerçek paralel mühendisliği mümkün kılar. Hedef `Codebase` yolu **tek bir sözleşme** üzerinden çözülür: `Agentbase/.claude/hooks/shared-hook-utils.js` içindeki `resolveCodebaseRoot()` fonksiyonu her hook tarafından çağrılır (`process.env.AGENTIC_CODEBASE_DIR` > `manifest.project.structure` > `../Codebase`).

```text
Agentbase/                        ← SABİT MERKEZ — tüm worktree'ler aynı kuralları paylaşır
├── .claude/commands/
├── .claude/hooks/shared-hook-utils.js   ← resolveCodebaseRoot()
└── bin/worktree.js                      ← Otomatik worktree orkestratörü

Codebase/                         ← Ana dal (main)
Codebase-wt-feat-auth/            ← 1. paralel ajan oturumu (feat/auth)
Codebase-wt-feat-billing/         ← 2. paralel ajan oturumu (feat/billing)
```

`worktree` CLI aracıyla tek komutla yeni paralel geliştirme alanı açabilir, hook'ları otomatik bağlayabilir ve kabuk aktivasyon komutunu alabilirsiniz:

```bash
cd Agentbase
node bin/worktree.js create feat/auth            # ../Codebase-wt-feat-auth oluşturur + hook bağlar
node bin/worktree.js list                        # Aktif worktree listesi ve temiz/kirli durumu
node bin/worktree.js env feat-auth --shell powershell
node bin/worktree.js remove feat-auth            # Güvenli temizlik (ana Codebase silinmeye karşı korumalıdır)
```

#### Hedef Worktree Seçimi

| Yöntem | Komut | Kapsam |
| --- | --- | --- |
| **Çalışma zamanı geçersiz kılma** | `export AGENTIC_CODEBASE_DIR=/abs/path/Codebase-wt-feat-auth && claude` | Tek terminal/oturum — ortam değişkenini miras alan oturum bu yolu hedefler |
| **Worktree sembolik bağı** | `rm Codebase && ln -s /new/path Codebase` | Kalıcı, manifest değişmez — kök dizindeki aktif `Codebase` hedefini değiştirir |
| **Manifest güncellemesi** | `Docbase/agentic/project-manifest.yaml` → `project.structure` düzenle + `/workflow-update` çalıştır | Kalıcı, yeniden üretim gerekir — üretilen hook varsayılanlarını günceller |

---

## Çoklu İstemci Dönüşümü (10 Hedef)

`transform.js` boru hattı `.claude/` kanonik çıktısını tek komutla **9 ek AI kodlama istemcisine** (toplam 10 hedef yüzey) dönüştürür:

```bash
cd Agentbase && node transform.js ../Docbase/agentic/project-manifest.yaml --targets gemini,antigravity,codex,kimi,opencode,cursor,copilot,windsurf,cline --source-dir . --output-dir .
```

| Hedef İstemci | Komut / İş Akışı Yüzeyi | Ajan Yüzeyi | Bağlam ve Kural Yüzeyi |
| --- | --- | --- | --- |
| **Claude Code** *(Ana Kaynak)* | `.claude/commands/*.md` | `.claude/agents/*.md` | `CLAUDE.md` + `.claude/rules/*.md` |
| **Gemini CLI** | `.gemini/commands/*.toml` | `.gemini/agents/*.md` | `GEMINI.md` |
| **Antigravity 2.0** | `.agents/workflows/*.md` | `.agents/skills/*/SKILL.md` | `GEMINI.md` + `.agents/rules/*.md` |
| **Codex CLI** | `.agents/skills/*/SKILL.md` | — | `AGENTS.md` |
| **Kimi CLI** | `.kimi/skills/*/SKILL.md` | `.kimi/agents/*.yaml` | `default.yaml` → `.kimi/agents/default-prompt.md` |
| **OpenCode** | `.opencode/skills/*/SKILL.md` | `.opencode/agents/*.md` | `.opencode/AGENTS.md` |
| **Cursor** | `.cursor/commands/*.md` | `.cursor/agents/*.md` | `AGENTS.md` + `.cursor/rules/*.mdc` |
| **GitHub Copilot** | `.github/prompts/*.prompt.md` | `.github/agents/*.agent.md` | `.github/copilot-instructions.md` |
| **Windsurf** | `.windsurf/workflows/*.md` | `.windsurf/agents/*.md` | `AGENTS.md` + `.windsurf/rules/*.md` |
| **Cline / Roo Code** | `.clinerules/workflows/*.md` | `.clinerules/agents/*.md` | `AGENTS.md` + `.clinerules/*.md` |

Codex için çıktı `Agentbase/.agents/skills/*/SKILL.md` ve `Agentbase/AGENTS.md` dosyalarıdır. İkinci bir Codex bootstrap yoktur:
`manifest.targets` içindeki `codex` değeri mevcut çıktının Codex için dönüştürülmesi anlamına gelir. Codex hedefi bir komut çalışma zamanı değil,
beceri/bağlam (skill/context) yüzeyidir; yerel eğik çizgi komutu garantisi verilmez ve otomatik hook eşdeğerliği iddia edilmez.
Dönüşüm sonrasında isteğe bağlı `/codex-verify` komutuyla beceri üstbilgileri ve yol uyarlamaları doğrulanabilir.

Claude Code çalışma zamanında `codebase-guard` hook'u `Codebase` içine yapılandırma sızmasını engeller ve Claude Code çalışma zamanında `test-enforcer` hook'u kaynak dosya değişikliklerinde ilgili testleri hatırlatır.

---

## Bootstrap Akışı

### Terminal Dikişi (`npm run init`) ve `/bootstrap`

Büyük projelerde deterministik tespiti terminale devretmek için önce `npm run init` (veya `npm run init:yes`) çalıştırılabilir. Ardından `/bootstrap` çalıştırıldığında **SLIM PATH** devreye girer ve yalnızca mimari anlatı blokları doldurulur.

1. **Ön koşul ve kasa kontrolü:** Backlog CLI, `Codebase/` erişimi ve `basic-memory` kasası kontrol edilir (`graphify` zorunlu değildir).
2. **Çok dilli kod tabanı analizi:** Çalışma zamanı, paket yöneticisi, monorepo alt projeleri, ORM ve çerçeve modülleri çıkarılır.
3. **Aşamalı mülakat ve manifest:** Tercihler toplanarak şema doğrulamalı `Docbase/agentic/project-manifest.yaml` yazılır.
4. **Deterministik üretim ve dönüşüm:** Kök dokümanlar (`PROJECT.md`, `STACK.md`, `DEVELOPER.md`, `ARCHITECTURE.md`, `WORKFLOWS.md`, `CLAUDE.md`) `Agentbase` köküne yazılır ve seçili istemcilere dönüştürülür.
5. **Tamamlanma doğrulama kapısı:** **Gate A-H + B2 + I** kontrolleri kabuk testleriyle doğrulanır ve eksiksiz kurulumda `BOOTSTRAP_COMPLETE` basılır.

---

## Komut Cephaneliği

| Komut | Kategori | Özet Görev |
| --- | --- | --- |
| `/task-plan "<istek>"` | Planlama | Kod tabanını derinlemesine analiz eder, karmaşıklığı hesaplar ve kabul kriterli görev açar (kod yazmaz) |
| `/task-plan-review <id>` | Kalite Kapısı | Kod yazılmadan önce planı 3+1 ajanla denetler; planlayan model kendi planına puan veremez |
| `/task-master` | Önceliklendirme | Açık görevleri Etki, Risk, Bağımlılık ve Karmaşıklık boyutlarıyla 4B puanlayıp fazlara ayırır |
| `/task-hunter <id>` | Geliştirme | Görevi otonom uygular, testleri koşar, commit alır, kapatır ve sıcak bağlamla sıradaki görevi önerir |
| `/task-conductor` | Orkestrasyon | Faz tabanlı çoklu görev yürütücüsü (`plan` varsayılan, paralel yazmada izole worktree zorunlu) |
| `/task-review` | İnceleme | 3+1 ajanla kalite, sessiz hata, regresyon ve güvenlik saldırı yüzeyi incelemesi yapar |
| `/auto-review` | Otomasyon | Özet (hash) kontrollü, döngü uyumlu diff incelemesi; küçük bulguları düzeltir, büyükleri backlog'a açar |
| `/bug-hunter "<hata>"` | Hata Avı | En fazla 3 hipotez sınırı ile kök nedeni bulur, minimal düzeltme ve regresyon testi yazar |
| `/bug-review` | İnceleme | Hata düzeltmesini kök neden isabeti, sessiz hata ve yan etki açısından 3 ajanla doğrular |
| `/deep-audit <modül>` | Denetim | Bir alan modülünü tüm katmanlarda (API + Veritabanı + Mobil + Web) uçtan uca denetler |
| `/workflow-update` | Evrim | Kod tabanındaki yeni bağımlılık/alt proje değişimlerini yakalayıp iş akışını artımlı günceller |
| `/codex-verify` | Doğrulama | Dönüşüm sonrası Codex beceri üstbilgilerini ve yol uyarlamalarını kontrol eder |
| `/memorize` | Hafıza | Tekrarlama riski taşıyan mimari kararları ve tuzakları `Docbase/memory/` kasasına yazar |
| `/session-status` | Gözlem | Aktif, boşta ve kapalı ajan oturumlarını PID, görev ve hata istatistikleriyle listeler |
| `/deadcode` | Hijyen | Kullanılmayan fonksiyon ve modülleri HIGH / MEDIUM / LOW güven düzeyiyle raporlar |
| `/api-smoke` | Doğrulama | Canlıya çıkış sonrası veya yerel ortamda kritik API uç noktalarında duman testi koşar |

### Çoklu Görev Orkestrasyonu (`/task-conductor`) Örnekleri

```text
/task-conductor plan top 5                  # En yüksek öncelikli ilk 5 görevi planla
/task-conductor run top 5 --max-parallel 2  # İzole worktree korumalı paralel yürütme
/task-conductor run all --confirm-all       # Açık onayla tüm açık görevleri yürüt
/task-conductor status                      # Kilit ve faz durumunu görüntüle
/task-conductor abort                       # Aktif orkestrasyonu güvenle durdur
```

### Uzman Ajan Kadrosu ve Modüler Komutlar

Bootstrap tarafından üretilen komutlar aşağıdaki 8 uzman ajanı ve platforma özel `/{variant}-pre-deploy` ve `/{variant}-post-deploy` komutlarını otomatik orkestre eder:

- **Çekirdek İnceleme Ajanları:** `code-review`, `silent-failure-hunter`, `regression-analyzer`, `devils-advocate` (koşullu güvenlik/ödeme/migrasyon denetçisi)
- **Katman Uzmanları:** `backend-expert`, `frontend-expert`, `mobile-expert`, `service-documentation`
- **Modüler Komutlar:** `/docker-pre-deploy`, `/docker-post-deploy`, `/coolify-pre-deploy`, `/coolify-post-deploy`, `/vercel-pre-deploy`, `/security-idor-scan`, `/monorepo-review-module <ad>`

---

## Canlı Oturum Panosu ve Telemetri

Paralel çalışan ajanları gerçek zamanlı terminal panosundan (`npm run monitor`) izleyin veya geçmiş oturum hızını (`npm run stats`) analiz edin:

```text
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

---

## Desteklenen Çok Dilli (Polyglot) Yığın Matrisi

| Katman | Birinci Sınıf Modüller (Özel Hook + Kural + Koruma) | Genel (Generic) Otomatik Tespit |
| --- | --- | --- |
| **Backend** | Express, Fastify, NestJS, Laravel, CodeIgniter 4, Django, FastAPI | Flask, Go (`go.mod`), Rust (`Cargo.toml`), Java/Kotlin (`pom.xml`, `build.gradle.kts`) |
| **Frontend** | Next.js, React SPA, **Vue 3 / Nuxt**, **Svelte 5 / SvelteKit**, HTML/CSS/JS | — |
| **ORM / Veri** | Prisma, **Drizzle ORM**, Eloquent, Django ORM, TypeORM | Sequelize, SQLAlchemy, GORM, Diesel, SeaORM, Hibernate |
| **Mobil** | Expo, React Native, Flutter (`pubspec.yaml`) | — |
| **Canlıya Çıkış & CI** | Docker, Coolify, Vercel, GitHub Actions, GitLab CI | — |
| **Gözlem & API** | Sentry, Datadog, OpenAPI / Swagger, GraphQL, Monorepo, Security, Graphify *(opsiyonel)* | — |

---

## Üretimde Kanıtlanmış Koruma Kalkanları

| Koruma Deseni | Önlediği Gerçek Üretim Felaketi |
| --- | --- |
| `prisma db push` ve `drizzle-kit push` yasağı | Versiyonsuz şema basımı nedeniyle üretimde tablo ve sütun kaybı |
| `db-migration-discipline` | Şema değişikliklerinde migrasyon dosyası, dry-run, geri alma betiği ve yıkıcı SQL taraması zorunluluğu |
| Yıkıcı migrasyon yakalayıcı | `DROP TABLE` ve `ALTER COLUMN` ifadelerinin sessizce canlıya sızması |
| 3 hipotez sınırı | Ajanın tek bir hatada sonsuz deneme-yanılma döngüsüne girip bağlamı tüketmesi |
| 3+1 ajan paralel inceleme | Tek ajanın gözden kaçırdığı sessiz hata yutmalarının ve yetki atlama açıklarının yakalanması |
| Önceden var olan bulgu kuralı | İncelemede fark edilen güvenlik açıklarının "kapsam dışı" denilerek halı altına süpürülmesi |

---

## Geliştirme, Test ve Sürümleme

```bash
cd Agentbase && npm test              # Tam test paketi (180+ suite, 890+ test)
cd Agentbase && npm run doctor        # Çalışma alanı sağlık ve sınır kontrolü
cd Agentbase && npm run radar         # Kod tabanı risk ve karmaşıklık analizi
cd Agentbase && npm run stats         # Oturum telemetrisi ve backlog hız raporu
```

`main` dalına yapılan Conventional Commit push işlemleri `auto-release.yml` akışını tetikler; oluşan `v*` etiketi ayrı bir GitHub Action başlatarak `CHANGELOG.md` dosyasını yeniden üretir ve `main` dalına geri yazar (`[Unreleased]` bölümü her zaman korunur). Manuel sürümleme için `node bin/release.js auto|patch|minor|major` kullanılabilir.

---

## Katkıda Bulunma, Güvenlik ve Lisans

- **Katkı Rehberi:** [CONTRIBUTING.md](CONTRIBUTING.md)
- **Güvenlik Politikası:** Güvenlik bildirimleri için herkese açık issue açmayın; [SECURITY.md](SECURITY.md) üzerindeki özel bildirim kanalını kullanın.
- **Lisans:** [MIT](LICENSE) kapsamında açık kaynak olarak sunulmaktadır.

---

<!-- ARAT-DYNAMICS-BRAND -->
<div align="center">

<h3>⚡ Agentic Workflow — SİSTEM TASARIMI</h3>

<p>
  <i>Disiplinler arası sistem düşüncesi ve ileri teknoloji odağında geliştirilen proje.</i>
</p>

<p>
  <a href="https://github.com/ARAT-DYNAMICS">
    <img src="https://img.shields.io/badge/ARAT_DYNAMICS-ENGINEERING-0B1F3A?style=for-the-badge" alt="Arat Dynamics Engineering" />
  </a>
  <a href="https://github.com/bahattinyunus/agentic-workflow#readme">
    <img src="https://img.shields.io/badge/PROJECT%20FOCUS-S%C4%B0STEM%20TASARIMI-C8102E?style=for-the-badge" alt="PROJECT FOCUS: SİSTEM TASARIMI" />
  </a>
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/OPEN_SOURCE-ARAT_DYNAMICS-1E293B?style=for-the-badge" alt="Open source by Arat Dynamics" />
  </a>
</p>

<p>
  <strong>Building What Comes Next</strong><br/>
  <sub>Tasarım &amp; Mühendislik: <a href="https://github.com/ARAT-DYNAMICS"><strong>Arat Dynamics</strong></a> &nbsp;·&nbsp; <a href="https://github.com/bahattinyunus"><strong>Bahattin Yunus ÇETİN</strong></a></sub>
</p>

<p>
  <sub><a href="https://github.com/bahattinyunus/agentic-workflow#readme">↑ Başa Dön</a></sub>
</p>

</div>
<!-- /ARAT-DYNAMICS-BRAND -->
