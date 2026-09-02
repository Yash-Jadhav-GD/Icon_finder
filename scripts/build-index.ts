import * as fs from 'fs';
import * as path from 'path';
import { stemmer } from 'stemmer';

const PROJECT_DIR = path.resolve(__dirname, '..');
const ICONS_JSON = path.join(PROJECT_DIR, 'assets', 'icons.json');
const SYNONYMS_JSON = path.join(PROJECT_DIR, 'src', 'taskpane', 'synonyms.json');
const OUTPUT_INDEX = path.join(PROJECT_DIR, 'assets', 'search-index.json');

console.log('Loading icons and synonyms...');
const icons = JSON.parse(fs.readFileSync(ICONS_JSON, 'utf-8'));
const synonyms = JSON.parse(fs.readFileSync(SYNONYMS_JSON, 'utf-8'));

console.log(`Building index for ${icons.length} icons...`);

const docCount = icons.length;
const invertedIndex: Record<string, { iconIdx: number, tf: number }[]> = {};
const docLengths: Record<number, number> = {};
const df: Record<string, number> = {};
const idf: Record<string, number> = {};

let totalDocLen = 0;

icons.forEach((icon: any, idx: number) => {
    const terms = new Set<string>();
    const termFreq: Record<string, number> = {};
    
    const labelWords = (icon.label || '').toLowerCase().split(/\s+/).filter((w: string) => w.length > 0);
    const tags = icon.tags || [];
    const aliases = icon.aliases || [];
    
    const allRawTerms = [...labelWords, ...tags, ...aliases];
    
    const expandedTerms = [...allRawTerms];
    for (const cluster of synonyms) {
        if (cluster.some((alias: string) => allRawTerms.includes(alias))) {
            expandedTerms.push(...cluster);
        }
    }

    const stemmedTerms = expandedTerms.map(t => stemmer(t));
    
    stemmedTerms.forEach(term => {
        if (!termFreq[term]) {
            termFreq[term] = 0;
            terms.add(term);
        }
        termFreq[term]++;
    });

    docLengths[idx] = stemmedTerms.length;
    totalDocLen += stemmedTerms.length;

    terms.forEach(term => {
        if (!invertedIndex[term]) {
            invertedIndex[term] = [];
            df[term] = 0;
        }
        invertedIndex[term].push({ iconIdx: idx, tf: termFreq[term] });
        df[term]++;
    });
});

const avgDocLen = docCount > 0 ? totalDocLen / docCount : 0;

Object.keys(df).forEach(term => {
    idf[term] = Math.log(1 + (docCount - df[term] + 0.5) / (df[term] + 0.5));
});

const searchIndex = {
    docCount,
    avgDocLen,
    idf,
    invertedIndex,
    docLengths,
    icons
};

fs.writeFileSync(OUTPUT_INDEX, JSON.stringify(searchIndex));
console.log(`Successfully built and saved search index to ${OUTPUT_INDEX}`);
