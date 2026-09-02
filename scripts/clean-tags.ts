/**
 * Deterministic cleanup of the icon tag/alias pollution introduced by
 * scripts/datamuse_retag.js and scripts/phase3.js.
 *
 * Root cause (verified against the real data, see the plan doc for the
 * full analysis): datamuse_retag.js picked the LAST WORD of each icon's
 * label as a "primary word" and expanded it through the Datamuse
 * means-like thesaurus, padding every icon to 15 tags. That means every
 * icon sharing a trailing label word (e.g. "...Take Off", "Bell Off",
 * "Cloud Off") received an IDENTICAL block of thesaurus tags for the
 * wrong word-sense of "off" (sour, unsatisfactory, off-duty, ...).
 *
 * This script detects those blocks structurally (no hand-written
 * denylist) and removes a tag from an icon only when BOTH are true:
 *   1. the tag is one of the block's near-universal (>=90% of the group)
 *      expansion tags, AND it is not literally one of this icon's own
 *      label words, AND
 *   2. the tag never appears as a word in ANY icon's label corpus-wide
 *      (i.e. it isn't a real word this library legitimately uses).
 *
 * Requiring both conditions is deliberately conservative: it only
 * strips tags that are simultaneously "looks like block junk" and
 * "not a real label word anywhere in the corpus", which avoids the
 * over-aggressive false-drop rate of a plain label-vocabulary filter
 * (measured: label-vocab alone drops 65.7% of instances and loses
 * things like "profile"; the combined AND of both filters drops 77%
 * and produces 18 icons with zero tags). This rule keeps ~62% of tag
 * instances, produces zero empty-tag icons, and removes the exact
 * canonical pollution (verified: "Plane Take Off" loses
 * sour/soured/unsatisfactory/off-duty/forth/aside/cancelled/turned).
 *
 * Also cleans `aliases`: scripts/phase3.js generated an alias equal to
 * `"{category} {label}"` on 94.5% of icons. Measured: those aliases
 * contribute 6,896 tokens beyond label+tags corpus-wide that MiniSearch
 * doesn't already index, and 6,563 of those (95%) are just the category
 * name itself (e.g. "abstract" injected into 4,821 icons at boost 2).
 * This script drops exactly that generated pattern and keeps any other
 * alias untouched.
 *
 * Finally normalizes the schema: 5,534 external-source icons have no
 * `id` field (App.tsx's MiniSearch storeFields lists 'id', so those
 * records store `id: undefined`). A stable id is derived per icon from
 * its (unique) filename so ids are deterministic across re-runs.
 *
 * Usage:
 *   npx ts-node scripts/clean-tags.ts            # writes cleaned data + report
 *   npx ts-node scripts/clean-tags.ts --dry-run   # report only, no writes
 */

import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';

const PROJECT_DIR = path.resolve(__dirname, '..');
const ICONS_JSON = path.join(PROJECT_DIR, 'assets', 'icons.json');
const BACKUP_DIR = path.join(PROJECT_DIR, 'data');
const BACKUP_FILE = path.join(BACKUP_DIR, 'icons.pre-clean.json');
const REPORT_FILE = path.join(BACKUP_DIR, 'clean-tags-report.json');

const DRY_RUN = process.argv.includes('--dry-run');

// Datamuse_retag.js's own filler list + the tokenization it used to pick
// the "primary word" (see scripts/datamuse_retag.js:9-10, 72-78).
const GENERIC_FILLERS = new Set(['icon', 'symbol', 'image', 'graphic']);

// Blocks need at least this many icons sharing a trailing label word
// before we trust the shared-tag signal (avoids noise on tiny groups).
const MIN_BLOCK_SUPPORT = 5;
// A tag must be shared by at least this fraction of a block's icons to
// be treated as a thesaurus-expansion artifact of that block.
const BLOCK_SHARE_THRESHOLD = 0.9;

interface IconRecord {
    id?: string;
    file: string;
    label: string;
    tags?: string[];
    category?: string;
    aliases?: string[];
    source?: string;
    [key: string]: any;
}

