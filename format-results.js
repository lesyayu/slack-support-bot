const meiliRaw = $('Meilisearch Docs').first().json;
const issuesRaw = $('Qdrant Issues Search').first().json;
const qdrantDocsRaw = $('Qdrant Docs Search').first().json;

const MIN_CHUNK_SCORE = 0.40;
const seenPageUrls = new Map();
const chunkDocs = (qdrantDocsRaw.result || [])
  .filter(r => r.score >= MIN_CHUNK_SCORE && r.payload && r.payload.content)
  .filter(r => {
    const pu = r.payload.page_url || r.payload.url || '';
    const count = seenPageUrls.get(pu) || 0;
    if (count >= 2) return false;
    seenPageUrls.set(pu, count + 1);
    return true;
  })
  .map(r => ({
    content: (r.payload.content || '').substring(0, 500),
    url: r.payload.url || r.payload.page_url || '',
    section: r.payload.section || '',
    subsection: r.payload.subsection || '',
    heading: r.payload.heading || '',
    rankingScore: r.score,
    source: 'qdrant_chunks'
  }));

const MIN_DOC_SCORE = 0.55;
const seenUrls = new Set(chunkDocs.map(d => d.url));
const meiliDocs = (meiliRaw.hits || [])
  .filter(h => (h._rankingScore || 0) >= MIN_DOC_SCORE)
  .map(h => ({
    content: (h.content || '').substring(0, 500),
    url: h.url || '',
    section: h.hierarchy_lvl0 || '',
    subsection: h.hierarchy_lvl1 || '',
    heading: '',
    rankingScore: h._rankingScore || 0,
    source: 'meilisearch'
  }))
  .filter(d => !seenUrls.has(d.url));

const docs = [...chunkDocs, ...meiliDocs].slice(0, 7);

const seenIssues = new Set();
const issues = (issuesRaw.result || []).filter(r => {
  const key = (r.payload.repo || '') + '#' + (r.payload.number || 0);
  if (seenIssues.has(key)) return false;
  seenIssues.add(key);
  return true;
}).map(r => ({
  score: r.score,
  title: r.payload.title || '',
  repo: r.payload.repo || '',
  number: r.payload.number || 0,
  state: r.payload.state || '',
  labels: (r.payload.labels || []).join(', '),
  url: 'https://github.com/testomatio/' + (r.payload.repo || 'app') + '/issues/' + (r.payload.number || 0)
}));

return [{ json: { docs, issues } }];
