#!/usr/bin/env node
/**
 * gep-icons.js — Zero-dependency Node 18+ CLI for the GEP Icon Finder library
 * Primary URL  : https://yash-jadhav-gd.github.io/Icon_finder/assets/icons.json
 * Mirror 1     : https://cdn.jsdelivr.net/gh/Yash-Jadhav-GD/Icon_finder@main/assets/icons.json
 * Mirror 2     : https://raw.githubusercontent.com/Yash-Jadhav-GD/Icon_finder/main/assets/icons.json
 * Repository   : https://github.com/Yash-Jadhav-GD/Icon_finder
 *
 * Works out-of-the-box on Windows PowerShell, macOS, Linux, and restricted cloud agent sandboxes
 * (automatic mirror failover + 100% offline --local-dir / extracted zip bundle support).
 */
"use strict";

const VERSION = "1.1.0";

const DEFAULT_MIRRORS = [
  "https://yash-jadhav-gd.github.io/Icon_finder",
  "https://cdn.jsdelivr.net/gh/Yash-Jadhav-GD/Icon_finder@main",
  "https://raw.githubusercontent.com/Yash-Jadhav-GD/Icon_finder/main",
];

const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

const fs = require("fs");
const path = require("path");
const os = require("os");

let activeMirror = null;

const STOP_WORDS = new Set([
  "a", "an", "and", "at", "by", "for", "from", "in", "into",
  "of", "on", "or", "the", "to", "with", "icon", "icons",
]);

const MODIFIER_TERMS = new Set([
  "off", "slash", "disabled", "no", "mute", "brand", "logo", "letter", "number", "zodiac", "failed", "broken", "damaged",
]);

function die(msg, code = 1) {
  process.stderr.write(`Error: ${msg}\n`);
  process.exit(code);
}

function printHelp() {
  const text = `gep-icons v${VERSION} — Search, download, recolor, and resize GEP & Tabler SVG icons

Usage:
  node gep-icons.js search "<query>" [--limit N] [--source gep|external|both] [--local-dir <dir>] [--json] [--refresh] [--verbose]
  node gep-icons.js get <name|file|id> [-o <path>] [--color <#HEX|currentColor>] [--size <N>] [--source gep|external|both] [--local-dir <dir>]
  node gep-icons.js --version

Options:
  --source <gep|external|both>  Icon set filter (default: both, with GEP Minimal ranked first)
  --limit <N>                   Max search results to return (default: 10)
  -o, --output <path>           Output SVG file path (default: ./<icon-file>, or "-" for stdout)
  --color <#HEX|currentColor>   Recolor strokes & fills while preserving fill="none" (e.g. #0052CC)
  --size <N>                    Set width="N" height="N" on root <svg> while preserving viewBox
  --local-dir <dir>             Run 100% offline from a local bundle or repo directory
  --json                        Emit JSON array for search results
  --refresh                     Force refresh of the 24h local cache
  --verbose                     Print mirror/cache diagnostics to stderr
  -v, --version                 Print CLI version
  -h, --help                    Show this help message
`;
  process.stdout.write(text);
}

function getMirrorList() {
  const envUrl = (process.env.GEP_ICONS_BASE_URL || "").trim().replace(/\/+$/, "");
  if (envUrl) {
    return [envUrl, ...DEFAULT_MIRRORS.filter((m) => m !== envUrl)];
  }
  if (activeMirror) {
    return [activeMirror, ...DEFAULT_MIRRORS.filter((m) => m !== activeMirror)];
  }
  return [...DEFAULT_MIRRORS];
}

/**
 * Resolve an offline bundle directory if:
 *   1. --local-dir <dir> or GEP_ICONS_LOCAL_DIR was explicitly provided, OR
 *   2. gep-icons.js is sitting inside an extracted offline zip bundle (./icons.json + ./icons/ next to script).
 */
