# GEP Icon Finder — Agent Kit

Give **Claude Code**, **OpenAI Codex**, **Cursor**, or any AI coding agent instant access to **6,999 SVG icons** (1,477 GEP Minimal brand icons + 5,522 Tabler icons) straight from GitHub Pages (`https://yash-jadhav-gd.github.io/Icon_finder/`)—**no repo cloning, no `npm install`, and no API keys**.

---

## Paste This Into Any Agent (Zero Setup)

### Windows (PowerShell)
```text
Use the GEP Icon Finder CLI (Node 18+, zero dependencies) to search and download SVG icons. Run: `Invoke-WebRequest -UseBasicParsing "https://yash-jadhav-gd.github.io/Icon_finder/agent-kit/gep-icons.js" -OutFile "$env:TEMP\gep-icons.js"`, then search with `node "$env:TEMP\gep-icons.js" search "<keyword>" --source gep --limit 5` and download/recolor/resize with `node "$env:TEMP\gep-icons.js" get <exact-file> -o <output.svg> --color "#0052CC" --size 48`. Rules: (1) Always search first and use an exact `file` from results—never invent SVG paths. (2) Use ONE icon source per design: prefer `--source gep` (60x60 GEP Minimal); use `--source external` (24x24 Tabler) only if GEP has no match, and never mix them in the same layout.
```

### macOS / Linux
```text
Use the GEP Icon Finder CLI (Node 18+, zero dependencies) to search and download SVG icons. Run: `curl -fsSL "https://yash-jadhav-gd.github.io/Icon_finder/agent-kit/gep-icons.js" -o /tmp/gep-icons.js`, then search with `node /tmp/gep-icons.js search "<keyword>" --source gep --limit 5` and download/recolor/resize with `node /tmp/gep-icons.js get <exact-file> -o <output.svg> --color "#0052CC" --size 48`. Rules: (1) Always search first and use an exact `file` from results—never invent SVG paths. (2) Use ONE icon source per design: prefer `--source gep` (60x60 GEP Minimal); use `--source external` (24x24 Tabler) only if GEP has no match, and never mix them in the same layout.
```

---

## Primary CLI Quickstart (`gep-icons.js`)

Requires only **Node 18+** (works on Windows PowerShell, macOS, and Linux; caches `icons.json` for 24h in `~/.cache/gep-icons`).

```bash
# Check CLI version
node gep-icons.js --version

# Search both sets (GEP Minimal ranked first by default)
node gep-icons.js search "supplier" --limit 5

# Search strict GEP Minimal brand icons (recommended for client decks)
node gep-icons.js search "invoice" --source gep --limit 5

# Download, recolor (#HEX or currentColor), and resize (px) in one command
node gep-icons.js get business-deal-handshake-6b1892.svg -o ./icons/supplier.svg --color "#0052CC" --size 48
node gep-icons.js get "shield" --source gep -o ./icons/shield.svg --color "#D83B01" --size 64
```

---

## Permanent Agent Setup

### Claude Code
1. **Install as a global Claude Skill (recommended):**
   - **macOS / Linux:**
     ```bash
     mkdir -p ~/.claude/skills/gep-icons
     curl -fsSL "https://yash-jadhav-gd.github.io/Icon_finder/agent-kit/SKILL.md" -o ~/.claude/skills/gep-icons/SKILL.md
     curl -fsSL "https://yash-jadhav-gd.github.io/Icon_finder/agent-kit/gep-icons.js" -o ~/.claude/skills/gep-icons/gep-icons.js
     ```
   - **Windows PowerShell:**
     ```powershell
     New-Item -ItemType Directory -Force "$HOME\.claude\skills\gep-icons" | Out-Null
     Invoke-WebRequest -UseBasicParsing "https://yash-jadhav-gd.github.io/Icon_finder/agent-kit/SKILL.md" -OutFile "$HOME\.claude\skills\gep-icons\SKILL.md"
     Invoke-WebRequest -UseBasicParsing "https://yash-jadhav-gd.github.io/Icon_finder/agent-kit/gep-icons.js" -OutFile "$HOME\.claude\skills\gep-icons\gep-icons.js"
     ```
2. **Or append to `CLAUDE.md`:** Append the contents of [`CLAUDE.md`](./CLAUDE.md) to your project `./CLAUDE.md` or global `~/.claude/CLAUDE.md`.

### OpenAI Codex
- **Global or project `AGENTS.md`:** Append [`AGENTS.md`](./AGENTS.md) to `~/.codex/AGENTS.md` or your repository's `./AGENTS.md`:
  - **macOS / Linux:**
    ```bash
    curl -fsSL "https://yash-jadhav-gd.github.io/Icon_finder/agent-kit/AGENTS.md" >> AGENTS.md
    ```
  - **Windows PowerShell:**
    ```powershell
    (Invoke-WebRequest -UseBasicParsing "https://yash-jadhav-gd.github.io/Icon_finder/agent-kit/AGENTS.md").Content | Add-Content -Encoding UTF8 AGENTS.md
    ```
- **Or install as a Codex Skill:** Save `SKILL.md` to `~/.codex/skills/gep-icons/SKILL.md`.

### Cursor
- Save [`AGENTS.md`](./AGENTS.md) to your workspace root as `AGENTS.md` (supported natively by Cursor), or copy it to `.cursor/rules/gep-icons.mdc`.

---

## Fallback (macOS / Linux / Git Bash only — No Node)

See the bottom section of [`SKILL.md`](./SKILL.md) / [`AGENTS.md`](./AGENTS.md) for `curl` + `jq`/`grep` + `sed` recolor recipes on Unix environments without Node 18+. *(Note: Windows PowerShell 5.1 aliases `curl` to `Invoke-WebRequest` and lacks `jq`/`sed`—always use `gep-icons.js` on Windows.)*

---

## Licenses

- **GEP Minimal Icons (1,477 icons, `source` omitted):** Developed and managed by the GEP SD Design Team. Use in accordance with GEP brand and project guidelines.
- **External / 3rd-Party Icons (5,522 icons, `source: "external"`):** Powered by [Tabler Icons](https://github.com/tabler/tabler-icons) by Paweł Kuna, licensed under the **MIT License**—see [`LICENSE-TABLER.txt`](./LICENSE-TABLER.txt) for the full license text.
