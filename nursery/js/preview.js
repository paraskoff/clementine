/* Nursery: the live preview iframe: viewport, theme buttons, building and messaging. */
"use strict";
// The preview needs Clementine's own CSS (tokens, components, palettes). The build puts it alone in the page's
// first <style>; the app's CSS is in the second one, so this is always the CSS of the framework version in use.
function frameworkCss() {
  const style = document.querySelector("style");
  return style ? style.textContent : "";
}

function setViewport(size) {
  app.state.viewport = size;
  const device=$("#device"); device.className="device "+size;
  const labels={phone:"Phone · 375 px",tablet:"Tablet · 768 px",desktop:"Desktop · fluid width"};
  $("#viewport-label").textContent=labels[size];
  document.querySelectorAll("[data-size]").forEach(b=>b.classList.toggle("active",b.dataset.size===size));
}
function setThemeButtons() {
  document.querySelectorAll("[data-mode]").forEach(b=>b.classList.toggle("active",b.dataset.mode===app.state.mode));
  $("#palette").value=app.state.palette;
}
function queuePreview(immediate=false) {
  updateLineCounts();
  clearTimeout(debounceTimer);
  if (immediate) return buildPreview();
  app.state.status="Waiting for typing to stop…";
  app.state.statusSeverity="working";
  debounceTimer=setTimeout(buildPreview, 380);
}
// The page that runs a component inside a sandboxed frame. With `tests` (the text of the Tests editor) the frame also
// loads Sour, hands the tests a `component` helper and reports the results instead of the usual "success" message.
function frameDocument({props, css, source, actionsSource, palette, mode, tests=null}) {
  const payload=JSON.stringify(props).replace(/</g,"\\u003c");
  const cssPayload=JSON.stringify(css).replace(/</g,"\\u003c");
  const actionsPayload=JSON.stringify(actionsSource).replace(/</g,"\\u003c");
  const testsPayload=JSON.stringify(tests||"").replace(/</g,"\\u003c");
  const testTail=`
        const initialState=JSON.stringify(state);
        const component={
          root:root,
          actions:actionHandlers,
          get state(){ return state; },
          get props(){ return JSON.parse(initialState); },
          render:function(next){ state=next===undefined ? JSON.parse(initialState) : next; renderCurrent(); return root; },
          reset:function(){ return component.render(); },
          confirm:function(accept){
            const buttons=document.querySelectorAll('[role="alertdialog"] button');
            if(!buttons.length) throw new Error("component.confirm(): no confirmation dialog is open.");
            buttons[accept===false ? 0 : 1].click();
            return new Promise(function(resolve){ setTimeout(resolve,0); });
          }
        };
        const testsSource=${testsPayload};
        const define=new Function("component",testsSource);
        Sour.manual=true;
        Sour.isolated(function(){
          beforeEach(function(){ component.reset(); });
          define(component);
        }).then(function(results){
          send("test-results",{results:results.map(function(r){ return {status:r.status,name:r.name,fullName:r.fullName,ms:r.ms,error:r.error ? String(r.error.message||r.error) : ""}; })});
        },function(error){
          send("test-results",{error:String(error&&error.message||error),results:[]});
        });`;
  const bootstrap=`
    (function(){
      const send=(kind, data={})=>{ try{ parent.postMessage(Object.assign({channel:"sprouts-nursery-preview",kind},data),"*"); }catch(_){} };
      window.addEventListener("error",e=>send("error",{name:e.error&&e.error.name||"Error",message:e.message||"Unknown preview error",stack:e.error&&e.error.stack||""}));
      window.addEventListener("unhandledrejection",e=>send("error",{name:"UnhandledPromiseRejection",message:String(e.reason&&e.reason.message||e.reason),stack:e.reason&&e.reason.stack||""}));
      const originalError=console.error.bind(console);
      console.error=(...args)=>{ originalError(...args); send("error",{name:"ConsoleError",message:args.map(x=>String(x&&x.message||x)).join(" ")}); };
      try {
        document.documentElement.setAttribute("data-palette",${JSON.stringify(palette)});
        document.documentElement.setAttribute("data-theme",${JSON.stringify(mode)});
        const userCss=${cssPayload}; const style=document.createElement("style"); style.textContent=userCss; document.head.appendChild(style);
        const userSource=${JSON.stringify(source).replace(/</g,"\\u003c")};
        const builtInEscapeHTML=function(value){
          return String(value == null ? "" : value).replace(/[&<>"']/g,function(char){
            return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char];
          });
        };
        const renderFn=(new Function("escapeHTML",userSource+"\\n;return typeof renderComponent === 'function' ? renderComponent : null;"))(builtInEscapeHTML);
        if(typeof renderFn!=="function") throw new Error("Define a function named renderComponent(props).");
        let state=${payload};
        const actionSource=${actionsPayload};
        const actionHandlers=(new Function("return ("+actionSource+");"))();
        if(!actionHandlers || typeof actionHandlers!=="object") throw new TypeError("Component actions must evaluate to an object of handlers.");
        const root=document.getElementById("component-root");
        function renderCurrent(){
          const output=renderFn(state);
          if(typeof output!=="string") throw new TypeError("renderComponent(props) must return an HTML string.");
          validateHTML(output);
          root.innerHTML=output;
        }
        // HTML fragment validation: browsers silently repair malformed markup, so
        // inspect tag nesting before assigning innerHTML.
        function validateHTML(markup){
          const voidTags=new Set(["area","base","br","col","embed","hr","img","input","link","meta","param","source","track","wbr"]);
          const stack=[]; let i=0;
          function fail(message,at){const line=markup.slice(0,at).split("\\n").length;throw new Error("HTML markup · Line "+line+": "+message);}
          while(i<markup.length){
            const lt=markup.indexOf("<",i); if(lt<0)break;
            if(markup.startsWith("<!--",lt)){const end=markup.indexOf("-->",lt+4);if(end<0)fail("Unclosed HTML comment",lt);i=end+3;continue;}
            if(/^<!|^<\\?/.test(markup.slice(lt,lt+2))){const end=markup.indexOf(">",lt+2);if(end<0)fail("Unclosed declaration",lt);i=end+1;continue;}
            const token=markup.slice(lt).match(/^<\\s*(\\/)?\\s*([A-Za-z][A-Za-z0-9:-]*)(?:\\s[^<>]*?)?\\s*(\\/)?\\s*>/);
            if(!token){ if(markup[lt+1] && /[A-Za-z/!?]/.test(markup[lt+1])) fail("Malformed tag",lt); i=lt+1; continue; }
            let quote=""; for(const ch of token[0]){if(quote){if(ch===quote)quote="";}else if(ch==='"'||ch==="'")quote=ch;} if(quote)fail("Unclosed quote in tag attributes",lt);
            const closing=!!token[1], tag=token[2].toLowerCase(), selfClosing=!!token[3]||voidTags.has(tag);
            if(closing){
              if(!stack.length)fail("Unexpected closing </"+tag+">",lt);
              const expected=stack[stack.length-1]; if(expected!==tag)fail("Closing </"+tag+"> does not match <"+expected+">",lt);
              stack.pop();
            }else if(!selfClosing){stack.push(tag);}
            i=lt+token[0].length;
            if(!closing && (tag==="script"||tag==="style"||tag==="textarea"||tag==="title")){
              const closeRe=new RegExp("</\\s*"+tag+"\\s*>","ig");closeRe.lastIndex=i;const match=closeRe.exec(markup);
              if(!match)fail("Missing closing </"+tag+">",lt);
              if(!selfClosing)stack.pop();i=closeRe.lastIndex;
            }
          }
          if(stack.length)fail("Missing closing tag </"+stack[stack.length-1]+">",markup.length);
        }
        renderCurrent();
        const supportedEvents=["click","change","input","submit","keydown"];
        supportedEvents.forEach(function(eventName){
          root.addEventListener(eventName,function(event){
            const target=event.target && event.target.closest ? event.target.closest("[data-action]") : null;
            if(!target || !root.contains(target)) return;
            const actionName=target.getAttribute("data-action");
            const handler=actionHandlers[actionName];
            if(typeof handler!=="function") {
              send("error",{source:"Component action",name:"MissingAction",message:'No handler registered for "'+actionName+'".'});
              return;
            }
            const declaredEvent=target.getAttribute("data-on");
            const actualEvent=declaredEvent || "click";
            if(event.type!==actualEvent) return;
            if(event.type==="submit") event.preventDefault();
            const confirmation=target.getAttribute("data-confirm");
            if(confirmation) {
              event.preventDefault();
              showConfirm(confirmation).then(function(accepted){
                if(accepted) runAction(target, actionName, event, handler);
              });
              return;
            }
            runAction(target, actionName, event, handler);
          });
        });
        function runAction(target, actionName, event, handler) {
            const data={};
            Array.prototype.forEach.call(target.attributes,function(attr){
              if(attr.name.indexOf("data-")===0 && !["data-action","data-on","data-id","data-confirm"].includes(attr.name)) {
                data[attr.name.slice(5)]=attr.value;
              }
            });
            const ctx={
              state:state, data:data, id:target.getAttribute("data-id"),
              value:("value" in target ? target.value : ("checked" in target ? target.checked : undefined)),
              event:event, target:target
            };
            try {
              handler(ctx);
              renderCurrent();
              send("interaction",{action:actionName});
            } catch(error) {
              send("error",{source:"Component action · "+actionName,name:error.name||"Error",message:error.message||String(error),stack:error.stack||""});
            }
        }
        function showConfirm(message) {
          return new Promise(function(resolve){
            const overlay=document.createElement("div");
            overlay.style.cssText="position:fixed;inset:0;z-index:99999;background:rgba(15,23,20,.48);display:grid;place-items:center;padding:20px;font:14px system-ui";
            const dialog=document.createElement("section");
            dialog.setAttribute("role","alertdialog");dialog.setAttribute("aria-modal","true");dialog.setAttribute("aria-labelledby","nursery-confirm-title");
            dialog.style.cssText="width:min(360px,100%);background:var(--surface,#fff);color:var(--text,#222);border:1px solid var(--border,#ddd);border-radius:14px;padding:20px;box-shadow:0 18px 60px rgba(0,0,0,.24)";
            const title=document.createElement("h2");title.id="nursery-confirm-title";title.textContent="Confirm deletion";title.style.cssText="font-size:17px;margin:0 0 10px";
            const text=document.createElement("p");text.textContent=message;text.style.cssText="line-height:1.5;margin:0 0 20px";
            const buttons=document.createElement("div");buttons.style.cssText="display:flex;justify-content:flex-end;gap:8px";
            const cancel=document.createElement("button");cancel.type="button";cancel.textContent="Cancel";
            const ok=document.createElement("button");ok.type="button";ok.textContent="Delete";
            [cancel,ok].forEach(function(button){button.style.cssText="border:1px solid var(--border,#ccc);border-radius:8px;padding:9px 14px;background:var(--surface-2,#f4f4f4);color:inherit;font:600 13px system-ui;cursor:pointer"});
            ok.style.background="var(--danger,#b42318)";ok.style.color="#fff";ok.style.borderColor="transparent";
            buttons.append(cancel,ok);dialog.append(title,text,buttons);overlay.append(dialog);document.body.append(overlay);
            let settled=false;function finish(value){if(settled)return;settled=true;overlay.remove();resolve(value);}
            cancel.addEventListener("click",function(){finish(false)});
            ok.addEventListener("click",function(){finish(true)});
            overlay.addEventListener("click",function(e){if(e.target===overlay)finish(false)});
            function keydown(e){if(e.key==="Escape"){finish(false);document.removeEventListener("keydown",keydown)}}
            document.addEventListener("keydown",keydown);ok.focus();
          });
        }
        ${tests===null ? 'send("success",{});' : testTail}
      } catch(error) { send("error",{source:String(error.message||"").startsWith("HTML markup")?"Component HTML output":"Component JavaScript / runtime",name:error.name||"Error",message:error.message||String(error),stack:error.stack||""}); }
    })();`;
  const sourTag=tests===null ? "" : "<script>"+SOUR_SOURCE.replace(/<\/script/gi,"<\\/script")+"<\/script>";
  const srcdoc='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+frameworkCss()+'</style></head><body style="margin:0;padding:20px;background:var(--bg);color:var(--text)"><main id="component-root"></main><script>window.addEventListener("error",function(e){try{parent.postMessage({channel:"sprouts-nursery-preview",kind:"error",source:"Preview runtime",name:"Clementine runtime",message:(e.message||"Preview runtime failed")+(e.filename?" · "+e.filename.split("/").pop():"")+(e.lineno?":"+e.lineno:"")},"*")}catch(_){}});<\/script>'+sourTag+'<script>'+bootstrap.replace(/<\/script/gi,"<\\/script")+'<\/script></body></html>';
  return srcdoc;
}