function resolveLocalBundle(explicitDir) {
  const rawExplicit = explicitDir || process.env.GEP_ICONS_LOCAL_DIR;
  if (rawExplicit) {
    const base = path.resolve(rawExplicit);
    const layouts = [
      { iconsJson: path.join(base, "icons.json"), synonymsJson: path.join(base, "synonyms.json"), iconsDir: path.join(base, "icons") },
      { iconsJson: path.join(base, "assets", "icons.json"), synonymsJson: path.join(base, "src", "taskpane", "synonyms.json"), iconsDir: path.join(base, "assets", "icons") },
    ];
    for (const layout of layouts) {
      if (fs.existsSync(layout.iconsJson) && fs.existsSync(layout.iconsDir)) {
        return layout;
      }
    }
    die(`Invalid --local-dir "${rawExplicit}": expected icons.json + icons/ (or assets/icons.json + assets/icons/) inside that directory.`);
  }

  // Auto-detect extracted offline bundle placed next to gep-icons.js
  const siblingJson = path.join(__dirname, "icons.json");
  const siblingIconsDir = path.join(__dirname, "icons");
  if (fs.existsSync(siblingJson) && fs.existsSync(siblingIconsDir)) {
    return {
      iconsJson: siblingJson,
      synonymsJson: path.join(__dirname, "synonyms.json"),
      iconsDir: siblingIconsDir,
    };
  }
  return null;
}

/**
 * Last-resort local repo auto-detection if all remote mirrors are blocked (e.g. air-gapped container with mounted repo).
 */
function resolveFallbackRepoBundle() {
  const repoJson = path.join(__dirname, "..", "assets", "icons.json");
  const repoIcons = path.join(__dirname, "..", "assets", "icons");
  if (fs.existsSync(repoJson) && fs.existsSync(repoIcons)) {
    return {
      iconsJson: repoJson,
      synonymsJson: path.join(__dirname, "..", "src", "taskpane", "synonyms.json"),
      iconsDir: repoIcons,
    };
  }
  return null;
}

function getCacheDir() {
  const candidates = [];
  if (process.env.GEP_ICONS_CACHE_DIR) {
    candidates.push(process.env.GEP_ICONS_CACHE_DIR);
  }
  try {
    const home = os.homedir();
    if (home) candidates.push(path.join(home, ".cache", "gep-icons"));
  } catch (_) {}
  candidates.push(path.join(os.tmpdir(), "gep-icons-cache"));

  for (const dir of candidates) {
    try {
      fs.mkdirSync(dir, { recursive: true });
      return dir;
    } catch (_) {}
  }
  return os.tmpdir();
}

async function fetchFromMirrors(relPath, { verbose = false } = {}) {
  if (typeof fetch !== "function") {
    die("Node 18+ with built-in global fetch is required. Current Node: " + process.version);
  }
  const mirrors = getMirrorList();
  const errors = [];

  for (const base of mirrors) {
    const url = `${base}/${relPath}`;
    try {
      if (verbose) process.stderr.write(`[net] Trying ${url}\n`);
      const res = await fetch(url, { headers: { "User-Agent": `gep-icons-cli/${VERSION}` } });
      if (!res.ok) {
        errors.push(`${url} -> HTTP ${res.status}`);
        continue;
      }
      const text = await res.text();
      if (activeMirror !== base) {
        if (verbose && activeMirror !== null) {
          process.stderr.write(`[net] Switched active mirror to ${base}\n`);
        } else if (verbose && base !== DEFAULT_MIRRORS[0]) {
          process.stderr.write(`[net] Connected via fallback mirror ${base}\n`);
        }
        activeMirror = base;
      }
      return text;
    } catch (err) {
      errors.push(`${url} -> ${err.message}`);
    }
  }

  const errSummary = errors.join("; ");
  throw new Error(
    `All mirrors failed (${errSummary}). If running in a restricted sandbox (e.g. claude.ai), allowlist yash-jadhav-gd.github.io or cdn.jsdelivr.net, or upload gep-icons-minimal.zip and run offline.`
  );
}

