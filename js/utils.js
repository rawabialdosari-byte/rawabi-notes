/* ============================================================================
 * Rawabi Notes — shared UI utilities (RawabiUtil)
 * ----------------------------------------------------------------------------
 * - esc(s)            HTML-escape any user-provided string before templating.
 * - sanitizeHtml(h)   Allow-list sanitizer for rich note content.
 * - markdown(md)      Small, safe Markdown → HTML renderer for AI output.
 * - htmlToText(h)     Plain-text version of rich content.
 * - copyText(s)       Clipboard copy with a fallback.
 * ========================================================================== */
(function (global) {
  'use strict';

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ------------------------------ sanitizer ------------------------------ */
  const ALLOWED = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'S', 'A', 'P', 'BR', 'DIV', 'SPAN', 'UL', 'OL', 'LI',
    'PRE', 'CODE', 'BLOCKQUOTE', 'H1', 'H2', 'H3', 'H4', 'HR', 'INPUT']);
  const DROP_WITH_CONTENT = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'TEMPLATE', 'NOSCRIPT', 'SVG', 'MATH', 'TITLE', 'META', 'LINK']);

  function cleanNode(node) {
    [...node.childNodes].forEach((child) => {
      if (child.nodeType === 3) return;            // text
      if (child.nodeType !== 1) { child.remove(); return; }
      const tag = child.tagName.toUpperCase();
      if (DROP_WITH_CONTENT.has(tag)) { child.remove(); return; }
      cleanNode(child);
      if (!ALLOWED.has(tag)) { child.replaceWith(...child.childNodes); return; }
      [...child.attributes].forEach((a) => {
        const name = a.name.toLowerCase();
        if (tag === 'A' && name === 'href' && /^(https?:|mailto:)/i.test(a.value.trim())) return;
        if (tag === 'INPUT' && (name === 'type' || name === 'checked' || name === 'disabled')) return;
        child.removeAttribute(a.name);
      });
      if (tag === 'A') { child.setAttribute('target', '_blank'); child.setAttribute('rel', 'noopener noreferrer'); }
      if (tag === 'INPUT') {
        if ((child.getAttribute('type') || '').toLowerCase() !== 'checkbox') { child.remove(); return; }
        child.setAttribute('disabled', '');
      }
    });
  }

  function sanitizeHtml(html) {
    const doc = new DOMParser().parseFromString('<body>' + String(html || '') + '</body>', 'text/html');
    cleanNode(doc.body);
    return doc.body.innerHTML;
  }

  function htmlToText(html) {
    const div = document.createElement('div');
    div.innerHTML = sanitizeHtml(html);
    div.querySelectorAll('br').forEach((b) => b.replaceWith('\n'));
    div.querySelectorAll('p,div,li,h1,h2,h3,h4,pre,blockquote').forEach((b) => b.append('\n'));
    return div.textContent.replace(/\n{3,}/g, '\n\n').trim();
  }

  /* ------------------------------ markdown ------------------------------- */
  function inline(s) {
    // s is already HTML-escaped.
    return s
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/__([^_]+)__/g, '<strong>$1</strong>')
      .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  }

  function markdown(md) {
    const lines = String(md || '').replace(/\r\n?/g, '\n').split('\n');
    const out = [];
    let list = null, para = [], code = null;
    const flushPara = () => { if (para.length) { out.push('<p>' + para.map(inline).join('<br>') + '</p>'); para = []; } };
    const closeList = () => { if (list) { out.push('</' + list + '>'); list = null; } };

    for (const raw of lines) {
      if (code !== null) {
        if (/^\s*```/.test(raw)) { out.push('<pre><code>' + code.join('\n') + '</code></pre>'); code = null; }
        else code.push(esc(raw));
        continue;
      }
      if (/^\s*```/.test(raw)) { flushPara(); closeList(); code = []; continue; }
      const line = esc(raw);
      let m;
      if (!raw.trim()) { flushPara(); closeList(); continue; }
      if ((m = raw.match(/^(#{1,4})\s+(.*)$/))) {
        flushPara(); closeList();
        const lvl = Math.min(4, m[1].length + 1);
        out.push(`<h${lvl}>` + inline(esc(m[2])) + `</h${lvl}>`);
        continue;
      }
      if (/^\s*([-*_])\s*\1\s*\1\s*$/.test(raw)) { flushPara(); closeList(); out.push('<hr>'); continue; }
      if ((m = raw.match(/^\s*[-*+]\s+\[( |x|X)\]\s+(.*)$/))) {
        flushPara();
        if (list !== 'ul') { closeList(); out.push('<ul class="rw-checklist">'); list = 'ul'; }
        out.push('<li><input type="checkbox" disabled' + (m[1].trim() ? ' checked' : '') + '> ' + inline(esc(m[2])) + '</li>');
        continue;
      }
      if ((m = raw.match(/^\s*[-*+]\s+(.*)$/))) {
        flushPara();
        if (list !== 'ul') { closeList(); out.push('<ul>'); list = 'ul'; }
        out.push('<li>' + inline(esc(m[1])) + '</li>');
        continue;
      }
      if ((m = raw.match(/^\s*\d+[.)]\s+(.*)$/))) {
        flushPara();
        if (list !== 'ol') { closeList(); out.push('<ol>'); list = 'ol'; }
        out.push('<li>' + inline(esc(m[1])) + '</li>');
        continue;
      }
      if ((m = raw.match(/^\s*>\s?(.*)$/))) { flushPara(); closeList(); out.push('<blockquote>' + inline(esc(m[1])) + '</blockquote>'); continue; }
      closeList();
      para.push(line);
    }
    if (code !== null) out.push('<pre><code>' + code.join('\n') + '</code></pre>');
    flushPara(); closeList();
    return out.join('');
  }

  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; }
    catch (_) {
      const ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      let ok = false; try { ok = document.execCommand('copy'); } catch (_) {}
      ta.remove();
      return ok;
    }
  }

  global.RawabiUtil = { esc, sanitizeHtml, htmlToText, markdown, copyText };
})(window);
