import { build } from 'esbuild';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { makeTempDir, rmTempDir, ROOT } from './_helpers.mjs';

// Bundle the renderer and components together so they share Preact's hooks runtime.
export async function loadStudio() {
  const dir = makeTempDir('oasis-render-');
  const outfile = path.join(dir, 'render.mjs');
  try {
    await build({
      stdin: { resolveDir: ROOT, contents: [
        "export { h, render } from 'preact';",
        "export * from './packages/studio-ui/src/index.ts';",
        "export * from './packages/studio-ui/src/navigation.ts';",
        "export { studioRecap } from './packages/studio-ui/src/components/recap.ts';",
        "export { presetPatch } from './packages/studio-ui/src/components/AtelierTab.tsx';",
        "export { DesktopPetCard } from './packages/studio-ui/src/components/DesktopPetCard.tsx';",
        "export { StudioTransportContext } from './packages/studio-ui/src/studio-context.ts';",
        "export { createOasisI18n, SUPPORTED_LOCALES } from '@agy-oasis/i18n';",
      ].join('\n') },
      bundle: true, platform: 'browser', format: 'esm', outfile, tsconfig: path.join(ROOT, 'tsconfig.base.json'),
    });
    return await import(pathToFileURL(outfile).href);
  } finally {
    rmTempDir(dir);
  }
}

// Only DOM operations used by Preact and these interactions. No CSS/layout simulation.
export class TestElement {
  constructor(tag, text) {
    this.nodeType = text === undefined ? 1 : 3;
    this.tagName = this.localName = tag;
    this.data = text;
    this.value = '';
    this.childNodes = [];
    this.attributes = new Map();
    const styleProps = new Map();
    this.style = {
      setProperty(k, v) { styleProps.set(k, String(v)); },
      removeProperty(k) { styleProps.delete(k); },
      getPropertyValue(k) { return styleProps.get(k) ?? ''; },
    };
    this.listeners = new Map();
    this.onkeydown = this.onclick = this.oninput = this.onchange = this.onblur = null;
    this.onfocus = this.onmouseenter = this.onmouseleave = this.onpointerenter = this.onpointerleave = null;
  }
  get firstChild() { return this.childNodes[0] ?? null; }
  get nextSibling() {
    const nodes = this.parentNode?.childNodes;
    return nodes?.[nodes.indexOf(this) + 1] ?? null;
  }
  get textContent() { return this.data ?? this.childNodes.map((el) => el.textContent).join(''); }
  get valueAsNumber() { return Number(this.value); }
  insertBefore(node, ref) {
    node.parentNode?.removeChild(node);
    node.parentNode = this;
    const i = this.childNodes.indexOf(ref);
    this.childNodes.splice(i === -1 ? this.childNodes.length : i, 0, node);
    return node;
  }
  appendChild(node) { return this.insertBefore(node, null); }
  removeChild(node) {
    this.childNodes.splice(this.childNodes.indexOf(node), 1);
    node.parentNode = null;
    return node;
  }
  remove() { this.parentNode?.removeChild(this); }
  click() {}
  setAttribute(key, value) { this.attributes.set(key, String(value)); }
  getAttribute(key) { return this.attributes.get(key) ?? null; }
  removeAttribute(key) { this.attributes.delete(key); }
  addEventListener(key, fn) { this.listeners.set(key, fn); }
  removeEventListener(key) { this.listeners.delete(key); }
  getContext() { return null; }
  getBoundingClientRect() { return { width: 0, height: 0 }; }
  all(match) {
    return this.childNodes.flatMap((node) => match(node) ? [node, ...node.all(match)] : node.all(match));
  }
  by(key, value) { return this.all((node) => node.getAttribute(key) === value)[0]; }
  async fire(type, props) {
    const handler = this.listeners.get(type);
    if (!handler) throw new Error(this.tagName + ' missing ' + type);
    handler.call(this, { type, target: this, currentTarget: this, preventDefault() {}, stopPropagation() {}, ...props });
    await new Promise(setImmediate);
  }
}

export function installDocument() {
  const original = globalThis.document;
  globalThis.document = {
    body: new TestElement('body'),
    createElement: (tag) => new TestElement(tag),
    createElementNS: (_, tag) => new TestElement(tag),
    createTextNode: (text) => new TestElement('#text', String(text)),
    addEventListener() {}, removeEventListener() {},
  };
  return () => {
    if (original === undefined) delete globalThis.document;
    else globalThis.document = original;
  };
}
