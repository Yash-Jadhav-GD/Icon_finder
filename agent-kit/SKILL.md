---
name: gep-icons
description: Search, download, recolor, and resize 6,999 SVG icons (1,477 GEP Minimal brand icons + 5,522 Tabler external icons) directly from the public GEP Icon Finder mirrors or an attached offline bundle with zero API keys.
---

# GEP Icon Finder — AI Agent Instructions

Use the public **GEP Icon Finder** catalog whenever you need clean vector SVG icons for PowerPoint decks, web apps, dashboards, diagrams, or documentation—no cloning and no API keys required.

- **Primary URL (GitHub Pages):** `https://yash-jadhav-gd.github.io/Icon_finder`
- **Mirror 1 (jsDelivr CDN):** `https://cdn.jsdelivr.net/gh/Yash-Jadhav-GD/Icon_finder@main`
- **Mirror 2 (GitHub Raw):** `https://raw.githubusercontent.com/Yash-Jadhav-GD/Icon_finder/main`
- **CLI Path:** `<base>/agent-kit/gep-icons.js`
- **Catalog JSON (`6,999` icons):** `<base>/assets/icons.json`
- **SVG Endpoint:** `<base>/assets/icons/<file>`

## Mandatory Rules

1. **Always search first and never invent SVG paths.** Always run a search against `icons.json` first and download using the exact `file` value returned (GEP Minimal filenames contain a 6-character content hash such as `business-deal-handshake-6b1892.svg` or `common-file-text-cash-0efa30.svg`).
2. **Use ONE icon source per design.** Prefer **GEP Minimal** (`--source gep`, `60x60` viewBox, uniform brand stroke). Use `--source external` (Tabler, `24x24` viewBox) **only** if GEP Minimal has no suitable match, and **don't mix them in the same layout**.

## Catalog Schema (`assets/icons.json`)

Each entry in `icons.json` is an object with:
- `file` (`string`): Exact SVG filename under `/assets/icons/<file>`.
- `label` (`string`): Human-readable icon name (e.g., `"Partnership Handshake"`, `"Financial Invoice"`).
- `aliases` (`string[]`): Per-icon synonyms and alternative names (e.g., `["vendor agreement", "strategic alliance"]`).
- `tags` (`string[]`): Domain keywords & enterprise acronyms (`po`, `rfq`, `clm`, `esg`, `kyc`, `ap`, `srm`, `wms`, `tms`, `bom`, `roi`, `tco`).
- `category` / `subCategory` (`string`): Functional taxonomy (`subCategory` on GEP Minimal icons).
- `source` (`string`, optional): Omitted on the **1,477 GEP Minimal** brand icons; `"external"` on the **5,522 Tabler** 3rd-party icons.

---

## Primary Workflow — Zero-Dependency Node 18+ CLI (`gep-icons.js` v1.1+)

`gep-icons.js` uses only Node 18+ built-ins (`fetch`, `fs`, `path`, `os`), caches `icons.json` for 24 hours in `~/.cache/gep-icons`, automatically fails over across **GitHub Pages → jsDelivr CDN → GitHub Raw** if a cloud sandbox blocks a host, supports **100% offline `--local-dir` / extracted zip mode**, and works on **Windows PowerShell**, **macOS**, and **Linux** without `jq`, `sed`, or `curl`.

### 1. Bootstrap the CLI Once (With Automatic Mirror Failover)

**macOS / Linux / Cloud Agent Containers (`claude.ai`, Codex):**
```bash
(curl -fsSL "https://yash-jadhav-gd.github.io/Icon_finder/agent-kit/gep-icons.js" -o /tmp/gep-icons.js \
  || curl -fsSL "https://cdn.jsdelivr.net/gh/Yash-Jadhav-GD/Icon_finder@main/agent-kit/gep-icons.js" -o /tmp/gep-icons.js \
  || curl -fsSL "https://raw.githubusercontent.com/Yash-Jadhav-GD/Icon_finder/main/agent-kit/gep-icons.js" -o /tmp/gep-icons.js)
node /tmp/gep-icons.js --version
```

**Windows PowerShell:**
```powershell
Invoke-WebRequest -UseBasicParsing "https://yash-jadhav-gd.github.io/Icon_finder/agent-kit/gep-icons.js" -OutFile "$env:TEMP\gep-icons.js"
node "$env:TEMP\gep-icons.js" --version
```

**Air-Gapped / Zero-Network Sandbox (`gep-icons-minimal.zip` uploaded or local repo mounted):**
```bash
# If gep-icons-minimal.zip was attached to the session, unzip and run (auto-detects sibling icons.json + icons/):
unzip -q gep-icons-minimal.zip -d /tmp/gep-icons
node /tmp/gep-icons/gep-icons.js search "supplier" --limit 5

# Or point --local-dir at any mounted Icon_finder repo or extracted bundle:
node gep-icons.js search "supplier" --local-dir /path/to/Icon_finder --source gep
```

### 2. Search, Download, Recolor & Resize