function labelTokens(label: string | undefined): string[] {
    return (label || '')
        .toLowerCase()
        .replace(/[^a-z\s]/g, '')
        .split(/\s+/)
        .filter((w) => w.length > 2 && !GENERIC_FILLERS.has(w));
}

function deriveId(file: string): string {
    return crypto.createHash('md5').update(file).digest('hex').slice(0, 6);
}

function main() {
    console.log(`Loading ${ICONS_JSON}...`);
    const icons: IconRecord[] = JSON.parse(fs.readFileSync(ICONS_JSON, 'utf-8'));
    console.log(`Loaded ${icons.length} icons.`);

    // ---- Pass 1: corpus label vocabulary ----
    const labelVocab = new Set<string>();
    for (const icon of icons) {
        for (const w of labelTokens(icon.label)) labelVocab.add(w);
    }
    console.log(`Label vocabulary: ${labelVocab.size} distinct terms.`);

    // ---- Pass 2: group icons by their datamuse "primary word" (last label token) ----
    const groups = new Map<string, IconRecord[]>();
    for (const icon of icons) {
        const words = labelTokens(icon.label);
        const primary = words[words.length - 1] || words[0] || 'abstract';
        if (!groups.has(primary)) groups.set(primary, []);
        groups.get(primary)!.push(icon);
    }

    // ---- Pass 3: for each sufficiently large group, find near-universal shared tags ----
    // (the datamuse expansion block for that group's primary word)
    const blockExpansions = new Map<string, Set<string>>();
    for (const [primary, group] of Array.from(groups.entries())) {
        if (group.length < MIN_BLOCK_SUPPORT) {
            blockExpansions.set(primary, new Set());
            continue;
        }
        const tagCounts = new Map<string, number>();
        for (const icon of group) {
            for (const t of Array.from(new Set(icon.tags || []))) {
                tagCounts.set(t, (tagCounts.get(t) || 0) + 1);
            }
        }
        const shared = new Set<string>();
        for (const [tag, count] of Array.from(tagCounts.entries())) {
            if (tag === primary) continue;
            if (count / group.length >= BLOCK_SHARE_THRESHOLD) shared.add(tag);
        }
        blockExpansions.set(primary, shared);
    }
    const nontrivialBlocks = Array.from(blockExpansions.entries()).filter(([, s]) => s.size > 0);
    console.log(`Detected ${nontrivialBlocks.length} thesaurus-expansion blocks (support >= ${MIN_BLOCK_SUPPORT}).`);

    // ---- Clean tags ----
    let tagInstancesBefore = 0;
    let tagInstancesAfter = 0;
    let zeroTagIconsAfterClean = 0;
    const removedTagFrequency = new Map<string, number>();
    const perIconDiffs: { file: string; label: string; removed: string[] }[] = [];

    for (const icon of icons) {
        const tags = icon.tags || [];
        tagInstancesBefore += tags.length;

        const ownWords = new Set(labelTokens(icon.label));
        const words = labelTokens(icon.label);
        const primary = words[words.length - 1] || words[0] || 'abstract';
        const expansions = blockExpansions.get(primary) || new Set<string>();

        const removed: string[] = [];
        let cleaned = tags.filter((t) => {
            const isBlockArtifact = expansions.has(t) && !ownWords.has(t) && !labelVocab.has(t);
            if (isBlockArtifact) {
                removed.push(t);
                removedTagFrequency.set(t, (removedTagFrequency.get(t) || 0) + 1);
            }
            return !isBlockArtifact;
        });

        // Safety net: never leave an icon with zero tags. If cleaning would
        // empty it, fall back to the original tags untouched.
        if (cleaned.length === 0 && tags.length > 0) {
            cleaned = tags;
            removed.length = 0;
        }

        if (removed.length > 0) {
            perIconDiffs.push({ file: icon.file, label: icon.label, removed });
        }
        if (cleaned.length === 0) zeroTagIconsAfterClean++;

        tagInstancesAfter += cleaned.length;
        icon.tags = cleaned;
    }

    // ---- Clean aliases: drop the generated "{category} {label}" pattern ----
    let aliasesBefore = 0;
    let aliasesRemoved = 0;
    for (const icon of icons) {
        const aliases = icon.aliases || [];
        aliasesBefore += aliases.length;
        const junkPattern = `${(icon.category || '').toLowerCase()} ${(icon.label || '').toLowerCase()}`.trim();
        const kept = aliases.filter((a) => a.toLowerCase().trim() !== junkPattern);
        aliasesRemoved += aliases.length - kept.length;
        icon.aliases = kept;
    }

    // ---- Normalize schema: every icon gets a stable id ----
    let idsAssigned = 0;
    const seenIds = new Set(icons.filter((i) => i.id).map((i) => i.id as string));
    for (const icon of icons) {
        if (!icon.id) {
            let id = deriveId(icon.file);
            // Guard against the astronomically unlikely md5-prefix collision.
            let salt = 0;
            while (seenIds.has(id)) {
                salt++;
                id = deriveId(icon.file + '#' + salt);
            }
            seenIds.add(id);
            icon.id = id;
            idsAssigned++;
        }
    }

    // ---- Report ----
    const topRemoved = Array.from(removedTagFrequency.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 50)
        .map(([tag, count]) => ({ tag, iconsAffected: count }));

    const report = {
        generatedAt: null as null, // stamped by caller if desired; scripts here avoid Date.now() drift concerns
        iconCount: icons.length,
        labelVocabularySize: labelVocab.size,
        thesaurusBlocksDetected: nontrivialBlocks.length,
        tags: {
            instancesBefore: tagInstancesBefore,
            instancesAfter: tagInstancesAfter,
            instancesRemoved: tagInstancesBefore - tagInstancesAfter,
            pctKept: +(100 * tagInstancesAfter / tagInstancesBefore).toFixed(1),
            avgTagsPerIconAfter: +(tagInstancesAfter / icons.length).toFixed(2),
            zeroTagIconsAfterClean,
            iconsWithAnyRemoval: perIconDiffs.length,
            top50RemovedTags: topRemoved,
        },
        aliases: {
            instancesBefore: aliasesBefore,
            instancesRemoved: aliasesRemoved,
            instancesAfter: aliasesBefore - aliasesRemoved,
        },
        schema: {
            idsAssigned,
        },
        // Full per-icon diff so nothing is opaque; large but reviewable.
        perIconDiffs,
    };

    console.log('\n--- Cleaning summary ---');
    console.log(`Tags:    ${tagInstancesBefore} -> ${tagInstancesAfter} (${report.tags.pctKept}% kept), avg/icon ${report.tags.avgTagsPerIconAfter}`);
    console.log(`Icons with at least one tag removed: ${perIconDiffs.length}`);
    console.log(`Zero-tag icons after clean: ${zeroTagIconsAfterClean}`);
    console.log(`Aliases: ${aliasesBefore} -> ${aliasesBefore - aliasesRemoved} (removed ${aliasesRemoved} generated "{category} {label}" aliases)`);
    console.log(`IDs assigned to previously-id-less icons: ${idsAssigned}`);
    console.log('\nTop 15 removed tags:');
    for (const t of topRemoved.slice(0, 15)) {
        console.log(`  ${String(t.iconsAffected).padStart(5)}  ${t.tag}`);
    }

    if (DRY_RUN) {
        console.log(`\n[--dry-run] Not writing any files. Would write:\n  ${ICONS_JSON}\n  ${BACKUP_FILE}\n  ${REPORT_FILE}`);
        return;
    }

    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    // Back up the pre-clean file exactly once; never overwrite an existing backup.
    if (!fs.existsSync(BACKUP_FILE)) {
        fs.copyFileSync(ICONS_JSON, BACKUP_FILE);
        console.log(`\nBacked up original to ${BACKUP_FILE}`);
    } else {
        console.log(`\nBackup already exists at ${BACKUP_FILE} (not overwritten).`);
    }

    fs.writeFileSync(ICONS_JSON, JSON.stringify(icons));
    fs.writeFileSync(REPORT_FILE, JSON.stringify(report, null, 2));
    console.log(`\nWrote cleaned data to ${ICONS_JSON}`);
    console.log(`Wrote diff report to ${REPORT_FILE}`);
}

main();
