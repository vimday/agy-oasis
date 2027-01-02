import type { StageState } from '../types.js';

const ATTR = 'data-oasis-cursive';
const MARKED = `[${ATTR}="1"]`;
const CONTROL = 'button,summary,em,i,.italic,[style*="italic"],div:has(>svg):has(>span),div:has(>span>svg),div:has(>div>svg),div:has(>button>svg),div:has(>a>svg),.cursor-pointer,.text-muted-foreground,[aria-live="polite"],[role="button"],[role="status"],[aria-expanded],[data-testid="thinking"],[data-testid="working"],[data-testid="reasoning"],[aria-current="step"],[data-status="in_progress"],[data-status="done"],[data-status="completed"],[data-status="pending"],[data-status="skipped"],[data-status="failed"]';
const EXCLUDED = 'p,pre,code,kbd,samp,[data-language],[class*="font-mono"],[data-testid*="diff"],a,li,table,blockquote,h1,h2,h3,h4,h5,h6,aside,nav,[contenteditable],.markdown-body,.prose,.bg-sidebar,.surface-composer-card,[data-oasis-root],[data-testid="planner-response-text"],[data-testid="artifact-view"],[data-testid="artifact-card"],[data-testid="bubble-artifact-card"],.artifact-card,[data-testid="interaction-takeover-card"],[data-testid="diff-summary-bar"],[data-testid="user-input-step"],[data-testid="user-message-bubble"],[data-testid="agent-input-box"],[data-testid="queued-messages-card"],[data-testid="review-changes-bar"],[data-testid="changes-summary-bar"]';
const ACTION_BLOCKED = 'pre,code,kbd,samp,[data-language],[class*="font-mono"],[data-testid*="diff"],table,p,blockquote,[contenteditable],.markdown-body,.prose,[data-oasis-root]';
const PLAN = '[data-testid="step-plan"]';
const CURRENT = '[aria-current="step"],[data-status="in_progress"],[data-status="done"],[data-status="completed"],[data-status="pending"],[data-status="skipped"],[data-status="failed"]';
const PROSE_PUNCT = /[。！？]|[!?](?:\s|$)|(?:^|[^.])\.(?:\s|$)/;
const CLOCK = /^(?:[·•]\s*)?(?:<\s*1\s*s|\d{1,4}\s*ms|\d{1,2}\.\d\s*s|(?:\d{1,4}\s*[hms]\s*){1,3})$/i;
const DIFF_STAT = /^[+−-]\d+$/;
const MCP_CALL = /^(?:@[a-z0-9_-]+\/)?[a-z][a-z0-9_./-]{1,48}(?:\s*[·•]\s*|:)[a-z][a-z0-9_.-]{1,64}$/i;
const DURATION = /^(?:(?:Worked|Thought|Reasoned|Planned) for (?:<\s*1\s*s|\d{1,4}\s*ms|\d{1,2}\.\d\s*s|(?:\d{1,4}\s*[hms]\s*){1,3})(?:·? ?\d+\/\d+ steps?)?|已(?:工作|思考|推理|規劃|规划)\s*(?:\d{1,4}\s*(?:小[時时]|分[鐘钟]?|秒)\s*){1,3})$/i;
const PHASE = /^(?:Thinking|Working|Reasoning|Planning|Waiting(?: for (?:approval|subagents?|background tasks?|tasks?|response|reply|user|input|tools?|permission|confirmation))?|Reviewing|Searching|Compacting|Analyzing|Exploring|Explored|Auditing|Verifying|Building|Running|Reading|Editing|Executing|Writing|Testing|Debugging|Diagnosing|Checking|Inspecting|Updating|Creating|Deleting|Fetching|Loading|Listing|Probing|Viewing|Rebasing|Pushing|Pulling|Merging|Cloning|Compiling|Installing|Deploying|Formatting|Linting|Fixing|Packaging|Publishing|Generating|Indexing|Retrying|等待(?:审批|審批|确认|確認|子代理|后台任务|後台任務|背景任務|任务|任務|回复|回覆|输入|輸入)?|(?:思考|工作|等待|規劃|规划|搜尋|搜索|審查|审查|分析|構建|构建|驗證|验证|調試|调试|讀取|读取|運行|运行|執行|执行|編輯|编辑|探索)中|正在(?:思考|工作|等待|規劃|规划|搜尋|搜索|審查|审查|分析|構建|构建|驗證|验证|調試|调试|讀取|读取|運行|运行|執行|执行|編輯|编辑|探索))(?:\.{2,3}|…)?$/i;
const TOOL_CLAUSE = '(?:explored(?:\\s+(?:(?:\\d+\\s+)?files?|\\d+\\s+search(?:es)?))?|(?:ran|executed)\\s+(?:\\d+\\s+)?(?:(?:terminal|shell)\\s+)?commands?|(?:edited|read|updated|created|deleted|wrote|analyzed|checked|reviewed|viewed|inspected|patched)\\s+(?:\\d+\\s+)?files?|\\d+\\s+search(?:es)?|searched|analyzed|checked|verified|compacted)';
const PROGRESS = new RegExp(`^(?:\\d+\\s*/\\s*\\d+\\s*(?:steps?|步)|\\d+\\s*(?:subagents?(?:\\s*/\\s*tasks?)?|tasks?) running|\\d+\\s*[個个](?:子代理(?:\\s*/\\s*任[務务])?|任[務务])[運运]行中|Message from [^\\n。！？]{2,180}[^\\s.!?。！？]|Started\\s+(?:\\d+\\s+)?subagents?(?:\\s*[·•]\\s*[^\\n。！？]{2,48})?|${TOOL_CLAUSE}(?:,\\s*${TOOL_CLAUSE}){0,5})$`, 'i');
const isStatus = (text: string) => !PROSE_PUNCT.test(text) && (DURATION.test(text) || PHASE.test(text) || PROGRESS.test(text));
const ACTION = /^(?:Started|Spawned|Delegated|Ran|Running|Executed|Executing|Read|Reading|Edited|Editing|Analyzed|Analyzing|Checked|Checking|Updated|Updating|Created|Creating|Deleted|Deleting|Explored|Exploring|Searched|Searching|Viewed|Viewing|Wrote|Written|Writing|Reviewed|Reviewing|Inspected|Inspecting|Fetched|Fetching|Listed|Listing|Found|Verified|Verifying|Built|Building|Tested|Testing|Probed|Probing|Called|Calling|Invoked|Invoking|Loaded|Loading|Saved|Moved|Renamed|Copied|Removed|Fixed|Fixing|Patched|Patching|Compacted|Compacting|Rebased|Rebasing|Pushed|Pushing|Pulled|Pulling|Merged|Merging|Cloned|Cloning|Compiled|Compiling|Installed|Installing|Deployed|Deploying|Message from|已[運运]行|已[執执]行|已[讀读]取|已[編编][輯辑]|已搜[尋索]|已[啟启][動动]|已分析|已探索|已[檢检]查|已更新|已[創创]建|已[刪删]除|已查看|已[驗验][證证]|正在[運运]行|正在[執执]行|正在[讀读]取|正在[編编][輯辑]|正在搜[尋索]|正在分析|正在探索)$/i;
const SUMMARY_BTN = /^(?:(?:Ran|Running|Executed|Executing|Checked|Checking|Started|Spawned|Delegated|Explored|Exploring|Analyzed|Analyzing|Edited|Editing|Read|Reading|Searched|Searching|Rebased|Rebasing|Updated|Created|Deleted|Reviewed|Viewed|Verified|Built|Tested|Fetched|Pushed|Pulled|Merged|Fixed|Patched|Compacted) [^\n。！？]{3,168}|(?:已[運运]行|已[執执]行|已[讀读]取|已[編编][輯辑]|已搜[尋索]|已[啟启][動动]|已分析|已探索|已[檢检]查|已更新|已[創创]建|已[刪删]除|已查看|已[驗验][證证]|正在[運运]行|正在[執执]行|正在[讀读]取|正在[編编][輯辑]|正在搜[尋索]|正在分析|正在探索)\s*[^\n。！？]{2,96}|[^\n。！？]{4,168} (?:finished|completed|已完成))$/i;
const NOT_GERUND = '(?!Nothing\\b|Something\\b|Everything\\b|Anything\\b|During\\b|Spring\\b|String\\b|Morning\\b|Evening\\b|Warning\\b|Meaning\\b|Setting\\b|Feeling\\b|Meeting\\b)';
const FOCUS_TEXT = new RegExp(`^(?:${NOT_GERUND}[A-Z][a-z]{1,18}ing [^\\n。！？]{2,108}|(?:正在|检查|核验|构建|修复|分析|调试|读取|运行|执行|编辑|探索|搜索|验证)[^\\n。！？]{2,52})$`);
const INLINE_FOCUS = new RegExp(`^(?:${NOT_GERUND}[A-Z][a-z]{1,18}ing [^\\n。！？]{2,104}|(?:正在|检查|核验|构建|修复|分析|调试|读取|运行|执行|编辑|探索|搜索|验证)[^\\n。！？]{2,48})(?:\\s*·?\\s*(?:\\d{1,4}\\s*[hms]\\s*){1,3})(?:\\s*[⌄›>▾▼]+)?$`);
const LIVE_FOCUS_VERB = /^(?:Rebasing|Checking|Running|Reading|Editing|Executing|Exploring|Analyzing|Searching|Inspecting|Probing|Diagnosing|Debugging|Auditing|Verifying|Building|Testing|Updating|Creating|Deleting|Fetching|Loading|Listing|Viewing|Writing|Reviewing|Compiling|Installing|Deploying|Rendering|Generating|Preparing|Scanning|Syncing|Cloning|Pushing|Pulling|Merging|Resolving|Validating|Formatting|Refactoring|Migrating|Packaging|Publishing|Monitoring|Watching|Fixing|Polishing|Hardening|Cleaning|Upgrading|Designing|Implementing|Investigating|Comparing|Evaluating|Summarizing|Configuring|Optimizing|Patching|Switching) [^\n。！？]{2,108}$/;
const DECOR_TEXT = /^[·•›>⌄▾▼▴▲▸▹]+$/;
const focusEchoes = new WeakMap<Element, Set<string>>();

