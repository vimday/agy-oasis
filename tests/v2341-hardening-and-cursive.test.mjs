import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadWorkspaceModule } from './_helpers.mjs';

const ROOT = process.cwd();

const [
  protocol,
  themeEngine,
  thoughtCursive,
  petCatalog,
  petQuipBank,
  petChimeFoley,
  petMindHelpers,
  sensory,
  stageAnchors,
  studioQuips,
  studioMicro,
  stageWalk,
  petStageStyles,
] = await Promise.all([
  loadWorkspaceModule('protocol'),
  loadWorkspaceModule('theme-engine'),
  loadWorkspaceModule('stage-ui', 'modules/thought-cursive'),
  loadWorkspaceModule('daemon', 'pet-catalog'),
  loadWorkspaceModule('daemon', 'pet-quip-bank'),
  loadWorkspaceModule('daemon', 'pet-chime-foley'),
  loadWorkspaceModule('daemon', 'pet-mind-helpers'),
  loadWorkspaceModule('sensory-engine'),
  loadWorkspaceModule('sensory-engine', 'living-stage-anchors'),
  loadWorkspaceModule('studio-ui', 'components/pet-quips-studio'),
  loadWorkspaceModule('studio-ui', 'components/pet-quips-micro-studio'),
  loadWorkspaceModule('studio-ui', 'components/pet-stage-walk'),
  loadWorkspaceModule('studio-ui', 'styles-pet-stage'),
]);

const AI_IDS = ['claude', 'gemini', 'chatgpt', 'grok'];

function createMiniDom() {
  class El {
    constructor(tag, attrs = {}, text = '') {
      this.nodeType = 1;
      this.tagName = tag.toUpperCase();
      this.attrs = new Map(Object.entries(attrs));
      this.children = [];
      this.childNodes = [];
      this.parentElement = null;
      if (text) this.appendText(text);
    }
    get childElementCount() { return this.children.length; }
    get textContent() { return this.childNodes.map((n) => n.textContent || '').join(''); }
    set textContent(v) { this.children = []; this.childNodes = v ? [{ nodeType: 3, textContent: String(v), parentElement: this }] : []; }
    appendText(t) { const n = { nodeType: 3, textContent: String(t), parentElement: this }; this.childNodes.push(n); return n; }
    appendChild(c) { c.parentElement = this; this.children.push(c); this.childNodes.push(c); return c; }
    removeChild(c) { this.children = this.children.filter((x) => x !== c); this.childNodes = this.childNodes.filter((x) => x !== c); c.parentElement = null; }
    contains(n) { for (let c = n; c; c = c.parentElement) if (c === this) return true; return false; }
    getAttribute(k) { return this.attrs.get(k) ?? null; }
    hasAttribute(k) { return this.attrs.has(k); }
    setAttribute(k, v) { this.attrs.set(k, String(v)); }
    removeAttribute(k) { this.attrs.delete(k); }
    matches(sel) {
      return sel.split(',').some((s) => {
        const t = s.trim();
        if (t === 'div:has(>svg):has(>span)') return this.tagName === 'DIV' && this.children.some((c) => c.tagName === 'SVG') && this.children.some((c) => c.tagName === 'SPAN');
        if (t === 'div:has(>span>svg)') return this.tagName === 'DIV' && this.children.some((c) => c.tagName === 'SPAN' && c.children.some((g) => g.tagName === 'SVG'));
        if (t === 'div:has(>div>svg)') return this.tagName === 'DIV' && this.children.some((c) => c.tagName === 'DIV' && c.children.some((g) => g.tagName === 'SVG'));
        const m = /^\[([a-z0-9-]+)="([^"]+)"\]$/i.exec(t);
        if (m) return this.getAttribute(m[1]) === m[2];
        const sub = /^\[([a-z0-9-]+)\*="([^"]+)"\]$/i.exec(t);
        if (sub) return (this.getAttribute(sub[1]) || '').includes(sub[2]);
        const am = /^\[([a-z0-9-]+)\]$/i.exec(t);
        if (am) return this.hasAttribute(am[1]);
        if (t.startsWith('.')) return (this.getAttribute('class') || '').split(/\s+/).includes(t.slice(1));
        return this.tagName.toLowerCase() === t.toLowerCase();
      });
    }
    closest(sel) { for (let c = this; c; c = c.parentElement) if (c.matches(sel)) return c; return null; }
    querySelectorAll(sel) {
      const out = [];
      const walk = (n) => { for (const c of n.children) { if (c.matches(sel)) out.push(c); walk(c); } };
      walk(this);
      return out;
    }
    querySelector(sel) { return this.querySelectorAll(sel)[0] ?? null; }
  }
  return El;
}