async function fetchJsonWithCache(relPath, cacheFilename, { refresh = false, verbose = false, optional = false } = {}) {
  const cacheDir = getCacheDir();
  const cacheFile = path.join(cacheDir, cacheFilename);

  if (!refresh && fs.existsSync(cacheFile)) {
    try {
      const stat = fs.statSync(cacheFile);
      const ageMs = Date.now() - stat.mtimeMs;
      if (ageMs >= 0 && ageMs < CACHE_TTL_MS) {
        const parsed = JSON.parse(fs.readFileSync(cacheFile, "utf8"));
        if (verbose) {
          const mins = Math.round(ageMs / 60000);
          process.stderr.write(`[cache] Hit ${cacheFile} (age: ${mins}m)\n`);
        }
        return parsed;
      }
    } catch (_) {}
  }

  try {
    const text = await fetchFromMirrors(relPath, { verbose });
    const parsed = JSON.parse(text);
    try {
      fs.writeFileSync(cacheFile, text, "utf8");
    } catch (_) {}
    return parsed;
  } catch (err) {
    if (fs.existsSync(cacheFile)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(cacheFile, "utf8"));
        process.stderr.write(`Warning: Network fetch failed; using stale cached ${cacheFilename}.\n`);
        return parsed;
      } catch (_) {}
    }
    if (optional) return null;
    throw err;
  }
}

function simpleStem(word) {
  let w = word.toLowerCase();
  if (w.length <= 3) return w;
  if (w.endsWith("ies") && w.length > 4) return w.slice(0, -3) + "y";
  if (w.endsWith("ing") && w.length > 5) return w.slice(0, -3);
  if (w.endsWith("ed") && w.length > 4) return w.slice(0, -2);
  if (w.endsWith("es") && w.length > 4 && /(ches|shes|xes|zes|ses)$/.test(w)) return w.slice(0, -2);
  if (w.endsWith("s") && !w.endsWith("ss") && !w.endsWith("us") && !w.endsWith("is")) return w.slice(0, -1);
  return w;
}

function tokenize(text) {
  return String(text || "")
    .toLowerCase()
    .split(/[\s\-_/.,;:()]+/)
    .map((t) => t.replace(/[^a-z0-9]/g, ""))
    .filter(Boolean);
}

function isGibberishToken(word) {
  if (word.length > 4 && !/[aeiouy]/i.test(word)) return true;
  if (/[bcdfghjklmnpqrstvwxz]{5,}/i.test(word)) return true;
  if (/([a-z])\1{3,}/i.test(word)) return true;
  if (/(asdf|qwer|zxcv|hjkl)/i.test(word)) return true;
  return false;
}

function passesSource(icon, source) {
  const isExt = icon.source === "external";
  if (source === "gep") return !isExt;
  if (source === "external") return isExt;
  return true;
}

function buildSynonymMap(clusters) {
  const map = new Map();
  if (!Array.isArray(clusters)) return map;
  for (const cluster of clusters) {
    if (!Array.isArray(cluster)) continue;
    const stems = cluster.flatMap((c) => tokenize(c).map(simpleStem));
    for (const s of stems) {
      let set = map.get(s);
      if (!set) {
        set = new Set();
        map.set(s, set);
      }
      for (const peer of stems) set.add(peer);
    }
  }
  return map;
}

