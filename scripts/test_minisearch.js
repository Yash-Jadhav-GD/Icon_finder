const MiniSearch = require('minisearch');

const documents = [
  { id: 1, title: 'Add User Button', tags: ['ui', 'plus', 'person'] },
  { id: 2, title: 'Remove User', tags: ['ui', 'minus', 'person'] },
  { id: 3, title: 'Add Item', tags: ['ui', 'plus', 'box'] },
];

const miniSearch = new MiniSearch({
  fields: ['title', 'tags'],
  storeFields: ['title', 'tags']
});

miniSearch.addAll(documents);

const results = miniSearch.search({
  combineWith: 'AND',
  queries: [
    { combineWith: 'OR', queries: ['add', 'plus'] },
    { combineWith: 'OR', queries: ['user', 'person'] }
  ]
});

console.log(results);
