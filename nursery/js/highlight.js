/* Nursery: the `$` helper and the syntax highlighter behind the editors. */
"use strict";
const $ = (s, root=document) => root.querySelector(s);

function escapeCodeHtml(value) {
  return value.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
}
function tokenSpan(type, value) {
  return '<span class="tok-' + type + '">' + escapeCodeHtml(value) + '</span>';
}
function highlightSource(editor) {
  const layer = $("#" + editor.id + "-highlight");
  if (!layer) return;
  const code = layer.querySelector("code");
  const source = editor.value;
  const language = (editor.id === "js-editor" || editor.id === "actions-editor" || editor.id === "tests-editor") ? "js" : editor.id === "css-editor" ? "css" : editor.id === "readme-editor" ? "text" : "json";
  let pattern;
  if (language === "text") {
    code.textContent=source;
    syncHighlightScroll(editor);
    return;
  } else if (language === "js") {
    pattern = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|(\b(?:const|let|var|function|return|if|else|for|while|do|switch|case|break|continue|new|class|extends|this|typeof|instanceof|in|of|try|catch|finally|throw|async|await|import|export|default|from|true|false|null|undefined)\b)|(\b(?:0[xX][\da-fA-F]+|0[bB][01]+|0[oO][0-7]+|\d+(?:\.\d+)?(?:e[+-]?\d+)?)\b)|([A-Za-z_$][\w$]*)|([=+\-*\/%!?<>|&~^]+)|([{}()[\].,;:?])/g;
  } else if (language === "css") {
    pattern = /(\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(@[A-Za-z_-][\w-]*)|(!important\b)|(#[\da-fA-F]{3,8}\b)|([+-]?(?:\d*\.)?\d+(?:%|[a-zA-Z]+)?)|([A-Za-z_-][\w-]*)|([{}()[\]:;,>+~])/g;
  } else {
    pattern = /("(?:\\.|[^"\\])*")|(-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b)|(\btrue\b|\bfalse\b|\bnull\b)|([{}[\],:])/g;
  }
  let output = "", last = 0, match;
  while ((match = pattern.exec(source)) !== null) {
    output += escapeCodeHtml(source.slice(last, match.index));
    const value = match[0];
    let type = "";
    if (language === "js") {
      if (match[1]) type = "comment";
      else if (match[2]) type = "string";
      else if (match[3]) type = /^(true|false|null|undefined)$/.test(value) ? "literal" : "keyword";
      else if (match[4]) type = "number";
      else if (match[5]) {
        const rest = source.slice(pattern.lastIndex);
        type = /^\s*\(/.test(rest) ? "function" : "property";
      } else if (match[6]) type = "operator";
      else if (match[7]) type = "punctuation";
    } else if (language === "css") {
      if (match[1]) type = "comment";
      else if (match[2]) type = "string";
      else if (match[3] || match[4]) type = "keyword";
      else if (match[5] || match[6]) type = "number";
      else if (match[7]) {
        const before = source.slice(0, match.index);
        type = /(?:^|[;{}])\s*$/.test(before) ? "property" : "literal";
      } else if (match[8]) type = "punctuation";
    } else {
      if (match[1]) {
        const rest = source.slice(pattern.lastIndex);
        type = /^\s*:/.test(rest) ? "property" : "string";
      } else if (match[2]) type = "number";
      else if (match[3]) type = "literal";
      else if (match[4]) type = "punctuation";
    }
    output += type ? tokenSpan(type, value) : escapeCodeHtml(value);
    last = pattern.lastIndex;
  }
  output += escapeCodeHtml(source.slice(last));
  code.innerHTML = output || " ";
  syncHighlightScroll(editor);
}
function syncHighlightScroll(editor) {
  const layer = $("#" + editor.id + "-highlight");
  if (!layer) return;
  layer.scrollTop = editor.scrollTop;
  layer.scrollLeft = editor.scrollLeft;
}
