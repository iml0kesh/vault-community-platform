/**
 * Vault Community Platform UI Controller.
 * Handles navigation, search, interactive generators, and flow diagrams.
 */
(function () {
  const $ = id => document.getElementById(id);

  const state = {
    theme: localStorage.getItem("vault_studio_theme") || "light",
    qaCategory: "All",
    policyRules: JSON.parse(JSON.stringify(window.VAULT_DATA.POLICY_PRESETS[0].rules))
  };

  function showToast(msg) {
    const el = $("toast");
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => el.classList.add("hidden"), 2200);
  }

  async function copyText(text, label = "Copied to clipboard!") {
    try {
      await navigator.clipboard.writeText(text);
      showToast(label);
    } catch {
      showToast("Copy failed, please select text manually.");
    }
  }

  function checkSensitive(text) {
    const hits = window.VaultSearch.detectSensitiveInput(text);
    const alertEl = $("global-secret-alert");
    if (hits.length) {
      $("secret-hit-labels").textContent = hits.join(", ");
      alertEl.classList.remove("hidden");
    } else {
      alertEl.classList.add("hidden");
    }
  }

  function updateSearchStatus(statusEl, query, count, noun, onReset) {
    const trimmed = String(query || "").trim();
    statusEl.innerHTML = "";
    if (!trimmed) {
      statusEl.classList.add("hidden");
      return;
    }
    statusEl.classList.remove("hidden");

    const msg = document.createElement("span");
    msg.textContent = count > 0
      ? `Showing ${count} ${noun}${count === 1 ? "" : "s"} matching "${trimmed}"`
      : `No ${noun}s matched "${trimmed}"`;

    const resetBtn = document.createElement("button");
    resetBtn.type = "button";
    resetBtn.className = "btn btn-ghost btn-xs";
    resetBtn.textContent = "Show all";
    resetBtn.addEventListener("click", onReset);

    statusEl.append(msg, resetBtn);
  }

  function syncActiveChip(selector, activeQuery) {
    const q = String(activeQuery || "").trim().toLowerCase();
    document.querySelectorAll(selector).forEach(chip => {
      chip.classList.toggle("active", q !== "" && chip.dataset.q.toLowerCase() === q);
    });
  }

  function scrollToResults(el, duration = 580) {
    if (!el) return;
    const headerOffset = 124;
    const targetY = Math.max(0, window.scrollY + el.getBoundingClientRect().top - headerOffset);
    const startY = window.scrollY;
    const diff = targetY - startY;
    if (Math.abs(diff) < 8) return;

    const startTime = performance.now();
    const easeInOutCubic = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

    function step(now) {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      window.scrollTo(0, startY + diff * easeInOutCubic(progress));
      if (progress < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function appendHighlightedText(parent, text, query) {
    const tokens = String(query || "")
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(t => t.length >= 2);
    if (!tokens.length) {
      parent.appendChild(document.createTextNode(text));
      return;
    }
    const escaped = tokens.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    const re = new RegExp(`(${escaped.join("|")})`, "ig");
    const parts = String(text).split(re);
    parts.forEach((part, idx) => {
      if (idx % 2 === 1) {
        const mark = document.createElement("mark");
        mark.textContent = part;
        parent.appendChild(mark);
      } else if (part) {
        parent.appendChild(document.createTextNode(part));
      }
    });
  }

  function attachDynamicSearch({ inputEl, suggestEl, searchBtnEl, getSuggestions, onRunSearch, onSelectSuggestion }) {
    let typeTimer = null;
    let suggestTimer = null;
    let activeIdx = -1;
    let currentItems = [];

    function hideSuggestions() {
      suggestEl.classList.add("hidden");
      suggestEl.innerHTML = "";
      activeIdx = -1;
      currentItems = [];
    }

    function renderSuggestions() {
      const q = inputEl.value.trim();
      if (q.length < 2) {
        hideSuggestions();
        return;
      }
      currentItems = getSuggestions(q).slice(0, 6);
      if (!currentItems.length) {
        hideSuggestions();
        return;
      }

      suggestEl.innerHTML = "";
      activeIdx = -1;
      currentItems.forEach((item, idx) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "suggest-item";
        btn.setAttribute("role", "option");

        const left = document.createElement("div");
        const title = document.createElement("div");
        title.className = "suggest-title";
        appendHighlightedText(title, item.title, q);
        const sub = document.createElement("div");
        sub.className = "suggest-sub";
        sub.textContent = item.sub;
        left.append(title, sub);

        const tag = document.createElement("span");
        tag.className = `tag ${item.badgeClass || ""}`.trim();
        tag.textContent = item.badge;

        btn.append(left, tag);
        btn.addEventListener("mousedown", e => {
          e.preventDefault();
          hideSuggestions();
          onSelectSuggestion(item);
        });
        btn.addEventListener("mouseenter", () => {
          activeIdx = idx;
          suggestEl.querySelectorAll(".suggest-item").forEach((el, i) => {
            el.classList.toggle("active-item", i === activeIdx);
          });
        });

        suggestEl.appendChild(btn);
      });
      suggestEl.classList.remove("hidden");
    }

    inputEl.addEventListener("input", () => {
      clearTimeout(suggestTimer);
      clearTimeout(typeTimer);
      suggestTimer = setTimeout(renderSuggestions, 110);
      typeTimer = setTimeout(() => onRunSearch(), 280);
    });

    inputEl.addEventListener("keydown", e => {
      const items = suggestEl.querySelectorAll(".suggest-item");
      if (e.key === "ArrowDown" && items.length) {
        e.preventDefault();
        activeIdx = (activeIdx + 1) % items.length;
        items.forEach((el, i) => el.classList.toggle("active-item", i === activeIdx));
        return;
      }
      if (e.key === "ArrowUp" && items.length) {
        e.preventDefault();
        activeIdx = (activeIdx - 1 + items.length) % items.length;
        items.forEach((el, i) => el.classList.toggle("active-item", i === activeIdx));
        return;
      }
      if (e.key === "Escape") {
        hideSuggestions();
        return;
      }
      if (e.key === "Enter") {
        e.preventDefault();
        clearTimeout(typeTimer);
        if (activeIdx >= 0 && currentItems[activeIdx]) {
          const picked = currentItems[activeIdx];
          hideSuggestions();
          onSelectSuggestion(picked);
        } else {
          hideSuggestions();
          onRunSearch(true);
        }
      }
    });

    searchBtnEl.addEventListener("click", () => {
      clearTimeout(typeTimer);
      hideSuggestions();
      onRunSearch(true);
    });

    inputEl.addEventListener("blur", () => {
      setTimeout(hideSuggestions, 140);
    });

    return { hideSuggestions };
  }

  // ── Theme & Navigation ────────────────────────────────────────────────────
  function applyTheme(theme) {
    state.theme = theme;
    document.documentElement.setAttribute("data-theme", theme);
    $("theme-toggle").textContent = theme === "dark" ? "Light Mode" : "Dark Mode";
    localStorage.setItem("vault_studio_theme", theme);
  }

  function activateTab(tabName) {
    document.querySelectorAll(".tab-btn").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.tab === tabName);
    });
    document.querySelectorAll(".tab-panel").forEach(panel => {
      panel.classList.toggle("active", panel.id === `tab-${tabName}`);
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function initTabs() {
    document.querySelectorAll(".tab-btn").forEach(btn => {
      btn.addEventListener("click", () => activateTab(btn.dataset.tab));
    });
    document.querySelectorAll(".jump-tab").forEach(btn => {
      btn.addEventListener("click", () => activateTab(btn.dataset.goto));
    });
    const hash = location.hash.replace("#", "");
    if (["qa", "scenarios", "policy", "onboard", "troubleshoot"].includes(hash)) {
      activateTab(hash);
    }
  }

  // ── Accordion Helper ──────────────────────────────────────────────────────
  function buildAccordionCard({ badgeText, badgeClass, title, summary, openByDefault, buildBody }) {
    const card = document.createElement("article");
    card.className = `acc-card${openByDefault ? " open" : ""}`;

    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "acc-trigger";
    trigger.setAttribute("aria-expanded", String(!!openByDefault));

    const titleWrap = document.createElement("div");
    titleWrap.className = "acc-title-wrap";

    if (badgeText) {
      const meta = document.createElement("div");
      meta.className = "acc-meta";
      const tag = document.createElement("span");
      tag.className = `tag ${badgeClass || ""}`.trim();
      tag.textContent = badgeText;
      meta.appendChild(tag);
      titleWrap.appendChild(meta);
    }

    const h3 = document.createElement("h3");
    h3.className = "acc-title";
    h3.textContent = title;

    const sum = document.createElement("p");
    sum.className = "acc-summary";
    sum.textContent = summary;

    titleWrap.append(h3, sum);

    const chev = document.createElement("span");
    chev.className = "acc-chevron";
    chev.textContent = "▾";

    trigger.append(titleWrap, chev);

    const body = document.createElement("div");
    body.className = "acc-body";
    const bodyInner = document.createElement("div");
    bodyInner.className = "acc-body-inner";
    buildBody(bodyInner);
    body.appendChild(bodyInner);

    trigger.addEventListener("click", () => {
      const isOpen = card.classList.toggle("open");
      trigger.setAttribute("aria-expanded", String(isOpen));
    });

    card.append(trigger, body);
    return card;
  }

  // ── Q&A Tab ───────────────────────────────────────────────────────────────
  function renderQACategories() {
    const cats = ["All", ...new Set(window.VAULT_DATA.QA_ARTICLES.map(a => a.category))];
    const container = $("qa-categories");
    container.innerHTML = "";
    cats.forEach(cat => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `chip ${state.qaCategory === cat ? "active" : ""}`;
      btn.textContent = cat;
      btn.addEventListener("click", () => {
        state.qaCategory = cat;
        renderQACategories();
        renderQA();
      });
      container.appendChild(btn);
    });
  }

  function resetQA() {
    $("qa-search-input").value = "";
    state.qaCategory = "All";
    renderQACategories();
    renderQA();
  }

  function renderQA() {
    const query = $("qa-search-input").value;
    const isSearching = query.trim().length > 0;
    checkSensitive(query);
    syncActiveChip("#qa-quick-chips .chip", query);

    // Smoothly collapse landing intro cards while actively searching
    $("qa-intro-sections").classList.toggle("collapsed", isSearching);

    const results = window.VaultSearch.searchQA(query, state.qaCategory);
    updateSearchStatus($("qa-search-status"), query, results.length, "answer", resetQA);

    const list = $("qa-results");
    list.innerHTML = "";

    $("qa-count").textContent = `${results.length} topic${results.length === 1 ? "" : "s"}`;

    if (!results.length) {
      const empty = document.createElement("div");
      empty.className = "panel";
      const h3 = document.createElement("h3");
      h3.textContent = "No exact match found";
      const p = document.createElement("p");
      p.className = "muted";
      p.textContent = "Try simpler keywords like 'approle', 'jenkins', 'kv2', or check Real Examples.";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn btn-ghost btn-sm";
      btn.style.marginTop = "10px";
      btn.textContent = "Show all topics";
      btn.addEventListener("click", resetQA);
      empty.append(h3, p, btn);
      list.appendChild(empty);
      return;
    }

    results.forEach(({ article }, idx) => {
      const card = buildAccordionCard({
        badgeText: article.category,
        title: article.title,
        summary: article.summary,
        openByDefault: isSearching && idx === 0,
        buildBody: body => {
          article.body.forEach(para => {
            const p = document.createElement("p");
            p.textContent = para.replace(/\*\*/g, "");
            body.appendChild(p);
          });

          if (article.example) {
            const block = document.createElement("div");
            block.className = "sub-block";
            const head = document.createElement("div");
            head.className = "sub-block-head";
            const span = document.createElement("span");
            span.textContent = "Example";
            const cp = document.createElement("button");
            cp.type = "button";
            cp.className = "btn btn-ghost btn-xs";
            cp.textContent = "Copy";
            cp.addEventListener("click", () => copyText(article.example));
            head.append(span, cp);

            const pre = document.createElement("pre");
            pre.className = "code-block code-sm";
            const code = document.createElement("code");
            code.textContent = article.example;
            pre.appendChild(code);

            block.append(head, pre);
            body.appendChild(block);
          }
        }
      });
      list.appendChild(card);
    });
  }

  function initQA() {
    renderQACategories();
    renderQA();

    const triggerQA = (shouldScroll = false) => {
      renderQA();
      if (shouldScroll) {
        setTimeout(() => {
          scrollToResults($("qa-search-status").classList.contains("hidden") ? $("qa-results") : $("qa-search-status"));
        }, 220);
      }
    };

    const qaControl = attachDynamicSearch({
      inputEl: $("qa-search-input"),
      suggestEl: $("qa-suggest"),
      searchBtnEl: $("qa-search-btn"),
      getSuggestions: q => {
        const qaHits = window.VaultSearch.searchQA(q, "All").slice(0, 4).map(({ article }) => ({
          kind: "qa",
          title: article.title,
          sub: article.summary,
          badge: article.category,
          query: article.title
        }));
        const scHits = window.VaultSearch.searchScenarios(q).slice(0, 2).map(sc => ({
          kind: "scenarios",
          title: sc.title,
          sub: sc.summary,
          badge: "Example",
          badgeClass: "tag-ok",
          query: sc.title
        }));
        const tsHits = window.VaultSearch.searchTroubleshoot(q).slice(0, 2).map(ts => ({
          kind: "troubleshoot",
          title: ts.title,
          sub: ts.symptoms,
          badge: "Error Fix",
          badgeClass: "tag-warn",
          query: ts.title
        }));
        return [...qaHits, ...scHits, ...tsHits];
      },
      onRunSearch: shouldScroll => triggerQA(shouldScroll),
      onSelectSuggestion: item => {
        if (item.kind === "scenarios") {
          $("sc-search-input").value = item.query;
          renderScenarios();
          activateTab("scenarios");
          setTimeout(() => scrollToResults($("sc-search-status")), 220);
          return;
        }
        if (item.kind === "troubleshoot") {
          $("ts-search-input").value = item.query;
          renderTroubleshoot();
          activateTab("troubleshoot");
          setTimeout(() => scrollToResults($("ts-search-status")), 220);
          return;
        }
        $("qa-search-input").value = item.query;
        state.qaCategory = "All";
        renderQACategories();
        triggerQA(true);
      }
    });

    $("qa-clear-btn").addEventListener("click", () => {
      qaControl.hideSuggestions();
      resetQA();
    });

    document.querySelectorAll("#qa-quick-chips .chip").forEach(chip => {
      chip.addEventListener("click", () => {
        qaControl.hideSuggestions();
        $("qa-search-input").value = chip.dataset.q;
        state.qaCategory = "All";
        renderQACategories();
        triggerQA(true);
      });
    });
  }

  // ── Real Examples Tab ─────────────────────────────────────────────────────
  function resetScenarios() {
    $("sc-search-input").value = "";
    renderScenarios();
  }

  function renderScenarios() {
    const query = $("sc-search-input").value;
    const isSearching = query.trim().length > 0;
    checkSensitive(query);
    syncActiveChip(".sc-chip", query);

    const items = window.VaultSearch.searchScenarios(query);
    updateSearchStatus($("sc-search-status"), query, items.length, "example", resetScenarios);

    const list = $("sc-results");
    list.innerHTML = "";

    if (!items.length) {
      const empty = document.createElement("div");
      empty.className = "panel";
      const h3 = document.createElement("h3");
      h3.textContent = "No matching example yet";
      const p = document.createElement("p");
      p.className = "muted";
      p.textContent = "Try keywords like 'ec2 jenkins', 'kubernetes', 'aws iam', 'github actions', or 'vm approle'. You can also build any combination in Connect an App.";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn btn-ghost btn-sm";
      btn.style.marginTop = "10px";
      btn.textContent = "Show all examples";
      btn.addEventListener("click", resetScenarios);
      empty.append(h3, p, btn);
      list.appendChild(empty);
      return;
    }

    items.forEach((sc, idx) => {
      const card = buildAccordionCard({
        badgeText: sc.badge,
        title: sc.title,
        summary: sc.summary,
        openByDefault: idx === 0,
        buildBody: body => {
          // Visual Flow Diagram
          const diagBox = document.createElement("div");
          diagBox.className = "diagram-box";
          const cap = document.createElement("div");
          cap.className = "diagram-caption";
          cap.innerHTML = "<span>Step-by-Step Flow</span><span>Architecture</span>";
          const svgHost = document.createElement("div");
          svgHost.innerHTML = window.VaultDiagrams.renderFlowSvg(sc.diagram);
          diagBox.append(cap, svgHost);
          body.appendChild(diagBox);

          // Prerequisites
          const preBox = document.createElement("div");
          preBox.className = "prereq-box";
          const preH = document.createElement("h3");
          preH.textContent = "Prerequisites before you start";
          const preUl = document.createElement("ul");
          sc.prerequisites.forEach(p => {
            const li = document.createElement("li");
            li.textContent = p;
            preUl.appendChild(li);
          });
          preBox.append(preH, preUl);
          body.appendChild(preBox);

          // Walkthrough steps
          const stepH = document.createElement("h4");
          stepH.style.margin = "14px 0 6px";
          stepH.textContent = "How it works step by step";
          const ol = document.createElement("ol");
          ol.className = "steps-list";
          sc.walkthrough.forEach(w => {
            const li = document.createElement("li");
            li.textContent = w;
            ol.appendChild(li);
          });
          body.append(stepH, ol);

          // Code / CLI snippet
          if (sc.snippet) {
            const block = document.createElement("div");
            block.className = "sub-block";
            const head = document.createElement("div");
            head.className = "sub-block-head";
            const span = document.createElement("span");
            span.textContent = sc.snippetTitle || "Configuration Example";
            const cp = document.createElement("button");
            cp.type = "button";
            cp.className = "btn btn-ghost btn-xs";
            cp.textContent = "Copy";
            cp.addEventListener("click", () => copyText(sc.snippet));
            head.append(span, cp);

            const pre = document.createElement("pre");
            pre.className = "code-block code-sm";
            const code = document.createElement("code");
            code.textContent = sc.snippet;
            pre.appendChild(code);

            block.append(head, pre);
            body.appendChild(block);
          }

          // Jump to Connect an App pre-filled
          if (sc.recommendedStack) {
            const act = document.createElement("div");
            act.className = "scenario-actions";
            const goBtn = document.createElement("button");
            goBtn.type = "button";
            goBtn.className = "btn btn-primary btn-sm";
            goBtn.textContent = "Customize This Scenario in Connect an App →";
            goBtn.addEventListener("click", () => {
              $("ob-platform").value = sc.recommendedStack.platform;
              $("ob-engine").value = sc.recommendedStack.engine;
              $("ob-stack").value = sc.recommendedStack.stack;
              userPickedStack = true;
              renderPrereqFields();
              updateOnboard();
              activateTab("onboard");
              showToast(`Loaded "${sc.badge}" into Connect an App`);
            });
            act.appendChild(goBtn);
            body.appendChild(act);
          }
        }
      });

      // If searching, expand only top result; otherwise keep first scenario open as welcome example
      if (isSearching && idx > 0) {
        card.classList.remove("open");
      }
      list.appendChild(card);
    });
  }

  function initScenarios() {
    const triggerSc = (shouldScroll = false) => {
      renderScenarios();
      if (shouldScroll) {
        setTimeout(() => {
          scrollToResults($("sc-search-status").classList.contains("hidden") ? $("sc-results") : $("sc-search-status"));
        }, 160);
      }
    };

    const scControl = attachDynamicSearch({
      inputEl: $("sc-search-input"),
      suggestEl: $("sc-suggest"),
      searchBtnEl: $("sc-search-btn"),
      getSuggestions: q => window.VaultSearch.searchScenarios(q).map(sc => ({
        title: sc.title,
        sub: sc.summary,
        badge: sc.badge,
        query: sc.title
      })),
      onRunSearch: shouldScroll => triggerSc(shouldScroll),
      onSelectSuggestion: item => {
        $("sc-search-input").value = item.query;
        triggerSc(true);
      }
    });

    $("sc-clear-btn").addEventListener("click", () => {
      scControl.hideSuggestions();
      resetScenarios();
    });
    document.querySelectorAll(".sc-chip").forEach(chip => {
      chip.addEventListener("click", () => {
        scControl.hideSuggestions();
        $("sc-search-input").value = chip.dataset.q;
        triggerSc(true);
      });
    });
    renderScenarios();
  }

  // ── Policy Studio Tab ─────────────────────────────────────────────────────
  const BASIC_CAPS = ["read", "list", "create", "update", "delete"];
  const ADV_CAPS = ["patch", "sudo", "deny"];
  const ENGINE_OPTIONS = [
    { id: "kv2", label: "KV v2 (auto /data/)", mount: "kv" },
    { id: "kv1", label: "KV v1", mount: "kv1" },
    { id: "database", label: "Database (dynamic)", mount: "database" },
    { id: "ldap", label: "LDAP / AD", mount: "ldap" },
    { id: "pki", label: "PKI (certs)", mount: "pki_int" },
    { id: "transit", label: "Transit (crypto)", mount: "transit" },
    { id: "custom", label: "Custom Mount", mount: "sys" }
  ];

  function renderPolicyExplainerDiagram() {
    $("pol-explainer-diagram").innerHTML = window.VaultDiagrams.renderFlowSvg({
      nodes: [
        { title: "App Token", sub: "Has attached policies", accent: "blue" },
        { title: "Path Match", sub: 'kv/data/app/prod/*', accent: "purple" },
        { title: "Capability Check", sub: 'read / list / create', accent: "gold" },
        { title: "Allow or 403", sub: "Explicit deny wins", accent: "green" }
      ],
      arrows: [
        { from: 0, to: 1, label: "1. Request" },
        { from: 1, to: 2, label: "2. Match" },
        { from: 2, to: 3, label: "3. Enforce" }
      ]
    });
  }

  function renderPresets() {
    const box = $("policy-presets");
    box.innerHTML = "";
    window.VAULT_DATA.POLICY_PRESETS.forEach(preset => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chip";
      btn.title = preset.desc;
      btn.textContent = preset.name;
      btn.addEventListener("click", () => {
        state.policyRules = JSON.parse(JSON.stringify(preset.rules));
        $("pol-name").value = `${preset.id}-policy`;
        renderPolicyRules();
        updatePolicyOutput();
        showToast(`Loaded "${preset.name}"`);
      });
      box.appendChild(btn);
    });
  }

  function makeCapCheckbox(rule, cap) {
    const lbl = document.createElement("label");
    lbl.className = "cap-check";
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = (rule.caps || []).includes(cap);
    cb.addEventListener("change", () => {
      const set = new Set(rule.caps || []);
      if (cb.checked) set.add(cap);
      else set.delete(cap);
      rule.caps = Array.from(set);
      updatePolicyOutput();
    });
    lbl.append(cb, document.createTextNode(cap));
    return lbl;
  }

  function renderPolicyRules() {
    const list = $("policy-rules-list");
    list.innerHTML = "";

    state.policyRules.forEach((rule, idx) => {
      const card = document.createElement("div");
      card.className = "rule-card";

      const top = document.createElement("div");
      top.className = "rule-top";
      const title = document.createElement("strong");
      title.textContent = `Path Rule #${idx + 1}`;
      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn btn-danger btn-xs";
      delBtn.textContent = "Remove";
      delBtn.disabled = state.policyRules.length === 1;
      delBtn.addEventListener("click", () => {
        state.policyRules.splice(idx, 1);
        renderPolicyRules();
        updatePolicyOutput();
      });
      top.append(title, delBtn);

      const grid = document.createElement("div");
      grid.className = "rule-grid";

      const engWrap = document.createElement("div");
      const engLbl = document.createElement("label");
      engLbl.textContent = "Engine";
      const engSel = document.createElement("select");
      engSel.className = "input";
      ENGINE_OPTIONS.forEach(opt => {
        const o = document.createElement("option");
        o.value = opt.id;
        o.textContent = opt.label;
        o.selected = rule.engine === opt.id;
        engSel.appendChild(o);
      });
      engSel.addEventListener("change", () => {
        rule.engine = engSel.value;
        const found = ENGINE_OPTIONS.find(o => o.id === engSel.value);
        if (found) rule.mount = found.mount;
        rule.includeMeta = rule.engine === "kv2";
        renderPolicyRules();
        updatePolicyOutput();
      });
      engWrap.append(engLbl, engSel);

      const mntWrap = document.createElement("div");
      const mntLbl = document.createElement("label");
      mntLbl.textContent = "Mount";
      const mntInp = document.createElement("input");
      mntInp.className = "input";
      mntInp.value = rule.mount;
      mntInp.addEventListener("input", () => {
        rule.mount = mntInp.value;
        updatePolicyOutput();
      });
      mntWrap.append(mntLbl, mntInp);

      const pWrap = document.createElement("div");
      const pLbl = document.createElement("label");
      pLbl.textContent = rule.engine === "kv2" ? "Subpath (auto /data/)" : "Subpath";
      const pInp = document.createElement("input");
      pInp.className = "input";
      pInp.value = rule.path;
      pInp.placeholder = "app/prod/*";
      pInp.addEventListener("input", () => {
        rule.path = pInp.value;
        updatePolicyOutput();
      });
      pWrap.append(pLbl, pInp);

      grid.append(engWrap, mntWrap, pWrap);

      const capLbl = document.createElement("label");
      capLbl.textContent = "Allowed actions";
      const capGrid = document.createElement("div");
      capGrid.className = "caps-grid";
      BASIC_CAPS.forEach(cap => capGrid.appendChild(makeCapCheckbox(rule, cap)));

      const advDetails = document.createElement("details");
      advDetails.className = "adv-caps";
      if ((rule.caps || []).some(c => ADV_CAPS.includes(c))) advDetails.open = true;
      const advSum = document.createElement("summary");
      advSum.textContent = "Advanced capabilities (patch, sudo, deny)";
      const advGrid = document.createElement("div");
      advGrid.className = "caps-grid";
      ADV_CAPS.forEach(cap => advGrid.appendChild(makeCapCheckbox(rule, cap)));
      advDetails.append(advSum, advGrid);

      card.append(top, grid, capLbl, capGrid, advDetails);

      if (rule.engine === "kv2") {
        const metaRow = document.createElement("label");
        metaRow.className = "meta-toggle";
        const metaCb = document.createElement("input");
        metaCb.type = "checkbox";
        metaCb.checked = !!rule.includeMeta;
        metaCb.addEventListener("change", () => {
          rule.includeMeta = metaCb.checked;
          if (!rule.metaCaps || !rule.metaCaps.length) rule.metaCaps = ["list"];
          updatePolicyOutput();
        });
        metaRow.append(metaCb, document.createTextNode("Allow folder listing (/metadata/ rule)"));
        card.appendChild(metaRow);
      }

      list.appendChild(card);
    });
  }

  function updatePolicyOutput() {
    const res = window.VaultPolicy.generateHcl({
      policyName: $("pol-name").value,
      rules: state.policyRules
    });

    $("policy-hcl-output").textContent = res.hcl;
    $("policy-cli-output").textContent = res.cli;

    const warnBox = $("policy-warnings");
    warnBox.innerHTML = "";
    res.warnings.forEach(w => {
      const div = document.createElement("div");
      div.className = `alert ${w.level === "danger" ? "alert-danger" : "alert-warn"}`;
      div.textContent = w.msg;
      warnBox.appendChild(div);
    });
  }

  function runLinter() {
    const txt = $("lint-input").value;
    checkSensitive(txt);
    const report = window.VaultPolicy.lintHcl(txt);

    $("lint-badge").textContent = `${report.score} (${report.parsedPaths} path${report.parsedPaths === 1 ? "" : "s"})`;

    const box = $("lint-findings");
    box.innerHTML = "";
    report.findings.forEach(f => {
      const div = document.createElement("div");
      const cls = f.level === "danger" ? "alert-danger"
        : f.level === "warn" ? "alert-warn"
        : f.level === "ok" ? "alert-ok"
        : "alert-info";
      div.className = `alert ${cls}`;
      div.textContent = f.msg;
      box.appendChild(div);
    });
  }

  function initPolicyStudio() {
    renderPolicyExplainerDiagram();
    renderPresets();
    renderPolicyRules();
    updatePolicyOutput();

    $("pol-name").addEventListener("input", updatePolicyOutput);
    $("add-rule-btn").addEventListener("click", () => {
      state.policyRules.push({
        engine: "kv2",
        mount: "kv",
        path: "new-service/prod/*",
        caps: ["read"],
        includeMeta: true,
        metaCaps: ["list"]
      });
      renderPolicyRules();
      updatePolicyOutput();
    });

    $("copy-hcl-btn").addEventListener("click", () => copyText($("policy-hcl-output").textContent, "HCL policy copied!"));
    $("copy-pol-cli-btn").addEventListener("click", () => copyText($("policy-cli-output").textContent, "CLI commands copied!"));
    $("download-hcl-btn").addEventListener("click", () => {
      const name = window.VaultPolicy.sanitizeSlug($("pol-name").value, "vault-policy");
      const blob = new Blob([$("policy-hcl-output").textContent], { type: "text/plain" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${name}.hcl`;
      a.click();
      URL.revokeObjectURL(url);
      showToast(`Downloaded ${name}.hcl`);
    });

    const switchSub = target => {
      document.querySelectorAll(".subtab-btn").forEach(b => b.classList.toggle("active", b.dataset.subtab === target));
      $("policy-sub-builder").classList.toggle("hidden", target !== "builder");
      $("policy-sub-linter").classList.toggle("hidden", target !== "linter");
    };

    document.querySelectorAll(".subtab-btn").forEach(btn => {
      btn.addEventListener("click", () => switchSub(btn.dataset.subtab));
    });

    $("send-to-linter-btn").addEventListener("click", () => {
      $("lint-input").value = $("policy-hcl-output").textContent;
      switchSub("linter");
      runLinter();
    });

    $("lint-input").addEventListener("input", runLinter);
    $("lint-sample-buggy").addEventListener("click", () => {
      $("lint-input").value = `# Notice the classic KV v2 + capability mistakes:
path "/kv/billing/prod/*" {
  capabilities = ["write", "list"]
}

path "sys/*" {
  capabilities = ["sudo", "read"]
}`;
      runLinter();
    });
    $("lint-sample-clean").addEventListener("click", () => {
      $("lint-input").value = `path "kv/data/billing/prod/*" {
  capabilities = ["read"]
}

path "kv/metadata/billing/prod/*" {
  capabilities = ["list"]
}`;
      runLinter();
    });
    runLinter();
  }

  // ── Onboarding Builder Tab ────────────────────────────────────────────────
  let lastOnboardPlan = null;
  let userPickedStack = false;
  const extraInputs = {
    awsAccountId: "",
    awsRoleName: "",
    k8sSa: "",
    ghRepo: "",
    jenkinsCredId: ""
  };

  function renderPrereqFields() {
    const plat = $("ob-platform").value;
    const box = $("ob-prereq-fields");
    box.innerHTML = "";
    box.classList.remove("hidden");

    const addField = (key, label, placeholder, hint) => {
      const wrap = document.createElement("div");
      wrap.className = "field";
      const lbl = document.createElement("label");
      lbl.textContent = label;
      const inp = document.createElement("input");
      inp.className = "input";
      inp.type = "text";
      inp.value = extraInputs[key] || "";
      inp.placeholder = placeholder;
      inp.addEventListener("input", () => {
        extraInputs[key] = inp.value;
        updateOnboard();
      });
      wrap.append(lbl, inp);
      if (hint) {
        const h = document.createElement("div");
        h.className = "field-hint";
        h.textContent = hint;
        wrap.appendChild(h);
      }
      box.appendChild(wrap);
    };

    if (plat === "aws") {
      addField("awsAccountId", "AWS Account ID (12 digits)", "123456789012", "Required for IAM Role ARN");
      addField("awsRoleName", "IAM Role Name", "payment-service-prod-role", "Attached to EC2 / ECS / Lambda");
    } else if (plat === "kubernetes") {
      addField("k8sSa", "Kubernetes ServiceAccount Name", "payment-service-sa", "Bound in Pod spec & Vault role");
    } else if (plat === "jenkins") {
      addField("jenkinsCredId", "Jenkins Vault Credential ID", "vault-approle-cred", "Kind: Vault AppRole Credential");
    } else if (plat === "jwt_oidc") {
      addField("ghRepo", "GitHub Org / Repository", "my-org/payment-service", "Used in OIDC bound_claims");
    } else {
      box.classList.add("hidden");
    }
  }

  function updateOnboard() {
    const plan = window.VaultOnboard.generatePlan({
      appName: $("ob-app").value,
      env: $("ob-env").value,
      platform: $("ob-platform").value,
      secretEngine: $("ob-engine").value,
      namespace: $("ob-ns").value,
      access: $("ob-access").value,
      stack: $("ob-stack").value,
      ...extraInputs
    });
    lastOnboardPlan = plan;

    $("ob-live-diagram").innerHTML = window.VaultDiagrams.renderLiveOnboardSvg(plan);
    $("ob-diag-label").textContent = `${plan.auth.name} → ${plan.engine.name}`;

    const preBox = $("ob-prereqs-box");
    preBox.innerHTML = "";
    const preTitle = document.createElement("h3");
    preTitle.textContent = `What you need ready for ${plan.auth.name}`;
    const preList = document.createElement("ul");
    plan.prerequisites.forEach(item => {
      const li = document.createElement("li");
      li.textContent = item;
      preList.appendChild(li);
    });
    preBox.append(preTitle, preList);

    const sum = $("ob-arch-summary");
    sum.innerHTML = "";
    const h3 = document.createElement("h3");
    h3.textContent = `Recommended: ${plan.auth.name} + ${plan.engine.name}`;
    const p1 = document.createElement("p");
    p1.textContent = plan.auth.why;
    const p2 = document.createElement("p");
    p2.textContent = `Path: ${plan.secretPath} | Policy: ${plan.policyName}`;
    sum.append(h3, p1, p2);

    $("ob-code-out").textContent = plan.snippet;
    $("ob-policy-out").textContent = plan.hcl;
    $("ob-policy-title").textContent = `Policy: ${plan.policyName}.hcl`;
    $("ob-cli-out").textContent = plan.adminCli;

    const cl = $("ob-checklist-out");
    cl.innerHTML = "";
    plan.checklist.forEach(item => {
      const li = document.createElement("li");
      const cb = document.createElement("input");
      cb.type = "checkbox";
      const span = document.createElement("span");
      span.textContent = item;
      li.append(cb, span);
      cl.appendChild(li);
    });
  }

  function initOnboard() {
    $("ob-stack").addEventListener("change", () => {
      userPickedStack = true;
    });

    $("ob-platform").addEventListener("change", () => {
      const plat = $("ob-platform").value;
      if (!userPickedStack) {
        if (plat === "jenkins") $("ob-stack").value = "jenkins";
        else if (plat === "jwt_oidc") $("ob-stack").value = "github-action";
        else if (plat === "kubernetes") $("ob-stack").value = "k8s-agent";
        else $("ob-stack").value = "python";
      }
      renderPrereqFields();
    });

    ["ob-app", "ob-env", "ob-platform", "ob-engine", "ob-ns", "ob-access", "ob-stack"].forEach(id => {
      $(id).addEventListener("input", updateOnboard);
      $(id).addEventListener("change", updateOnboard);
    });

    document.querySelectorAll(".ob-view-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".ob-view-btn").forEach(b => b.classList.toggle("active", b === btn));
        document.querySelectorAll(".ob-view").forEach(v => v.classList.add("hidden"));
        $(`ob-view-${btn.dataset.view}`).classList.remove("hidden");
      });
    });

    document.querySelectorAll(".copy-target").forEach(btn => {
      btn.addEventListener("click", () => copyText($(btn.dataset.target).textContent));
    });

    $("copy-onboard-md-btn").addEventListener("click", () => {
      if (lastOnboardPlan) copyText(lastOnboardPlan.markdownExport, "Full Markdown guide copied!");
    });

    $("ob-open-in-policy-btn").addEventListener("click", () => {
      if (!lastOnboardPlan) return;
      $("pol-name").value = lastOnboardPlan.policyName;
      state.policyRules = [{
        engine: lastOnboardPlan.engine.id,
        mount: lastOnboardPlan.engine.mount,
        path: lastOnboardPlan.secretPath.replace(new RegExp(`^${lastOnboardPlan.engine.mount}/(data/)?`), ""),
        caps: $("ob-access").value === "crud" ? ["create", "read", "update", "delete"] : ["read"],
        includeMeta: lastOnboardPlan.engine.id === "kv2",
        metaCaps: ["list"]
      }];
      renderPolicyRules();
      updatePolicyOutput();
      activateTab("policy");
      showToast("Opened policy in Policy Builder");
    });

    renderPrereqFields();
    updateOnboard();
  }

  // ── Troubleshooter Tab ────────────────────────────────────────────────────
  function resetTroubleshoot() {
    $("ts-search-input").value = "";
    renderTroubleshoot();
  }

  function renderTroubleshoot() {
    const query = $("ts-search-input").value;
    const isSearching = query.trim().length > 0;
    checkSensitive(query);
    syncActiveChip(".ts-chip", query);

    const items = window.VaultSearch.searchTroubleshoot(query);
    updateSearchStatus($("ts-search-status"), query, items.length, "fix", resetTroubleshoot);

    const ctx = {
      role: $("ts-role").value.trim(),
      policy: $("ts-policy").value.trim(),
      path: $("ts-path").value.trim()
    };

    const box = $("ts-results");
    box.innerHTML = "";

    if (!items.length) {
      const card = document.createElement("div");
      card.className = "panel";
      const h3 = document.createElement("h3");
      h3.textContent = "No matching error playbook found";
      const p = document.createElement("p");
      p.className = "muted";
      p.textContent = "Try terms like '403', 'secret_id', 'kubernetes', 'sealed', 'lease', or 'namespace'.";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn btn-ghost btn-sm";
      btn.style.marginTop = "10px";
      btn.textContent = "Show all errors";
      btn.addEventListener("click", resetTroubleshoot);
      card.append(h3, p, btn);
      box.appendChild(card);
      return;
    }

    items.forEach((item, idx) => {
      const card = buildAccordionCard({
        badgeText: item.severity,
        badgeClass: item.severity === "Cluster Outage" ? "tag-danger" : "tag-warn",
        title: item.title,
        summary: item.symptoms,
        openByDefault: isSearching && idx === 0,
        buildBody: body => {
          const cause = document.createElement("p");
          const causeStrong = document.createElement("strong");
          causeStrong.textContent = "Why this happens: ";
          cause.append(causeStrong, document.createTextNode(item.cause));

          const ol = document.createElement("ol");
          ol.className = "steps-list";
          item.fixSteps.forEach(step => {
            const li = document.createElement("li");
            li.textContent = step;
            ol.appendChild(li);
          });

          const cmdText = item.commands(ctx);
          const block = document.createElement("div");
          block.className = "sub-block";
          const head = document.createElement("div");
          head.className = "sub-block-head";
          const lbl = document.createElement("span");
          lbl.textContent = "Commands to check & fix";
          const cp = document.createElement("button");
          cp.type = "button";
          cp.className = "btn btn-primary btn-xs";
          cp.textContent = "Copy CLI";
          cp.addEventListener("click", () => copyText(cmdText));
          head.append(lbl, cp);

          const pre = document.createElement("pre");
          pre.className = "code-block code-sm";
          const code = document.createElement("code");
          code.textContent = cmdText;
          pre.appendChild(code);
          block.append(head, pre);

          body.append(cause, ol, block);
        }
      });
      box.appendChild(card);
    });
  }

  function initTroubleshoot() {
    ["ts-role", "ts-policy", "ts-path"].forEach(id => {
      $(id).addEventListener("input", renderTroubleshoot);
    });

    const triggerTs = (shouldScroll = false) => {
      renderTroubleshoot();
      if (shouldScroll) {
        setTimeout(() => {
          scrollToResults($("ts-search-status").classList.contains("hidden") ? $("ts-results") : $("ts-search-status"));
        }, 160);
      }
    };

    const tsControl = attachDynamicSearch({
      inputEl: $("ts-search-input"),
      suggestEl: $("ts-suggest"),
      searchBtnEl: $("ts-search-btn"),
      getSuggestions: q => window.VaultSearch.searchTroubleshoot(q).map(ts => ({
        title: ts.title,
        sub: ts.symptoms,
        badge: ts.severity,
        badgeClass: ts.severity === "Cluster Outage" ? "tag-danger" : "tag-warn",
        query: ts.title
      })),
      onRunSearch: shouldScroll => triggerTs(shouldScroll),
      onSelectSuggestion: item => {
        $("ts-search-input").value = item.query;
        triggerTs(true);
      }
    });

    $("ts-clear-btn").addEventListener("click", () => {
      tsControl.hideSuggestions();
      resetTroubleshoot();
    });
    document.querySelectorAll(".ts-chip").forEach(c => {
      c.addEventListener("click", () => {
        tsControl.hideSuggestions();
        $("ts-search-input").value = c.dataset.q;
        triggerTs(true);
      });
    });
    renderTroubleshoot();
  }

  // ── Bootstrap ─────────────────────────────────────────────────────────────
  applyTheme(state.theme);
  $("theme-toggle").addEventListener("click", () => {
    applyTheme(state.theme === "dark" ? "light" : "dark");
  });

  initTabs();
  initQA();
  initScenarios();
  initPolicyStudio();
  initOnboard();
  initTroubleshoot();
})();