export function wantsThoughtCursive(s: StageState): boolean {
  const th = s.config.theme;
  return (th.applyToHost || Boolean(th.applyTypographyToHost)) && th.params.italicComments !== false;
}

const isDecor = (c: Element): boolean => {
  if (c.matches('svg')) return true;
  if (!c.matches('span,div,i')) return false;
  const txt = (c.textContent || '').trim();
  if (!txt) return !c.closest(EXCLUDED);
  return !c.childElementCount && DECOR_TEXT.test(txt);
};

const hasDirectText = (el: Element): boolean => {
  const nodes = (el as { childNodes?: ArrayLike<{ nodeType: number; textContent: string | null }> }).childNodes;
  if (!nodes) return false;
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i]!;
    if (n.nodeType === 3 && n.textContent && n.textContent.trim()) return true;
  }
  return false;
};

const INLINE_PHRASE = 'span,div,time,strong,b,em,i';
const ACTION_PHRASE = 'span,div,time,strong,b,em,i,button,a';

function hasOnlyInlineDesc(node: Element, depth = 0): boolean {
  if (depth > 3) return false;
  for (const c of Array.from(node.children)) {
    if (isDecor(c)) continue;
    if (c.matches(EXCLUDED) || !c.matches(INLINE_PHRASE)) return false;
    if (c.childElementCount && !hasOnlyInlineDesc(c, depth + 1)) return false;
  }
  return true;
}

