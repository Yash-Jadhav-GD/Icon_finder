# GEP Icon Finder — Agent Kit (`v1.1.0`)

Give **Claude Code**, **OpenAI Codex**, **Cursor**, or **`claude.ai` / ChatGPT sandboxes** instant access to **6,999 SVG icons** (1,477 GEP Minimal brand icons + 5,522 Tabler icons)—**no repo cloning, no `npm install`, and no API keys**.

`gep-icons.js` (`v1.1.0`) automatically fails over across **3 public mirrors** (`yash-jadhav-gd.github.io` → `cdn.jsdelivr.net` → `raw.githubusercontent.com`) and also supports **100% offline mode** via `gep-icons-minimal.zip` / `--local-dir`.

---

## Paste This Into Any Agent (Zero Setup)

### Windows (PowerShell)
```text
Use the GEP Icon Finder CLI (Node 18+, zero dependencies) to search and download SVG icons. Run: `try { Invoke-WebRequest -UseBasicParsing "https://yash-jadhav-gd.github.io/Icon_finder/agent-kit/gep-icons.js" -OutFile "$env:TEMP\gep-icons.js" } catch { Invoke-WebRequest -UseBasicParsing "https://cdn.jsdelivr.net/gh/Yash-Jadhav-GD/Icon_finder@main/agent-kit/gep-icons.js" -OutFile "$env:TEMP\gep-icons.js" }`, then search with `node "$env:TEMP\gep-icons.js" search "<keyword>" --source gep --limit 5` and download/recolor/resize with `node "$env:TEMP\gep-icons.js" get <exact-file> -o <output.svg> --color "#0052CC" --size 48`. Rules: (1) Always search first and use an exact `file` from results—never invent SVG paths. (2) Use ONE icon source per design: prefer `--source gep` (60x60 GEP Minimal); use `--source external` (24x24 Tabler) only if GEP has no match, and never mix them in the same layout.
```

### macOS / Linux / Cloud Sandboxes (`claude.ai`, Codex)
```text
Use the GEP Icon Finder CLI (Node 18+, zero dependencies) to search and download SVG icons. Run: `(curl -fsSL "https://yash-jadhav-gd.github.io/Icon_finder/agent-kit/gep-icons.js" -o /tmp/gep-icons.js || curl -fsSL "https://cdn.jsdelivr.net/gh/Yash-Jadhav-GD/Icon_finder@main/agent-kit/gep-icons.js" -o /tmp/gep-icons.js || curl -fsSL "https://raw.githubusercontent.com/Yash-Jadhav-GD/Icon_finder/main/agent-kit/gep-icons.js" -o /tmp/gep-icons.js)`, then search with `node /tmp/gep-icons.js search "<keyword>" --source gep --limit 5` and download/recolor/resize with `node /tmp/gep-icons.js get <exact-file> -o <output.svg> --color "#0052CC" --size 48`. Rules: (1) Always search first and use an exact `file` from results—never invent SVG paths. (2) Use ONE icon source per design: prefer `--source gep` (60x60 GEP Minimal); use `--source external` (24x24 Tabler) only if GEP has no match, and never mix them in the same layout.
```

---

## Locked-Down `claude.ai` / Air-Gapped Cloud Sandboxes (`HTTP 403` Fix)

If `claude.ai`'s cloud container blocks outbound shell connections (`403`):

1. **Automatic CDN Failover:** Use the macOS/Linux prompt above—if `yash-jadhav-gd.github.io` is blocked, it automatically falls back to **`cdn.jsdelivr.net`** and **`raw.githubusercontent.com`**.
2. **Or Zero-Network Upload (`gep-icons-minimal.zip`):** If your `claude.ai` Team/Enterprise workspace blocks all external domains, drag and drop [`gep-icons-minimal.zip`](./gep-icons-minimal.zip) (all 1,477 GEP Minimal SVGs + `gep-icons.js` + `SKILL.md`) into the chat or Claude Project and paste:
   ```text
   Unzip the attached `gep-icons-minimal.zip` to `/tmp/gep-icons`, then run `node /tmp/gep-icons/gep-icons.js search "<keyword>" --limit 5` and `node /tmp/gep-icons/gep-icons.js get <exact-file> -o <output.svg> --color "#0052CC" --size 48` (it runs 100% offline from the extracted folder). Always search first and never invent SVG paths.
   ```
3. **Or Allowlist in `claude.ai`:** In **Settings → Capabilities → Allowed domains**, add `yash-jadhav-gd.github.io` or `cdn.jsdelivr.net`.

---

## Primary CLI Quickstart (`gep-icons.js`)

```bash
# Check CLI version
node gep-icons.js --version

# Search both sets (GEP Minimal ranked first by default)
node gep-icons.js search "supplier" --limit 5

# Search strict GEP Minimal brand icons (recommended for client decks)
node gep-icons.js search "invoice" --source gep --limit 5

# Download, recolor (#HEX or currentColor), and resize (px) in one command
node gep-icons.js get business-deal-handshake-6b1892.svg -o ./icons/supplier.svg --color "#0052CC" --size 48

# Run 100% offline against any local repo checkout or extracted bundle
node gep-icons.js search "shield" --local-dir /path/to/Icon_finder --source gep
```

---

## Permanent Agent Setup

### Claude Code (Terminal CLI)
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
- **Or append to `CLAUDE.md`:** Append [`CLAUDE.md`](./CLAUDE.md) to `./CLAUDE.md` or `~/.claude/CLAUDE.md`.

### OpenAI Codex
- Append [`AGENTS.md`](./AGENTS.md) to `~/.codex/AGENTS.md` or your project's `./AGENTS.md`, or install `SKILL.md` at `~/.codex/skills/gep-icons/SKILL.md`.

### Cursor
- Copy [`AGENTS.md`](./AGENTS.md) to your workspace root as `AGENTS.md` or `.cursor/rules/gep-icons.mdc`.

---

## Licenses

- **GEP Minimal Icons (1,477 icons, `source` omitted):** Developed and managed by the GEP SD Design Team. Use in accordance with GEP brand and project guidelines.
- **External / 3rd-Party Icons (5,522 icons, `source: "external"`):** Powered by [Tabler Icons](https://github.com/tabler/tabler-icons) by Paweł Kuna, licensed under the **MIT License**—see [`LICENSE-TABLER.txt`](./LICENSE-TABLER.txt) for the full license text.
