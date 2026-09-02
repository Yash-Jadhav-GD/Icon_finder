const MiniSearch = require('minisearch');
const { stemmer } = require('stemmer');
const fs = require('fs');
const allIcons = JSON.parse(fs.readFileSync('assets/icons.json', 'utf8'));

const searcher = new MiniSearch({
    idField: 'file',
    fields: ['label', 'tags'], 
    storeFields: ['id', 'file', 'label', 'tags', 'source'], 
    processTerm: (term) => stemmer(term.toLowerCase()), 
    searchOptions: {
      boost: { label: 3, tags: 1 },
      weights: { fuzzy: 0.5, prefix: 0.8 },
      fuzzy: 0.2,
      prefix: true,
      processTerm: (term) => stemmer(term.toLowerCase())
    }
});
searcher.addAll(allIcons);
const SYNONYM_CLUSTERS = JSON.parse(fs.readFileSync('src/taskpane/synonyms.json', 'utf8'));

function executeSearch(rawQuery) {
    const parsedQuery = rawQuery.toLowerCase().trim().replace('artificial intelligence', 'ai');
    const searchTerms = parsedQuery.split(/\s+/).filter(t => t.length > 0);
    const queryObjects = searchTerms.map(term => {
        let expandedTerms = [term];
        if (term === 'ai') {
            expandedTerms = ['ai', 'robot', 'bot', 'chatbot', 'chip', 'microchip', 'artificial', 'intelligence', '5g', 'brain'];
        } else {
            for (const cluster of SYNONYM_CLUSTERS) {
                if (cluster.some(alias => alias === term || (alias.startsWith(term) && term.length >= 3))) {
                    expandedTerms = Array.from(new Set(expandedTerms.concat(cluster)));
                }
            }
        }
        return { combineWith: 'OR', queries: expandedTerms };
    });
    return searcher.search({ combineWith: 'AND', queries: queryObjects });
}
const res = executeSearch('bot');
const match = res.find(r => r.id === 'aircraft-hot-air-balloon-de290f.svg');
if (match) console.log(JSON.stringify(match.match, null, 2));
else console.log('NO MATCH');