function collectActionRest(root: Element, skip: Element): Element[] {
  const out: Element[] = [];
  const walk = (node: Element, depth: number): void => {
    if (depth > 4 || out.length > 8) return;
    for (const c of Array.from(node.children)) {
      if (c === skip || isDecor(c) || c.matches(ACTION_BLOCKED) || !c.matches(ACTION_PHRASE)) continue;
      if (!c.childElementCount) {
        if ((c.textContent || '').trim()) out.push(c);
        continue;
      }
      if (hasDirectText(c)) {
        if (hasOnlyInlineDesc(c)) out.push(c);
        continue;
      }
      walk(c, depth + 1);
    }
  };
  walk(root, 0);
  return out;
}

function collectLeaves(root: Element): { leaves: Element[]; clean: boolean } {
  const leaves: Element[] = [];
  let clean = true;
  const walk = (node: Element, depth: number): void => {
    if (depth > 3 || leaves.length > 8) { clean = false; return; }
    for (const c of Array.from(node.children)) {
      if (isDecor(c)) continue;
      if (c.matches(EXCLUDED)) { clean = false; continue; }
      if (!c.matches(INLINE_PHRASE)) { clean = false; continue; }
      if (!c.childElementCount) {
        if ((c.textContent || '').trim()) leaves.push(c);
        continue;
      }
      if (hasDirectText(c)) {
        if (hasOnlyInlineDesc(c)) leaves.push(c);
        else clean = false;
        continue;
      }
      walk(c, depth + 1);
    }
  };
  walk(root, 0);
  return { leaves, clean: clean && leaves.length <= 8 };
}

