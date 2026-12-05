/* Nursery: the formatters for the HTML, JavaScript, CSS and JSON editors (pure functions). */
"use strict";
function formatHtmlFragment(markup) {
  // Format structural HTML while keeping inline elements and their text
  // together. Template expressions are opaque placeholders during formatting.
  const expressions=[];
  markup=String(markup).replace(/\$\{[\s\S]*?\}/g,function(match){
    const key="___NURSERY_EXPR_"+expressions.length+"___";
    expressions.push(match); return key;
  });
  const tokens=markup.match(/<!--[\s\S]*?-->|<![^>]*>|<\/?[A-Za-z][^>]*>|[^<]+|</g)||[];
  const voids=new Set(["area","base","br","col","embed","hr","img","input","link","meta","param","source","track","wbr"]);
  const inline=new Set(["a","abbr","b","bdi","bdo","br","button","cite","code","data","em","i","img","input","kbd","label","mark","q","s","samp","small","span","strong","sub","sup","time","u","var"]);
  const raw=new Set(["pre","textarea","script","style"]);
  let out="", depth=0, lineStart=true, rawTag=null;
  const stack=[];
  function indent(){if(lineStart){out+="  ".repeat(Math.max(0,depth));lineStart=false;}}
  function newline(){
    out=out.replace(/[ \t]+$/,"");
    if(out && !out.endsWith("\n"))out+="\n";
    lineStart=true;
  }
  function appendText(value){
    const text=value.replace(/\s+/g," ");
    if(!text.trim())return;
    indent();
    if(out && !/[ \n]$/.test(out))out+=" ";
    out+=text.trim();
  }
  for(const token of tokens){
    const close=/^<\/([\w:-]+)/.exec(token);
    const open=/^<([\w:-]+)/.exec(token);
    if(rawTag){
      out+=token;
      if(close && close[1].toLowerCase()===rawTag){rawTag=null;depth=Math.max(0,depth-1);newline();}
      continue;
    }
    if(close){
      const tag=close[1].toLowerCase();
      if(inline.has(tag)){indent();out+=token;continue;}
      newline();
      while(stack.length){
        const popped=stack.pop(); depth=Math.max(0,depth-1);
        if(popped===tag)break;
      }
      indent();out+=token;newline();continue;
    }
    if(open){
      const tag=open[1].toLowerCase(), self=/\/>$/.test(token)||voids.has(tag);
      if(inline.has(tag)){indent();out+=token;}
      else {newline();indent();out+=token;}
      if(!self){
        stack.push(tag);
        if(raw.has(tag)){rawTag=tag;depth++;continue;}
        if(!inline.has(tag)){depth++;newline();}
      } else if(!inline.has(tag)){newline();}
      continue;
    }
    if(/^<!--|^<!/.test(token)){
      newline();indent();out+=token;newline();continue;
    }
    appendText(token);
  }
  out=out.trim().replace(/___NURSERY_EXPR_(\d+)___/g,(_,n)=>expressions[Number(n)]);
  return out;
}

function formatJavaScript(source) {
  // Format HTML-bearing template literals, then normalize JS indentation.
  // Other template literals are preserved exactly.
  source=String(source).replace(/`(?:\\[\s\S]|[^`])*`/g,function(literal){
    const body=literal.slice(1,-1);
    if(!/<\/?[A-Za-z][\s\S]*>/.test(body))return literal;
    return "`"+formatHtmlFragment(body)+"`";
  });
  const lines=source.replace(/\r\n?/g,"\n").split("\n");
  let depth=0, quote="", template=false, blockComment=false;
  const formatted=[];
  function scanLine(line) {
    let delta=0, i=0, lineComment=false, escaped=false;
    while(i<line.length) {
      const c=line[i], n=line[i+1];
      if(lineComment)break;
      if(blockComment){if(c==="*"&&n==="/"){blockComment=false;i+=2;continue;}i++;continue;}
      if(template){if(escaped){escaped=false;i++;continue;}if(c==="\\"){escaped=true;i++;continue;}if(c==="`"){template=false;i++;continue;}i++;continue;}
      if(quote){if(escaped){escaped=false;i++;continue;}if(c==="\\"){escaped=true;i++;continue;}if(c===quote)quote="";i++;continue;}
      if(c==="/"&&n==="/"){lineComment=true;break;}
      if(c==="/"&&n==="*"){blockComment=true;i+=2;continue;}
      if(c==="'"||c==='"'){quote=c;i++;continue;}
      if(c==="`"){template=true;i++;continue;}
      if(c==="{"){delta++;i++;continue;}
      if(c==="}"){delta--;i++;continue;}
      i++;
    }
    return delta;
  }
  for(const original of lines) {
    if(template){formatted.push(original);depth=Math.max(0,depth+scanLine(original));continue;}
    if(!original.trim()){if(formatted.length&&formatted[formatted.length-1]!=="")formatted.push("");continue;}
    const content=original.trim();
    const closers=content.match(/^(?:}\s*)+/);
    const outdent=closers?(closers[0].match(/}/g)||[]).length:0;
    formatted.push("  ".repeat(Math.max(0,depth-outdent))+content);
    depth=Math.max(0,depth+scanLine(content));
  }
  return formatted.join("\n").replace(/\n+$/,"")+"\n";
}

function formatCss(source) {
  // Lightweight CSS formatter: split declarations and rules without
  // disturbing quoted strings, comments, parentheses, or data URLs.
  const s=String(source).replace(/\r\n?/g,"\n").trim();
  let out="", indent=0, token="", quote="", escaped=false, comment=false, parens=0;
  const pad=()=> "  ".repeat(Math.max(0,indent));
  function emit(value){const v=value.trim();if(v){out+=pad()+v+"\n";}}
  for(let i=0;i<s.length;i++){
    const c=s[i],n=s[i+1];
    if(comment){token+=c;if(c==="*"&&n==="/"){token+="/";i++;comment=false;}continue;}
    if(quote){token+=c;if(escaped)escaped=false;else if(c==="\\")escaped=true;else if(c===quote)quote="";continue;}
    if(c==="/"&&n==="*"){token+="/*";i++;comment=true;continue;}
    if(c==="'"||c==='"'){token+=c;quote=c;continue;}
    if(c==="("){parens++;token+=c;continue;}
    if(c===")"){parens=Math.max(0,parens-1);token+=c;continue;}
    if(parens===0&&c==="{"){emit(token);token="";out+=pad()+"{\n";indent++;continue;}
    if(parens===0&&c==="}"){emit(token);token="";indent=Math.max(0,indent-1);out+=pad()+"}\n";continue;}
    if(parens===0&&c===";"){token+=c;emit(token);token="";continue;}
    if(c==="\n"&&token.trim()===""){token="";continue;}
    token+=c;
  }
  emit(token);
  return out.trimEnd()+"\n";
}

function formatStructuredSource(source, kind) {
  if(kind==="props")return JSON.stringify(JSON.parse(source),null,2);
  if(kind==="readme")return source.replace(/\r\n?/g,"\n").trim()+"\n";
  if(kind==="js"||kind==="actions"||kind==="tests")return formatJavaScript(source);
  if(kind==="css")return formatCss(source);
  return source;
}
