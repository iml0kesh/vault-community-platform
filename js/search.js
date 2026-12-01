/**
 * Zero-AI Client-Side Search, Q&A Matcher, Troubleshooter & Secret Paste Guard.
 * Uses weighted token + synonym + phrase scoring (BM25-style) in pure JS.
 */
window.VaultSearch = (function () {
  function detectSensitiveInput(text) {
    const val = String(text || "");
    const hits = [];
    for (const pat of window.VAULT_DATA.SENSITIVE_PATTERNS) {
      if (pat.regex.test(val)) {
        hits.push(pat.label);
      }
    }
    return hits;
  }

  function tokenize(text) {
    const raw = String(text || "")
      .toLowerCase()
      .replace(/[^a-z0-9_/-]+/g, " ")
      .split(/\s+/)
      .filter(t => t.length >= 2);

    const expanded = new Set(raw);
    const syns = window.VAULT_DATA.SYNONYMS || {};
    for (const tok of raw) {
      if (syns[tok]) {
        syns[tok].forEach(s => expanded.add(s));
      }
    }
    return { raw, expanded: Array.from(expanded) };
  }

  function scoreItem(queryInfo, fields) {
    const { raw, expanded } = queryInfo;
    if (!raw.length) return 0;

    let score = 0;
    const titleLower = (fields.title || "").toLowerCase();
    const fullLower = [
      fields.title || "",
      fields.summary || "",
      (fields.keywords || []).join(" "),
      (fields.body || []).join(" ")
    ].join(" ").toLowerCase();

    // Phrase boost
    const rawPhrase = raw.join(" ");
    if (rawPhrase.length >= 4 && titleLower.includes(rawPhrase)) score += 18;
    else if (rawPhrase.length >= 4 && fullLower.includes(rawPhrase)) score += 9;

    for (const tok of expanded) {
      const isOriginal = raw.includes(tok);
      const weight = isOriginal ? 1.0 : 0.45;

      if (titleLower.includes(tok)) score += 6 * weight;
      if ((fields.keywords || []).some(k => k.toLowerCase().includes(tok))) score += 5 * weight;
      if ((fields.summary || "").toLowerCase().includes(tok)) score += 3 * weight;
      if ((fields.body || []).join(" ").toLowerCase().includes(tok)) score += 1.5 * weight;
    }

    return score;
  }

  function searchQA(query, category = "All") {
    const articles = window.VAULT_DATA.QA_ARTICLES || [];
    const filtered = category === "All"
      ? articles
      : articles.filter(a => a.category === category);

    const trimmed = String(query || "").trim();
    if (!trimmed) {
      return filtered.map(a => ({ article: a, score: 1 }));
    }

    const qInfo = tokenize(trimmed);
    return filtered
      .map(article => ({
        article,
        score: scoreItem(qInfo, {
          title: article.title,
          summary: article.summary,
          keywords: [...(article.keywords || []), article.category],
          body: article.body
        })
      }))
      .filter(r => r.score > 1.2)
      .sort((a, b) => b.score - a.score);
  }

  function searchTroubleshoot(query) {
    const cases = window.VAULT_DATA.TROUBLESHOOT_CASES || [];
    const trimmed = String(query || "").trim();
    if (!trimmed) return cases;

    const qInfo = tokenize(trimmed);
    return cases
      .map(c => ({
        item: c,
        score: scoreItem(qInfo, {
          title: c.title,
          summary: c.symptoms + " " + c.cause,
          keywords: c.tags,
          body: c.fixSteps
        })
      }))
      .filter(r => r.score > 1.0)
      .sort((a, b) => b.score - a.score)
      .map(r => r.item);
  }

  function searchScenarios(query) {
    const list = (window.VaultDiagrams && window.VaultDiagrams.SCENARIOS) || [];
    const trimmed = String(query || "").trim();
    if (!trimmed) return list;

    const qInfo = tokenize(trimmed);
    return list
      .map(s => ({
        item: s,
        score: scoreItem(qInfo, {
          title: s.title,
          summary: s.summary,
          keywords: [...(s.keywords || []), s.badge],
          body: [...(s.walkthrough || []), ...(s.prerequisites || [])]
        })
      }))
      .filter(r => r.score > 1.0)
      .sort((a, b) => b.score - a.score)
      .map(r => r.item);
  }

  return { detectSensitiveInput, searchQA, searchTroubleshoot, searchScenarios };
})();