Always recolor and resize via `gep-icons.js get --color --size` (it preserves `fill="none"` cutouts, handles `<style>` blocks, and injects `width`/`height` even on SVGs that only define `viewBox`):

```bash
# Search (defaults to --source both with GEP ranked first; pass --source gep for client decks)
node gep-icons.js search "supplier" --source gep --limit 5

# Download by exact file (recommended), id, exact label, or query — recolor & resize in one step
node gep-icons.js get business-deal-handshake-6b1892.svg -o ./icons/supplier.svg --color "#0052CC" --size 48
```

### 3. Five Copy-Paste Example Queries

```bash
# 1. Supplier / SRM / Partnership (Client deck — strict GEP Minimal set)
node gep-icons.js search "supplier" --source gep --limit 5
node gep-icons.js get business-deal-handshake-6b1892.svg -o ./icons/supplier.svg --color "#0052CC" --size 48

# 2. Invoice / Accounts Payable (Client deck — strict GEP Minimal set)
node gep-icons.js search "invoice" --source gep --limit 5
node gep-icons.js get common-file-text-cash-0efa30.svg -o ./icons/invoice.svg --color "#107C41" --size 48

# 3. Shield / Cybersecurity & Compliance (Client deck — strict GEP Minimal set)
node gep-icons.js search "shield" --source gep --limit 5
node gep-icons.js get shield-check-eea126.svg -o ./icons/shield.svg --color "#D83B01" --size 48

# 4. ESG & Net-Zero Sustainability (Client deck — strict GEP Minimal set)
node gep-icons.js search "esg sustainability" --source gep --limit 5
node gep-icons.js get organic-seedling-growth-6aea33.svg -o ./icons/esg.svg --color "#107C41" --size 48

# 5. AI Agent & Workflow Automation (Search across both sets, GEP ranked first)
node gep-icons.js search "ai agent" --limit 5
node gep-icons.js get "Robot Assistant" --source gep -o ./icons/ai-agent.svg --color "#5C2D91" --size 48
```

---

## Fallback — Shell-Only Recipes (macOS / Linux / Git Bash only)

> **Windows Note:** In Windows PowerShell 5.1, `curl` is an alias for `Invoke-WebRequest`, and `jq`/`sed` are not installed by default, so the recipes below **will not work in PowerShell**. Always use `node gep-icons.js` on Windows, and use `node gep-icons.js get --size N` whenever resizing SVGs.

```bash
# 1. Fetch & cache icons.json in /tmp once per session (cascades across 3 mirrors)
[ -s /tmp/gep-icons.json ] || (
  curl -fsSL "https://yash-jadhav-gd.github.io/Icon_finder/assets/icons.json" -o /tmp/gep-icons.json \
  || curl -fsSL "https://cdn.jsdelivr.net/gh/Yash-Jadhav-GD/Icon_finder@main/assets/icons.json" -o /tmp/gep-icons.json \
  || curl -fsSL "https://raw.githubusercontent.com/Yash-Jadhav-GD/Icon_finder/main/assets/icons.json" -o /tmp/gep-icons.json
)

# 2a. Search with jq across label, aliases (synonyms), subCategory, and tags (GEP Minimal only)
jq -r --arg q "supplier" '
  ($q | ascii_downcase) as $ql |
  map(select(
    (.source != "external") and
    ([.label, (.subCategory // ""), (.aliases // [] | join(" ")), (.tags // [] | join(" "))] | join(" ") | ascii_downcase | contains($ql))
  ))
  | sort_by(if (.label | ascii_downcase | contains($ql)) then 0 else 1 end)
  | .[:8][] | "\(.file)\t\(.label)\taliases=\((.aliases // []) | join(","))\ttags=\((.tags // [])[:5] | join(","))"
' /tmp/gep-icons.json

# 2b. Search fallback with sed + grep if jq is unavailable (icons.json is single-line minified!)
sed 's/},{/}\n{/g' /tmp/gep-icons.json | grep -i "invoice" | head -n 8

# 3. Download exact SVG filename returned by search (with mirror failover)
FILE="business-deal-handshake-6b1892.svg"
(curl -fsSL "https://yash-jadhav-gd.github.io/Icon_finder/assets/icons/$FILE" -o "./$FILE" \
  || curl -fsSL "https://cdn.jsdelivr.net/gh/Yash-Jadhav-GD/Icon_finder@main/assets/icons/$FILE" -o "./$FILE" \
  || curl -fsSL "https://raw.githubusercontent.com/Yash-Jadhav-GD/Icon_finder/main/assets/icons/$FILE" -o "./$FILE")

# 4. Safe recolor with sed (replaces #hex / currentColor while preserving fill="none" and stroke="none")
sed -E 's/(fill|stroke)="(#[^"]+|currentColor)"/\1="#0052CC"/g; s/(fill|stroke):[[:space:]]*#[0-9A-Fa-f]{3,8}/\1:#0052CC/g' "./$FILE" > "./recolored-$FILE"
```