// Keep each accent on the smallest label. A compound activity row can
// contain ordinary filenames, a command, numeric progress or a disclosure icon.
function reconcile(root: Element, viewRoot?: Element): void {
  const keep = new Set<Element>();
  const echoes = viewRoot ? (focusEchoes.get(viewRoot) ?? new Set<string>()) : null;
  if (viewRoot && echoes && !focusEchoes.has(viewRoot)) focusEchoes.set(viewRoot, echoes);
  const rememberEcho = (caption: string) => {
    if (!echoes || !caption) return;
    if (echoes.size >= 48) { const oldest = echoes.values().next().value; if (oldest !== undefined) echoes.delete(oldest); }
    echoes.add(caption);
  };
  const mark = (el: Element) => {
    keep.add(el);
    if (!el.hasAttribute(ATTR)) el.setAttribute(ATTR, '1');
  };
  const check = (el: Element) => {
    if (el.childElementCount > 8 || el.closest(EXCLUDED)) return;
    const text = el.textContent?.trim();
    if (!text || text.length > 200) return;
    const plan = el.closest(PLAN);
    const current = plan && el.closest(CURRENT);
    if (plan && (!current || current === plan || !plan.contains(current))) return;
    const directText = hasDirectText(el);
    const { leaves: parts, clean: plain } = collectLeaves(el);
    const norm = text.replace(/\s+/g, ' ').replace(/\s*[⌄›>▾▼]+$/, '').trim();
    const cleanText = !PROSE_PUNCT.test(norm);
    // React splits a phrase, its elapsed time and the step count into separate
    // nodes. Only mark leaves when the phrase is complete and has no code.
    if (plain && cleanText && (isStatus(norm) || (parts.length <= 1 && INLINE_FOCUS.test(norm)) ||
      (parts.length > 1 && isStatus(parts.map(c => c.textContent?.trim()).join(' '))))) {
      if (parts.length <= 1 && INLINE_FOCUS.test(norm)) {
        rememberEcho(norm.replace(/\s*·?\s*(?:\d{1,4}\s*[hms]\s*){1,3}$/i, '').trim());
      }
      if (parts.length && !directText) parts.forEach(mark);
      else mark(el);
      return;
    }
    if (plain && cleanText && parts.length <= 1 && el.matches('button,summary,.cursor-pointer,[role="button"],[aria-expanded],div:has(>svg):has(>span),div:has(>span>svg),div:has(>div>svg)') && SUMMARY_BTN.test(norm)) {
      if (parts.length && !directText) mark(parts[0]!);
      else mark(el);
      return;
    }
    const isMcpPair = parts.length === 2
      && (/[·•:]/.test(norm) || /[_/-]/.test(parts[1]!.textContent?.trim() || ''))
      && /^(?:@[a-z0-9_-]+\/)?[a-z][a-z0-9_./-]{1,48}$/.test(parts[0]!.textContent?.trim() || '')
      && /[_/-]/.test(parts[0]!.textContent?.trim() || '')
      && /^[a-z][a-z0-9_.-]{1,64}$/.test(parts[1]!.textContent?.trim() || '');
    if (plain && cleanText && el.matches('button,summary,.cursor-pointer,[role="button"],[aria-expanded],div:has(>svg):has(>span),div:has(>span>svg),div:has(>div>svg)') && (MCP_CALL.test(norm) || isMcpPair)) {
      if (parts.length && !directText) parts.forEach(mark);
      else mark(el);
      return;
    }
    if (plain && cleanText && parts.length <= 1 && (LIVE_FOCUS_VERB.test(norm) || (echoes?.has(norm) ?? false))) {
      if (parts.length && !directText) mark(parts[0]!);
      else mark(el);
      return;
    }
    if (current && plain) {
      if (parts.length === 2 && CLOCK.test(parts[1]?.textContent?.trim() || '')) { mark(parts[0]!); return; }
      if (norm.length <= 80 && !norm.includes('\n') && cleanText) {
        if (parts.length && !directText) parts.forEach(mark);
        else mark(el);
        return;
      }
    }
    if (!parts.length) return;
    const lastText = parts[parts.length - 1]?.textContent?.trim() || '';
    // A live focus caption may be wrapped in flex containers or split as [verb, caption, clock].
    if (plain && !directText && parts.length >= 2 && CLOCK.test(lastText)) {
      const capParts = parts.slice(0, -1);
      const capText = capParts.map(c => c.textContent?.trim() || '').join(' ').replace(/\s+/g, ' ').trim();
      if (!PROSE_PUNCT.test(capText) && FOCUS_TEXT.test(capText)) {
        rememberEcho(capText);
        if (capParts.length === 1) mark(capParts[0]!);
        else if (ACTION.test(capParts[0]!.textContent?.trim() || '')) {
          mark(capParts[0]!);
          for (const rest of capParts.slice(1)) {
            const rt = rest.textContent?.trim() || '';
            if (rt && !DIFF_STAT.test(rt)) mark(rest);
          }
        } else {
          capParts.forEach(mark);
        }
        return;
      }
    }
    const first = parts[0]!;
    const firstText = first.textContent?.trim() || '';
    // Unify expanded activity rows (e.g. Ran ..., Analyzed file #L1-32, Edited file) into cursive
    // while keeping inline <code>, font-mono, diff +/- counters, and elapsed clocks crisp and upright.
    if (ACTION.test(firstText)) {
      if (text !== firstText && !first.childElementCount && !first.closest(EXCLUDED)) {
        const hasAux = parts.slice(1).some(p => {
          const t = p.textContent?.trim() || '';
          return CLOCK.test(t) || DIFF_STAT.test(t);
        });
        if (plain && cleanText && directText && !hasAux) {
          mark(el);
        } else {
          mark(first);
          for (const rest of collectActionRest(el, first)) {
            const rt = rest.textContent?.trim() || '';
            if (rt && !CLOCK.test(rt) && !DIFF_STAT.test(rt) && !PROSE_PUNCT.test(rt) && !rest.closest(ACTION_BLOCKED)) mark(rest);
          }
        }
      }
      return;
    }
    for (const part of parts) {
      const label = part.textContent?.trim() || '';
      if (isStatus(label)) check(part);
      else if (!part.childElementCount && !part.closest(EXCLUDED) && /^(?:finished|completed|已完成)$/i.test(label)) mark(part);
    }
  };
  if (root.matches(CONTROL)) check(root);
  for (const el of root.querySelectorAll(CONTROL)) check(el);
  if (root.hasAttribute(ATTR) && !keep.has(root)) root.removeAttribute(ATTR);
  for (const el of root.querySelectorAll(MARKED)) if (!keep.has(el)) el.removeAttribute(ATTR);
}