function searchIcons(icons, rawQuery, { source = "both", limit = 10, synonymClusters = null } = {}) {
  const rawTokens = tokenize(rawQuery);
  if (rawTokens.length === 0 || rawTokens.every(isGibberishToken)) {
    return [];
  }
  const filtered = rawTokens.length > 1 ? rawTokens.filter((t) => !STOP_WORDS.has(t)) : rawTokens;
  const queryTokens = (filtered.length > 0 ? filtered : rawTokens).filter((t) => !isGibberishToken(t));
  if (queryTokens.length === 0) return [];

  const queryStems = queryTokens.map(simpleStem);
  const queryPhrase = queryTokens.join(" ");
  const hasModQuery = queryTokens.some((t) => MODIFIER_TERMS.has(t));
  const synMap = buildSynonymMap(synonymClusters);

  const scored = [];

  for (const icon of icons) {
    if (!passesSource(icon, source)) continue;

    const labelLow = String(icon.label || "").toLowerCase();
    const labelTokens = tokenize(labelLow);
    const labelStems = labelTokens.map(simpleStem);
    const aliasList = Array.isArray(icon.aliases) ? icon.aliases : [];
    const aliasTokens = aliasList.flatMap(tokenize);
    const aliasStems = aliasTokens.map(simpleStem);
    const subTokens = tokenize(icon.subCategory || "");
    const subStems = subTokens.map(simpleStem);
    const tagList = Array.isArray(icon.tags) ? icon.tags : [];
    const tagTokens = tagList.flatMap(tokenize);
    const tagStems = tagTokens.map(simpleStem);

    const isExt = icon.source === "external";

    if (isExt && /^(brand|letter|number|zodiac)\s/i.test(labelLow)) {
      if (!queryTokens.some((qt) => labelTokens.includes(qt))) continue;
    }

    let termMatches = 0;
    let synOnlyMatches = 0;
    let score = 0;

    for (let idx = 0; idx < queryStems.length; idx++) {
      const qs = queryStems[idx];
      const qt = queryTokens[idx];
      const matchStem = (s) => s === qs || (qt.length >= 3 && s.startsWith(qs));

      const inLabel = labelStems.some(matchStem) || labelTokens.includes(qt);
      const inAlias = aliasStems.some(matchStem) || aliasTokens.includes(qt);
      const inSub = subStems.some(matchStem);
      const inTag = tagStems.some(matchStem) || tagTokens.includes(qt);

      if (inLabel || inAlias || inSub || inTag) {
        termMatches++;
        if (inLabel) score += 60;
        if (inAlias) score += 42;
        if (inSub) score += 22;
        if (inTag) score += 20;
      } else {
        const synPeers = synMap.get(qs);
        if (synPeers) {
          const synLabel = labelStems.some((s) => synPeers.has(s));
          const synAlias = aliasStems.some((s) => synPeers.has(s));
          const synTag = !isExt && tagStems.some((s) => synPeers.has(s));
          if (synLabel || synAlias || synTag) {
            synOnlyMatches++;
            if (synLabel) score += 26;
            else if (synAlias) score += 18;
            else score += 10;
          }
        }
      }
    }

    if (termMatches === 0 && synOnlyMatches === 0) continue;

    const covered = termMatches + synOnlyMatches;
    if (covered < queryStems.length) {
      if (isExt) continue;
      score *= 0.35 * (covered / queryStems.length);
    }

    if (termMatches === queryStems.length) {
      score += 45;
      const allInLabel = queryStems.every((qs) => labelStems.some((ls) => ls === qs || (qs.length >= 3 && ls.startsWith(qs))));
      if (allInLabel) {
        score += 40;
        if (labelStems.length === queryStems.length) {
          score += 55;
        }
      }
      if (queryPhrase.length >= 4 && labelLow.includes(queryPhrase)) {
        score += 25;
      }
    }

    if (!hasModQuery && /\b(off|slash|disabled|failed|broken|damaged)\b|^(brand|letter|number|zodiac)\s/i.test(labelLow)) {
      score -= 45;
    }

    if (!isExt) {
      score += 18;
    }

    if (score > 5) {
      scored.push({ icon, score });
    }
  }

  scored.sort((a, b) => b.score - a.score);

  const requestedSizeMod = queryTokens.some((t) => ["lg", "md", "sm", "xs", "xl", "small", "large"].includes(t));
  const seen = new Set();
  const out = [];
  for (const item of scored) {
    const ic = item.icon;
    const key =
      ic.source === "external" && !requestedSizeMod
        ? `ext::${String(ic.label || "").replace(/\s+(lg|md|sm|xs|xl)$/i, "").toLowerCase()}`
        : `file::${ic.file}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push(ic);
      if (out.length >= limit) break;
    }
  }
  return out;
}

function validateColor(color) {
  if (color === "currentColor") return color;
  if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(color)) return color;
  die(`Invalid --color "${color}". Expected #RGB, #RRGGBB, #RRGGBBAA, or "currentColor" (example: --color "#0052CC").`);
}

function validateSize(rawSize) {
  const n = Number(rawSize);
  if (!Number.isFinite(n) || n <= 0 || n > 4096 || !/^\d+(\.\d+)?$/.test(String(rawSize))) {
    die(`Invalid --size "${rawSize}". Expected a positive number between 1 and 4096 (example: --size 32).`);
  }
  return String(rawSize);
}

function transformSvg(svgText, { color = null, size = null } = {}) {
  let out = svgText;

  if (color) {
    out = out.replace(/\b(fill|stroke)="([^"]*)"/gi, (full, attr, val) => {
      const v = val.trim().toLowerCase();
      if (!v || v === "none" || v === "transparent" || v.startsWith("url(")) return full;
      return `${attr}="${color}"`;
    });
    out = out.replace(/\b(fill|stroke)(\s*:\s*)(#[0-9a-fA-F]{3,8}|currentColor\b)/gi, (_full, prop, sep) => {
      return `${prop}${sep}${color}`;
    });
  }

  if (size) {
    out = out.replace(/<svg\b([\s\S]*?)>/i, (_full, attrs) => {
      let updated = attrs;
      const hasWidth = /\bwidth\s*=\s*"[^"]*"/i.test(updated);
      const hasHeight = /\bheight\s*=\s*"[^"]*"/i.test(updated);

      if (hasWidth) {
        updated = updated.replace(/\bwidth\s*=\s*"[^"]*"/i, `width="${size}"`);
      }
      if (hasHeight) {
        updated = updated.replace(/\bheight\s*=\s*"[^"]*"/i, `height="${size}"`);
      }
      if (!hasWidth && !hasHeight) {
        updated = ` width="${size}" height="${size}"${updated}`;
      } else if (!hasWidth) {
        updated = ` width="${size}"${updated}`;
      } else if (!hasHeight) {
        updated = ` height="${size}"${updated}`;
      }
      return `<svg${updated}>`;
    });
  }

  return out;
}

