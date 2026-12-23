(function (AP) {
  // Python source as HTML: comments and strings muted, keywords bold. Used by the build and by the code viewer in the page.
  const RE = /("""[\s\S]*?"""|[rfb]{0,2}"(?:\\.|[^"\\\n])*"|[rfb]{0,2}'(?:\\.|[^'\\\n])*')|(#.*)|\b(def|class|return|for|in|if|elif|else|while|import|from|as|with|lambda|and|or|not|is|None|True|False|assert|try|except|finally|break|continue|raise|yield|pass|super)\b/g;
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  AP.python = (src) => { let out = '', at = 0, m; RE.lastIndex = 0; while ((m = RE.exec(src))) { out += esc(src.slice(at, m.index)) + (m[1] ? '<i>' : m[2] ? '<i>' : '<b>') + esc(m[0]) + (m[3] ? '</b>' : '</i>'); at = m.index + m[0].length; } return out + esc(src.slice(at)); };
})(globalThis.AP = globalThis.AP || {});
