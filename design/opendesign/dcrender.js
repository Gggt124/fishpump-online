// Mini stand-in for the canvas DC runtime: renders {{holes}}, <sc-for>, <sc-if>, onClick from a board's DCLogic. For local screenshots only.
(function(){
  const get = (o, p) => p.split('.').reduce((a, k) => a == null ? undefined : a[k], o);
  const ev = (expr, scope) => { expr = expr.trim(); let neg = false; if (expr[0] === '!') { neg = true; expr = expr.slice(1).trim(); }
    let v = expr === 'true' ? true : expr === 'false' ? false : /^-?\d+(\.\d+)?$/.test(expr) ? +expr : /^'.*'$/.test(expr) ? expr.slice(1,-1) : get(scope, expr);
    return neg ? !v : v; };
  const ONLY = /^\s*\{\{([^}]+)\}\}\s*$/;
  const interp = (s, scope) => s.replace(/\{\{([^}]+)\}\}/g, (_, e) => { const v = ev(e, scope); return v == null ? '' : String(v); });
  function renderInto(parent, nodes, scope) {
    for (const n of nodes) {
      if (n.nodeType === 3) { parent.appendChild(document.createTextNode(interp(n.nodeValue, scope))); continue; }
      if (n.nodeType !== 1) continue;
      const tag = n.localName;
      if (tag === 'sc-for') { const m = (n.getAttribute('list') || '').match(ONLY); const list = m ? ev(m[1], scope) : null; const as = n.getAttribute('as');
        (Array.isArray(list) ? list : []).forEach((it, i) => renderInto(parent, n.childNodes, Object.assign(Object.create(scope), { [as]: it, $index: i }))); continue; }
      if (tag === 'sc-if') { const m = (n.getAttribute('value') || '').match(ONLY); if (m && ev(m[1], scope)) renderInto(parent, n.childNodes, scope); continue; }
      const el = n.cloneNode(false);
      for (const a of [...el.attributes]) {
        if (!a.value.includes('{{')) continue;
        const m = a.value.match(ONLY);
        if (/^on[A-Z]/.test(a.name) || /^on/.test(a.name) && m && typeof ev(m[1], scope) === 'function') { const f = m && ev(m[1], scope); el.removeAttribute(a.name); if (typeof f === 'function') el.addEventListener(a.name.slice(2).toLowerCase(), f); continue; }
        if (m) { const v = ev(m[1], scope); if (v === false || v == null) el.removeAttribute(a.name); else el.setAttribute(a.name, v === true ? '' : String(v)); }
        else el.setAttribute(a.name, interp(a.value, scope));
      }
      const src = tag === 'template' ? n.content : n;
      renderInto(el, src.childNodes, scope);
      parent.appendChild(el);
    }
  }
  window.DCLogic = class { constructor(p) { this.props = p; this.state = {}; } setState(o) { this.state = Object.assign({}, this.state, typeof o === 'function' ? o(this.state) : o); window.__dcRender && window.__dcRender(); } };
  window.__dcMount = function (tplHtml, Component, props) {
    const t = document.createElement('template'); t.innerHTML = tplHtml;
    const c = new Component(props); window.__c = c;
    const root = document.getElementById('root');
    window.__dcRender = () => { const keep = [...root.querySelectorAll('.scroll')].map(e => e.scrollTop); root.innerHTML = ''; renderInto(root, t.content.childNodes, c.renderVals()); [...root.querySelectorAll('.scroll')].forEach((e, i) => { if (keep[i]) e.scrollTop = keep[i]; }); };
    window.__dcRender();
  };
})();