function resolveIcon(icons, target, { source = "both", synonymClusters = null } = {}) {
  const q = String(target || "").trim();
  if (!q) die("Missing icon name, file, or id.");
  const qLow = q.toLowerCase();
  const qWithSvg = qLow.endsWith(".svg") ? qLow : `${qLow}.svg`;

  const pool = icons.filter((ic) => passesSource(ic, source));

  const byFile = pool.find((ic) => String(ic.file || "").toLowerCase() === qLow || String(ic.file || "").toLowerCase() === qWithSvg);
  if (byFile) return { chosen: byFile, alternatives: [], exact: "file" };

  const byId = pool.find((ic) => String(ic.id || "").toLowerCase() === qLow);
  if (byId) return { chosen: byId, alternatives: [], exact: "id" };

  const labelHits = pool.filter((ic) => String(ic.label || "").toLowerCase() === qLow);
  if (labelHits.length > 0) {
    labelHits.sort((a, b) => (a.source === "external" ? 1 : 0) - (b.source === "external" ? 1 : 0));
    return { chosen: labelHits[0], alternatives: labelHits.slice(1, 4), exact: "label" };
  }

  const matches = searchIcons(icons, q, { source, limit: 5, synonymClusters });
  if (matches.length === 0) {
    die(`No icon matched "${q}" (source: ${source}). Run: node gep-icons.js search "<keyword>" first.`);
  }
  return { chosen: matches[0], alternatives: matches.slice(1, 5), exact: null };
}

