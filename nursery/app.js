/* Clementine Nursery: a workbench for authoring components. Read the files in the order of manifest.json; createApp comes last. */
"use strict";

Clementine.createApp({
  id:"clementine-nursery",
  name:"Clementine Nursery",
  shell:false,
  sync:false,
  persist:{ephemeral:["viewport","mode","palette","status","statusSeverity","previewStatus"]},
  theme:{palette:"clementine",mode:"light"},
  state:{viewport:"phone",mode:"light",palette:"clementine",status:"Starting…",statusSeverity:"working",previewStatus:"Starting"},
  render:{
    status({state,html}) { return html`<span class="status ${state.statusSeverity==='error'?'is-error':state.statusSeverity==='working'?'is-working':''}">${state.status}</span>`; },
  },
  actions:{
    "studio.edit"(){ queuePreview(false); },
    "studio.run"(){ queuePreview(true); },
    "studio.reset"(){
      $("#js-editor").value=DEFAULTS.js; $("#css-editor").value=DEFAULTS.css;
      $("#props-editor").value=JSON.stringify(DEFAULTS.props,null,2); $("#actions-editor").value=DEFAULTS.actions; $("#readme-editor").value=DEFAULTS.readme; activateEditor("js"); updateLineCounts(); queuePreview(true);
    },
    "studio.viewport"({data}){ setViewport(data.size); },
    "studio.mode"({data,app:current}){ current.state.mode=data.mode; current.theme.set({mode:data.mode}); setThemeButtons(); queuePreview(true); },
    "studio.palette"({value,app:current}){ current.state.palette=value; current.theme.set({palette:value}); queuePreview(true); }
  },
  onStart(current){
    app=current;
    activeFrame=$("#preview-frame");
    const exportButton=$("#export-component");
    if(exportButton) exportButton.addEventListener("click",exportComponentPackage);

    // Bind formatter controls only after the app DOM is mounted. This also
    // keeps the controls working in Android WebViews with delayed startup.
    document.querySelectorAll("[data-format-editor]").forEach(button=>{
      if(button.dataset.formatBound==="true") return;
      button.dataset.formatBound="true";
      button.addEventListener("click",()=>{
        const kind=button.getAttribute("data-format-editor");
        const editor=document.getElementById(kind+"-editor");
        if(!editor) {
          setDiagnostics([{source:"Format",message:"Editor not found: "+kind}],"Unable to format editor","error",kind);
          return;
        }
        try{
          const before=editor.value;
          const formatted=formatStructuredSource(before,kind);
          editor.value=formatted;
          editor.dispatchEvent(new Event("input",{bubbles:true}));
          editor.focus();
          const end=editor.value.length;editor.setSelectionRange(end,end);
          if(kind!=="readme") queuePreview(true);
          const status=document.querySelector('[data-region="status"]');
          if(status) status.textContent=before===formatted
            ? "Already formatted · "+kind.toUpperCase()
            : "Formatted "+kind.toUpperCase();
        }catch(error){
          setDiagnostics([{source:"Format",message:error.message}],"Unable to format editor","error",kind);
        }
      });
    });
    document.querySelectorAll("[data-editor-tab]").forEach(tab => {
      tab.addEventListener("click", () => activateEditor(tab.dataset.editorTab));
    });
    $("#js-editor").value=DEFAULTS.js; $("#css-editor").value=DEFAULTS.css;
    $("#props-editor").value=JSON.stringify(DEFAULTS.props,null,2);
    $("#actions-editor").value=DEFAULTS.actions;
    $("#readme-editor").value=DEFAULTS.readme;
    activateEditor("js");
    const theme=current.theme.get(); current.state.mode=theme.resolved; current.state.palette=theme.palette;
    setThemeButtons(); setViewport("phone"); updateLineCounts();
    [$("#js-editor"),$("#css-editor"),$("#actions-editor"),$("#props-editor"),$("#readme-editor")].forEach(el=>{
      // Listen directly on each editor. This is deliberately independent of
      // delegated data-action events, which can be inconsistent in some Android WebViews.
      el.addEventListener("input",()=>{ updateLineCounts(); if(el.id!=="readme-editor") queuePreview(false); });
      el.addEventListener("change",()=>{ updateLineCounts(); if(el.id!=="readme-editor") queuePreview(false); });
      el.addEventListener("scroll",()=>syncGutter(el));
      el.addEventListener("keydown",e=>{
        if(e.key==="Tab"){
          e.preventDefault(); const a=el.selectionStart,b=el.selectionEnd;
          el.setRangeText("  ",a,b,"end"); updateLineCounts(); queuePreview(false);
        }
        if((e.ctrlKey||e.metaKey)&&e.key==="Enter"){ e.preventDefault(); queuePreview(true); }
      });
    });
    queuePreview(true);
  }
});



window.__CLEMENTINE_STUDIO_READY__ = true;