const disabled = new WeakSet<Document>();
const active = new WeakMap<Document, { view: Element; observer: MutationObserver | null; cancelRaf?: () => void }>();

export function syncThoughtCursiveMarkers(doc: Document, enabled: boolean, targetView?: Element | null): void {
  if (!enabled) {
    if (!disabled.has(doc)) clearThoughtCursiveMarkers(doc);
    disabled.add(doc);
    return;
  }
  disabled.delete(doc);
  const previous = active.get(doc);
  const view = targetView ?? doc.querySelector?.('[data-testid="conversation-view"]') ?? null;
  if (previous?.observer && previous.view === view) return;
  if (previous && previous.view !== view) clearThoughtCursiveMarkers(doc);
  if (!view?.querySelectorAll) return;
  reconcile(view, view);
  if (typeof MutationObserver === 'undefined') { active.set(doc, { view, observer: null }); return; }

  const findOuterControl = (el: Element): Element | null => {
    let best: Element | null = null;
    for (let cur: Element | null = el; cur && cur !== view; cur = cur.parentElement) {
      if (cur.matches(PLAN) || cur.childElementCount > 8) break;
      if (cur.matches(CONTROL)) best = cur;
    }
    return best;
  };

  let pendingRoots = new Set<Element>();
  let rafId = 0;
  const flushRoots = () => {
    rafId = 0;
    if (active.get(doc)?.observer !== observer || pendingRoots.size === 0) { pendingRoots.clear(); return; }
    const roots = pendingRoots;
    pendingRoots = new Set<Element>();
    const deduped = roots.has(view)
      ? [view]
      : roots.size > 1
        ? Array.from(roots).filter(r => {
            for (let p = r.parentElement; p && p !== view; p = p.parentElement) if (roots.has(p)) return false;
            return true;
          })
        : roots;
    for (const root of deduped) if (view.contains(root)) reconcile(root, view);
  };

  // Telemetry and sidebar updates must not rescan the entire transcript. A reused
  // control can change just its text node, without adding or removing any elements.
  const observer = new MutationObserver(records => {
    if (active.get(doc)?.observer !== observer || pendingRoots.has(view)) return;
    for (const r of records) {
      const target = r.target.nodeType === 1 ? r.target as Element : r.target.parentElement;
      if (!target || !view.contains(target)) continue;
      if (r.attributeName === 'class' && !/cursor-pointer|text-muted-foreground|italic|font-mono|markdown-body|prose|bg-sidebar|surface-composer-card/.test(
        (r.oldValue || '') + ' ' + (target.getAttribute('class') || ''))) continue;
      if (r.attributeName === 'style' && !/italic/i.test(
        (r.oldValue || '') + ' ' + (target.getAttribute('style') || ''))) continue;
      const exclClassFlip = r.attributeName === 'class'
        && /font-mono|markdown-body|prose|bg-sidebar|surface-composer-card/.test((r.oldValue || '') + ' ' + (target.getAttribute('class') || ''));
      const scopeChanged = exclClassFlip || r.attributeName === 'data-testid' || r.attributeName === 'data-language' || r.attributeName === 'contenteditable';
      if (!scopeChanged && !target.hasAttribute(ATTR) && target.closest(EXCLUDED)) continue;
      const control = findOuterControl(target);
      if (control && control !== view && view.contains(control)) pendingRoots.add(control);
      else if (r.type === 'attributes' || (r.type === 'characterData' && target !== view && target.childElementCount <= 8) || target.hasAttribute(ATTR) || ((r.removedNodes?.length ?? 0) > 0 && target.querySelector?.(MARKED))) pendingRoots.add(target);
      else for (const node of r.addedNodes) {
        if (node.nodeType === 1 && !(node as Element).matches(EXCLUDED)) pendingRoots.add(node as Element);
      }
      if (pendingRoots.size > 64) { pendingRoots.clear(); pendingRoots.add(view); break; }
    }
    if (pendingRoots.size === 0) return;
    if (typeof requestAnimationFrame === 'function') {
      if (!rafId) rafId = requestAnimationFrame(flushRoots);
    } else {
      flushRoots();
    }
  });
  observer.observe(view, { subtree: true, childList: true, characterData: true, attributeOldValue: true, attributeFilter: ['class', 'style', 'aria-current', 'data-status', 'role', 'aria-live', 'aria-expanded', 'data-testid', 'data-language', 'contenteditable'] });
  active.set(doc, {
    view,
    observer,
    cancelRaf: () => {
      if (rafId && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId);
      rafId = 0;
      pendingRoots.clear();
    },
  });
}

export function clearThoughtCursiveMarkers(doc: Document): void {
  const previous = active.get(doc);
  previous?.cancelRaf?.();
  previous?.observer?.disconnect();
  active.delete(doc);
  const root = previous?.view ?? doc;
  if (previous?.view) focusEchoes.delete(previous.view);
  if (root.querySelectorAll) for (const el of root.querySelectorAll(MARKED)) el.removeAttribute(ATTR);
}