function parseArgs(argv) {
  const positional = [];
  const opts = {
    limit: 10,
    source: "both",
    output: null,
    color: null,
    size: null,
    localDir: null,
    json: false,
    refresh: false,
    verbose: false,
    help: false,
    version: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "-v" || arg === "--version") {
      opts.version = true;
    } else if (arg === "-h" || arg === "--help") {
      opts.help = true;
    } else if (arg === "--json") {
      opts.json = true;
    } else if (arg === "--refresh") {
      opts.refresh = true;
    } else if (arg === "--verbose") {
      opts.verbose = true;
    } else if (arg === "--local-dir") {
      const val = argv[++i];
      if (!val) die("Missing directory path after --local-dir.");
      opts.localDir = val;
    } else if (arg === "--limit") {
      const val = argv[++i];
      const n = Number(val);
      if (!val || !Number.isInteger(n) || n < 1 || n > 500) {
        die(`Invalid --limit "${val || ""}". Expected an integer between 1 and 500.`);
      }
      opts.limit = n;
    } else if (arg === "--source") {
      const val = (argv[++i] || "").toLowerCase();
      if (!["gep", "external", "both"].includes(val)) {
        die(`Invalid --source "${val}". Expected "gep", "external", or "both".`);
      }
      opts.source = val;
    } else if (arg === "-o" || arg === "--output") {
      const val = argv[++i];
      if (!val) die(`Missing file path after ${arg}.`);
      opts.output = val;
    } else if (arg === "--color") {
      const val = argv[++i];
      if (!val) die("Missing value after --color (example: --color \"#0052CC\").");
      opts.color = validateColor(val);
    } else if (arg === "--size") {
      const val = argv[++i];
      if (!val) die("Missing value after --size (example: --size 32).");
      opts.size = validateSize(val);
    } else if (arg.startsWith("-")) {
      die(`Unknown option "${arg}". Run "node gep-icons.js --help" for usage.`);
    } else {
      positional.push(arg);
    }
  }
  return { positional, opts };
}

async function loadCatalog(opts) {
  let localBundle = resolveLocalBundle(opts.localDir);
  if (localBundle) {
    if (opts.verbose) process.stderr.write(`[local] Reading offline bundle from ${localBundle.iconsJson}\n`);
    const icons = JSON.parse(fs.readFileSync(localBundle.iconsJson, "utf8"));
    const synonymClusters =
      localBundle.synonymsJson && fs.existsSync(localBundle.synonymsJson)
        ? JSON.parse(fs.readFileSync(localBundle.synonymsJson, "utf8"))
        : null;
    return { icons, synonymClusters, localBundle };
  }

  try {
    const [icons, synonymClusters] = await Promise.all([
      fetchJsonWithCache("assets/icons.json", "icons.json", { refresh: opts.refresh, verbose: opts.verbose }),
      fetchJsonWithCache("src/taskpane/synonyms.json", "synonyms.json", { refresh: opts.refresh, verbose: opts.verbose, optional: true }),
    ]);
    return { icons, synonymClusters, localBundle: null };
  } catch (netErr) {
    // Last-resort fallback if running inside a mounted local checkout without network
    const repoBundle = resolveFallbackRepoBundle();
    if (repoBundle) {
      if (opts.verbose) process.stderr.write(`[local] Network blocked; falling back to local repo assets\n`);
      const icons = JSON.parse(fs.readFileSync(repoBundle.iconsJson, "utf8"));
      const synonymClusters =
        repoBundle.synonymsJson && fs.existsSync(repoBundle.synonymsJson)
          ? JSON.parse(fs.readFileSync(repoBundle.synonymsJson, "utf8"))
          : null;
      return { icons, synonymClusters, localBundle: repoBundle };
    }
    die(netErr.message);
  }
}