describe('v2.34.1 Cursive Ligature Consistency & Full-Stack Engineering Hardening', () => {
  it('unifies cursive activity rows (Message from, Explored, Ran, Analyzed, Edited, MCP) while keeping code, font-mono, and diff counters upright', () => {
    const El = createMiniDom();
    const view = new El('div', { 'data-testid': 'conversation-view' });

    // 1. Mixed text + inline <strong> / <span> subagent type badge inside Message from row
    const msgBtn1 = view.appendChild(new El('button'));
    const msgSpan1 = msgBtn1.appendChild(new El('span', { class: 'text-muted-foreground' }));
    msgSpan1.appendText('Message from TARS Working+Sleep Pair Artist (');
    msgSpan1.appendChild(new El('strong', {}, 'image-generator'));
    msgSpan1.appendText(')');
    msgBtn1.appendChild(new El('svg'));

    const msgBtn2 = view.appendChild(new El('button'));
    msgBtn2.appendText('Message from Rocky Error Paced Artist (');
    msgBtn2.appendChild(new El('span', { class: 'text-foreground' }, 'image-generator'));
    msgBtn2.appendText(')');
    msgBtn2.appendChild(new El('svg'));

    const msgBtn3 = view.appendChild(new El('button'));
    const msgSpan3 = msgBtn3.appendChild(new El('span', {}, 'Message from v2.31.0 Chromium Visual QA Auditor (research)'));
    msgBtn3.appendChild(new El('svg'));

    // 2. Standalone Explored & comma-joined tool summaries
    const ex1 = view.appendChild(new El('button')).appendChild(new El('span', {}, 'Explored'));
    const ex2 = view.appendChild(new El('button')).appendChild(new El('span', {}, 'Explored, ran commands'));
    const ex3 = view.appendChild(new El('button')).appendChild(new El('span', {}, 'Explored files, ran command, edited files'));
    const ex4 = view.appendChild(new El('button')).appendChild(new El('span', {}, 'Ran commands, edited files'));
    const ex5 = view.appendChild(new El('button')).appendChild(new El('span', {}, 'Started 2 subagents'));

    // 3. Selective expanded tool rows: Ran summaries (sibling spans + direct text), Analyzed file chips (<button>/<a>), and MCP calls
    const ranSibBtn = view.appendChild(new El('button'));
    const ranSibVerb = ranSibBtn.appendChild(new El('span', {}, 'Ran'));
    const ranSibDesc = ranSibBtn.appendChild(new El('span', {}, 'fetch and pull agy-oasis v2.34.2'));
    ranSibBtn.appendChild(new El('svg'));

    const ranDirectBtn = view.appendChild(new El('button'));
    const ranDirectVerb = ranDirectBtn.appendChild(new El('span', {}, 'Ran'));
    ranDirectBtn.appendText(' build native binaries, bundle, test, and hygiene check v2.34.2');
    ranDirectBtn.appendChild(new El('svg'));

    const analyzedRow = view.appendChild(new El('div', { class: 'cursor-pointer' }));
    const analyzedVerb = analyzedRow.appendChild(new El('span', {}, 'Analyzed'));
    const analyzedLink = analyzedRow.appendChild(new El('a', { href: 'file:///CHANGELOG.md' }));
    analyzedLink.appendChild(new El('svg'));
    const analyzedFile = analyzedLink.appendChild(new El('span', {}, 'CHANGELOG.md'));
    const analyzedLine = analyzedLink.appendChild(new El('span', {}, '#L1-32'));

    const mcpBtn = view.appendChild(new El('button'));
    const mcpTool = mcpBtn.appendChild(new El('span', {}, 'oasis_status'));
    mcpBtn.appendChild(new El('span', {}, '·'));
    const mcpSrv = mcpBtn.appendChild(new El('span', {}, 'agy-oasis_oasis'));
    mcpBtn.appendChild(new El('svg'));

    const mcpSingle = view.appendChild(new El('button', {}, 'oasis_status· agy-oasis_oasis'));

    const ranCodeBtn = view.appendChild(new El('button'));
    const ranCodeVerb = ranCodeBtn.appendChild(new El('span', {}, 'Ran'));
    const ranCodeArg = ranCodeBtn.appendChild(new El('code', {}, 'npm test'));

    const editDiffRow = view.appendChild(new El('div', { class: 'cursor-pointer' }));
    const editDiffVerb = editDiffRow.appendChild(new El('span', {}, 'Edited'));
    const editDiffFile = editDiffRow.appendChild(new El('span', {}, 'CHANGELOG.md'));
    const editDiffAdd = editDiffRow.appendChild(new El('span', {}, '+18'));
    const editDiffDel = editDiffRow.appendChild(new El('span', {}, '-2'));

    const unicodeDel = editDiffRow.appendChild(new El('span', {}, '−2'));
    const monoSpan = editDiffRow.appendChild(new El('span', { class: 'font-mono' }, 'src/app.ts'));
    const filePair = view.appendChild(new El('button'));
    const fileName = filePair.appendChild(new El('span', {}, 'editor.css'));
    const fileAction = filePair.appendChild(new El('span', {}, 'Open'));
    const naturalActivity = [
      '已运行 3 条命令', 'Reviewing A/B theme comparison', 'Checking CI/CD workflow',
      'Message from PR #42 reviewer (research)',
    ].map(text => view.appendChild(new El('button', {}, text)));

    // 4. Prose single-period & non-gerund false positives must stay upright
    const prosePeriod = view.appendChild(new El('div', { role: 'status' }, 'Checking your settings. Done.'));
    const nonGerund1 = view.appendChild(new El('button', {}, 'Nothing running 5s'));
    const nonGerund2 = view.appendChild(new El('button', {}, 'During build 12s'));

    // 5. Stale mark cleanup when control wrapper loses its <svg>
    const staleWrap = view.appendChild(new El('div'));
    const staleSvg = staleWrap.appendChild(new El('svg'));
    const staleSpan = staleWrap.appendChild(new El('span', {}, 'Explored'));

    const doc = { querySelector: (s) => (s.includes('conversation-view') ? view : null), querySelectorAll: (s) => view.querySelectorAll(s) };
    const origMO = globalThis.MutationObserver;
    let notify;
    globalThis.MutationObserver = class {
      constructor(fn) { notify = fn; }
      observe() {}
      disconnect() {}
    };
    try {
      thoughtCursive.syncThoughtCursiveMarkers(doc, true, view);
      for (const el of [
        msgSpan1, msgBtn2, msgSpan3, ex1, ex2, ex3, ex4, ex5, staleSpan,
        ranSibVerb, ranSibDesc, ranDirectBtn, analyzedVerb, analyzedFile, analyzedLine,
        mcpTool, mcpSrv, mcpSingle, ranCodeVerb, editDiffVerb, editDiffFile, ...naturalActivity,
      ]) {
        assert.equal(el.getAttribute('data-oasis-cursive'), '1', `expected cursive on "${el.textContent}"`);
      }
      for (const el of [
        prosePeriod, nonGerund1, nonGerund2, ranCodeArg, editDiffAdd, editDiffDel, unicodeDel, monoSpan,
        filePair, fileName, fileAction,
      ]) {
        assert.equal(el.getAttribute('data-oasis-cursive'), null, `expected upright on "${el.textContent}"`);
      }

      // Virtualized rows that gain data-language / code scope drop cursive immediately.
      staleSpan.textContent = 'Checking changes';
      notify([{ type: 'characterData', target: staleSpan.childNodes[0], addedNodes: [] }]);
      assert.equal(staleSpan.getAttribute('data-oasis-cursive'), '1');

      staleWrap.setAttribute('data-language', 'ts');
      notify([{ type: 'attributes', target: staleWrap, attributeName: 'data-language', addedNodes: [] }]);
      assert.equal(staleSpan.getAttribute('data-oasis-cursive'), null);
      staleWrap.removeAttribute('data-language');
      notify([{ type: 'attributes', target: staleWrap, attributeName: 'data-language', addedNodes: [] }]);
      assert.equal(staleSpan.getAttribute('data-oasis-cursive'), '1');

      // Removing <svg> demotes div:has(>svg):has(>span) so stale cursive attribute must be cleared
      staleWrap.removeChild(staleSvg);
      notify([{ type: 'childList', target: staleWrap, addedNodes: [], removedNodes: [staleSvg] }]);
      assert.equal(staleSpan.getAttribute('data-oasis-cursive'), null, 'stale mark cleared after svg removal');
      thoughtCursive.clearThoughtCursiveMarkers(doc);
    } finally {
      if (origMO) globalThis.MutationObserver = origMO;
      else delete globalThis.MutationObserver;
    }
  });

  it('hardens typography compiler: inner cursive cascade, composite italic guard, font-synthesis fallback, and standalone editorial headings', () => {
    const css = themeEngine.compileTypographyRules('html[data-oasis-theme="prism"]', {
      monoFontFamily: 'JetBrains Mono, PingFang SC, monospace',
      italicComments: true,
    });
    assert.ok(css.includes('[data-oasis-cursive="1"] :is(span,strong,b,em,i)'), 'emits inner cursive cascade for nested inline badges');
    assert.ok(css.includes(':not([data-language]):not([class*="font-mono"]):not([data-testid*="diff"])'), 'direct mono/diff/language spans are not italicized by inner cascade');
    assert.ok(css.includes(':not(:is(pre,code,kbd,samp,'), 'stale status labels do not re-italicize descendants of inline code');
    const composite = themeEngine.buildGhosttyCompositeFontFace({
      monoFontFamily: 'JetBrains Mono, PingFang SC, monospace',
      italicComments: true,
    });
    assert.ok(!composite.includes('PingFang SC') && composite.includes('JetBrains Mono Italic'), 'does not hijack CJK fallback in monoFontFamily as cursive italic');
    const compositeMaple = themeEngine.buildGhosttyCompositeFontFace({
      monoFontFamily: 'FiraCode Nerd Font Mono, Maple Mono NF CN, monospace',
      italicComments: true,
    });
    assert.ok(compositeMaple.includes('Maple Mono NF CN Italic'), 'still recognizes explicit cursive italic second family in monoFontFamily');
    assert.ok(css.includes(';font-synthesis-style:auto'), 'preserves synthetic oblique comments when italicFontFamily is unset');

    assert.equal(themeEngine.hasCustomTypography({ italicComments: false }), true);
    assert.equal(themeEngine.hasCustomTypography({ editorialHeadings: true }), true);

    const standalone = themeEngine.compileStandaloneTypographyCss({ editorialHeadings: true, italicComments: true });
    assert.ok(standalone.includes('h1,h2,h3') || standalone.includes('h2'), 'standalone typography emits editorial headings CSS');

    const themeCss = themeEngine.compileSeedToCss(themeEngine.getThemePreset('prism').seeds.dark, {
      themeId: 'prism',
      fontFamily: 'IBM Plex Sans',
    }).css;
    assert.ok(themeCss.includes("'IBM Plex Sans'") && themeCss.includes('-apple-system'), 'compileThemeCss builds safe quoted font stack with system fallbacks');
  });

  it('validates bundled companion.json manifests, blocks path traversal, fixes ZH/EN fallback & AI foley/cameo/crown/Studio parity', () => {
    // Protocol schema strictly accepts all 4 bundled companion.json manifests including reading & spontaneous
    for (const id of AI_IDS) {
      const raw = JSON.parse(fs.readFileSync(path.join(ROOT, 'plugin/assets/pet', id, 'companion.json'), 'utf8'));
      const parsed = protocol.OasisPetQuipsSchema.safeParse(raw.quips);
      assert.equal(parsed.success, true, `${id}/companion.json quips pass OasisPetQuipsSchema`);
      assert.ok(parsed.data.reading?.length >= 2 && parsed.data.spontaneous?.length >= 2, `${id} keeps reading & spontaneous quips`);
    }

    // Security & packaged asset root lookup
    petCatalog.clearBundledCompanionCatalogCache();
    assert.equal(petCatalog.loadBundledCompanionManifest('../whale'), null, 'blocks path traversal');
    assert.equal(petCatalog.loadBundledCompanionManifest('not-a-builtin'), null, 'blocks non-builtin lookup');
    petCatalog.registerBundledPetAssetRoot(path.join(ROOT, 'packages/daemon/src'));
    assert.ok(petCatalog.loadBundledCompanionManifest('claude'), 'resolves via registered asset root');

    // Quip language fidelity & category routing (daemon + studio)
    const partialEnOnly = { idle: ['EN idle'], reading: ['EN reading'], spontaneous: ['EN spont'] };
    const enRead = petQuipBank.getPetQuipPool('claude', 'tool_search', false, 75, partialEnOnly);
    const enSpont = petQuipBank.getPetQuipPool('claude', 'spontaneous', false, 75, partialEnOnly);
    const zhFallback = petQuipBank.getPetQuipPool('claude', 'idle', true, 75, partialEnOnly);
    assert.deepEqual(enRead, ['EN reading'], 'tool_search routes to EN reading quips');
    assert.deepEqual(enSpont, ['EN spont'], 'spontaneous routes directly to EN spontaneous quips');
    assert.ok(zhFallback.every((line) => /[\u4e00-\u9fff]/.test(line)), 'ZH mode never leaks EN custom quips');

    const studioZhFallback = studioQuips.pickStudioQuip('claude', 'idle', true, { custom: true, customQuips: partialEnOnly });
    assert.ok(/[\u4e00-\u9fff]/.test(studioZhFallback), 'Studio ZH mode never leaks EN custom quips');

    // Micro-zone click for AI persona uses persona quips, not generic dog DEFAULT_MICRO
    const aiMicro = petQuipBank.getPetQuipPool('claude', 'headPat', false);
    assert.ok(aiMicro.some((line) => /glasses|Clawd|✳/i.test(line)), 'AI persona micro-zone click resolves persona quips');

    // Distinct foley notes, safe undefined cameos, hidden floating crown, varied fallback quips, Studio CSS & walk parity
    const pupFoley = petChimeFoley.buildPetFoleyNotes('pup', 'done', 0.8);
    for (const id of AI_IDS) {
      const foley = petChimeFoley.buildPetFoleyNotes(id, 'done', 0.8);
      assert.notDeepEqual(foley, pupFoley, `${id} has distinct foley signature`);
      assert.equal(petMindHelpers.cameoStyleFor(id), undefined, `${id} does not receive Joi rain cameo`);
      assert.equal(stageAnchors.resolveCrownPose(id, 'hd', 'idle').hidden, true, `${id} hides floating pixel crown`);
      assert.ok(sensory.getVectorCompanionQuipPool(id, 'idle', 'en').length >= 2, `${id} has varied EN fallback quips`);
      assert.ok(sensory.getVectorCompanionQuipPool(id, 'idle', 'zh-CN').length >= 2, `${id} has varied ZH fallback quips`);
      assert.equal(studioMicro.studioRubMaxNy(id), -0.18, `${id} uses anime upper-head rub threshold`);
      const w = stageWalk.createStageWalk(id);
      w.phase = Math.PI / 2;
      w.weight = 1;
      assert.ok(stageWalk.stageHop(w) < -3, `${id} enables front-approach walk hop`);
      assert.ok(petStageStyles.PET_STAGE_STYLES.includes(`[data-character="${id}"]`), `styles-pet-stage sizes ${id}`);
      assert.ok(petStageStyles.PET_STAGE_STYLES.includes(`[data-hop="${id}"]`), `styles-pet-stage hops ${id}`);
    }
    assert.equal(petMindHelpers.cameoStyleFor('custom:demo'), undefined, 'custom pets do not receive Joi rain cameo');
    assert.equal(petMindHelpers.cameoStyleFor('joi'), 'rain', 'Joi keeps rain cameo');
  });

  it('verifies native macOS Swift & daemon startup invariants for AI personas', () => {
    const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.ok(read('packages/daemon/src/sidecar-server.ts').includes('registerBundledPetAssetRoot(baseDir)'), 'daemon registers bundled pet root on startup');

    const modelSwift = read('native/audio-macos/OasisDesktopPetModel.swift');
    for (const id of AI_IDS) assert.ok(modelSwift.includes(`("${id}"`), `macOS context menu includes ${id}`);
    assert.ok(modelSwift.includes('DesktopPetState.isAiPersona(id)'), 'menuSelectCharacter accepts AI personas');
    assert.ok(modelSwift.includes('let isTallAnime = character == "whale" || DesktopPetState.isAiPersona(character)'), 'opticalScale & hitInsetX match tall anime framing');

    const walkSwift = read('native/audio-macos/OasisDesktopPetWalk.swift');
    assert.ok(walkSwift.includes('if let a = anchors') && walkSwift.includes('a?.face'), 'AI gait uses per-portrait shoe channels and face pivots');

    assert.ok(read('native/audio-macos/OasisDesktopPetPresentation.swift').includes('DesktopPetState.isAiPersona(state.character)'), 'AI persona walk forces idle pose for Metal walk profile');
    assert.ok(read('native/audio-macos/OasisDesktopPet.swift').includes('PetArtCache.image(for: state.character, pose: cameo, allowFallback: false) != nil'), 'cameo event guards pose existence');
    assert.ok(read('native/audio-macos/OasisDesktopPetAtlas.swift').includes('case "claude", "gemini", "chatgpt", "grok": return 6'), 'atlas physicsMode aligns with Metal mode 6');
    assert.ok(read('native/audio-macos/OasisDesktopPetInteractions.swift').includes('PetAtlasCache.isCustomCharacter(char) || DesktopPetState.isAiPersona(char)'), 'interactions isolate AI personas from Pup fallbacks');
    assert.ok(read('native/audio-macos/OasisDesktopPetLife.swift').includes('category: "spontaneous"'), 'idle life quips query spontaneous quips for AI personas');
    assert.ok(read('native/audio-macos/OasisDesktopPetSpeech.swift').includes('case "grok":    tempo = 0.91'), 'speech engine calibrates AI persona tempos');
    assert.ok(read('native/audio-macos/OasisDesktopPetRigChoreography.swift').includes('let isAi = DesktopPetState.isAiPersona(ch)'), 'rig choreography drives AI persona dance/greet/idle bones');
    assert.ok(read('native/audio-macos/OasisDesktopPetRenderers.swift').includes('snap.previousCharacter'), 'CoreGraphics AI persona renderer supports morph crossfade');
  });
});