function buildPreview() {
  if (!$("#preview-status")) return;   // the page was torn down (timers and frames can outlive it)
  const request=++lastRequest;
  let props;
  try { props=JSON.parse($("#props-editor").value); setDiagnostics([],"Checking component…","working","props"); }
  catch(e) {
    setDiagnostics([{level:"error",source:"Instance JSON",message:e.message}],"Invalid instance JSON · preview unchanged","error","props");
    return;
  }
  const actionsSource=$("#actions-editor").value;
  try {
    new Function("return (" + actionsSource + ");");
    setDiagnostics([],"Action handlers valid","success","actions");
  } catch (error) {
    setDiagnostics([{level:"error",source:"Component actions · Syntax",message:(error.name||"SyntaxError")+": "+(error.message||String(error))}],"Invalid action handlers · preview unchanged","error","actions");
    $("#preview-status").textContent="Action error · last valid preview kept";
    $("#preview-status").className="preview-error";
    return;
  }
  const css=$("#css-editor").value;
  const cssError=validateCSS(css);
  if (!cssError) setDiagnostics([],"Checking component…","working","css");
  if (cssError) {
    setDiagnostics([{level:"error",source:"Component CSS",message:cssError}],"CSS validation failed · preview unchanged","error","css");
    return;
  }
  const source=$("#js-editor").value;
  setDiagnostics([],"Checking component…","working","js");
  // Compile without executing in the Nursery window. This catches syntax errors even
  // when an embedded WebView fails to deliver iframe error messages.
  try {
    new Function(source + "\n;return typeof renderComponent === 'function' ? renderComponent : null;");
  } catch (error) {
    const detail=error.stack ? error.stack.split("\n").slice(0,4).join("\n") : "";
    setDiagnostics([{level:"error",source:"Component JavaScript · Syntax",message:(error.name||"SyntaxError")+": "+(error.message||String(error)),detail}],"JavaScript syntax error · preview unchanged","error");
    $("#preview-status").textContent="JavaScript error · last valid preview kept";
    $("#preview-status").className="preview-error";
    return;
  }
  updateLineCounts();
  clearAllDiagnostics("Compiling preview…","working");
  if (pendingFrame) { pendingFrame.remove(); pendingFrame=null; }
  const frame=document.createElement("iframe");
  frame.title="Component preview"; frame.setAttribute("sandbox","allow-scripts");
  frame.style.cssText="position:absolute;visibility:hidden;left:0;top:0;width:100%;height:100%;min-height:500px;border:0;background:var(--bg)";
  $("#device").appendChild(frame); pendingFrame=frame;
  const palette=app.state.palette, mode=app.state.mode;
  const srcdoc=frameDocument({props, css, source, actionsSource, palette, mode});
  frame.srcdoc=srcdoc;
  frame.dataset.request=String(request);
  app.state.previewStatus="Compiling";
}
function onPreviewMessage(event) {
  const msg=event.data||{}; if(msg.channel!=="sprouts-nursery-preview") return;
  if(!$("#preview-status")) return;   // a late message after the page was torn down
  if(typeof handleTestMessage==="function" && handleTestMessage(event,msg)) return;
  const isCandidate=!!pendingFrame && event.source===pendingFrame.contentWindow;
  const isActive=!!activeFrame && event.source===activeFrame.contentWindow;
  if(!isCandidate && !isActive) return;
  const candidate=isCandidate ? pendingFrame : activeFrame;
  if(msg.kind==="success" && isCandidate) {
    if(activeFrame) activeFrame.remove();
    candidate.style.position="static"; candidate.style.visibility="visible"; candidate.style.height="100%";
    candidate.id="preview-frame"; activeFrame=candidate; pendingFrame=null;
    clearAllDiagnostics("Live preview updated","success");
    $("#preview-status").textContent="Live preview updated";
    $("#preview-status").className="preview-live";
  } else if(msg.kind==="error") {
    if(isCandidate) { candidate.remove(); pendingFrame=null; }
    const detail=msg.stack ? msg.stack.split("\n").slice(0,4).join("\n") : "";
    setDiagnostics([{level:"error",source:msg.source||"Component JavaScript / runtime",message:(msg.name||"Error")+": "+(msg.message||"Unknown error"),detail}],isCandidate?"Preview failed · previous preview preserved":"Runtime error in active preview","error","js");
    $("#preview-status").textContent=isCandidate?"Preview error · last valid preview kept":"Runtime error in preview";
    $("#preview-status").className="preview-error";
  }
}
window.addEventListener("message",onPreviewMessage);