async function main() {
  const { positional, opts } = parseArgs(process.argv.slice(2));

  if (opts.version) {
    process.stdout.write(`gep-icons v${VERSION}\n`);
    return;
  }
  if (opts.help || positional.length === 0) {
    printHelp();
    return;
  }

  const cmd = positional[0].toLowerCase();
  if (cmd !== "search" && cmd !== "get") {
    die(`Unknown command "${positional[0]}". Expected "search" or "get" (run --help for usage).`);
  }

  const targetArg = positional.slice(1).join(" ").trim();
  if (!targetArg) {
    die(`Missing argument for "${cmd}". Example: node gep-icons.js ${cmd} "supplier"`);
  }

  const { icons, synonymClusters, localBundle } = await loadCatalog(opts);

  if (cmd === "search") {
    const matches = searchIcons(icons, targetArg, {
      source: opts.source,
      limit: opts.limit,
      synonymClusters,
    });

    if (matches.length === 0) {
      die(`No icons matched "${targetArg}" (source: ${opts.source}). Try broader terms or --source both.`);
    }

    if (opts.json) {
      process.stdout.write(JSON.stringify(matches, null, 2) + "\n");
      return;
    }

    for (const ic of matches) {
      const srcTag = ic.source === "external" ? "external" : "gep";
      const aliases = Array.isArray(ic.aliases) && ic.aliases.length > 0 ? ` | aliases: ${ic.aliases.slice(0, 3).join(", ")}` : "";
      const tags = Array.isArray(ic.tags) && ic.tags.length > 0 ? ` | tags: ${ic.tags.slice(0, 6).join(", ")}` : "";
      process.stdout.write(`${ic.file}\t${ic.label}\t[${srcTag}]${aliases}${tags}\n`);
    }
    return;
  }

  if (cmd === "get") {
    const { chosen, alternatives, exact } = resolveIcon(icons, targetArg, {
      source: opts.source,
      synonymClusters,
    });
    const srcTag = chosen.source === "external" ? "external" : "gep";

    if (!exact) {
      process.stderr.write(`Selected top match: "${chosen.label}" (${chosen.file}, source=${srcTag})\n`);
    } else {
      process.stderr.write(`Resolved by ${exact}: "${chosen.label}" (${chosen.file}, source=${srcTag})\n`);
    }
    if (alternatives.length > 0) {
      const altText = alternatives
        .map((a) => `"${a.label}" (${a.file}, ${a.source === "external" ? "external" : "gep"})`)
        .join("; ");
      process.stderr.write(`Alternatives: ${altText}\n`);
    }

    let svgText;
    if (localBundle) {
      const localSvgPath = path.join(localBundle.iconsDir, chosen.file);
      if (!fs.existsSync(localSvgPath)) {
        die(`SVG "${chosen.file}" not found in offline bundle (${localBundle.iconsDir}).`);
      }
      svgText = fs.readFileSync(localSvgPath, "utf8");
    } else {
      try {
        svgText = await fetchFromMirrors(`assets/icons/${encodeURIComponent(chosen.file)}`, { verbose: opts.verbose });
      } catch (err) {
        die(`Failed to download SVG "${chosen.file}": ${err.message}`);
      }
    }

    const finalSvg = transformSvg(svgText, { color: opts.color, size: opts.size });

    if (opts.output === "-") {
      process.stdout.write(finalSvg);
      return;
    }

    const outPath = path.resolve(process.cwd(), opts.output || chosen.file);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, finalSvg, "utf8");

    const mods = [];
    if (opts.color) mods.push(`color=${opts.color}`);
    if (opts.size) mods.push(`size=${opts.size}px`);
    const modSuffix = mods.length > 0 ? ` (${mods.join(", ")})` : "";
    process.stderr.write(`Saved ${outPath}${modSuffix}\n`);
  }
}

main().catch((err) => {
  die(err && err.message ? err.message : String(err));
});
