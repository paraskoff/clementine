/* Nursery: export the component as a ZIP (components/, apps/<name>-demo/, README.md). */
"use strict";
function downloadText(filename, content, type) {
  const blob=new Blob([content],{type:type||"text/plain;charset=utf-8"});
  const url=URL.createObjectURL(blob); const a=document.createElement("a");
  a.href=url; a.download=filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function exportComponentPackage() {
  let props;
  try { props=JSON.parse($("#props-editor").value); }
  catch(error) { setDiagnostics([{source:"Export",message:"Fix the component instance JSON before exporting: "+error.message}],"Export blocked","error","props"); return; }
  const requestedName=window.prompt("Component file name (kebab-case)", "data-grid");
  if(requestedName===null) return;
  const componentName=requestedName.trim().toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"") || "component";
  const namespaceName=componentName.split("-").map(function(part){return part.charAt(0).toUpperCase()+part.slice(1);}).join("");
  const appId=componentName+"-demo";
  const jsSource=$("#js-editor").value;
  const cssSource=$("#css-editor").value;
  const actionsSource=$("#actions-editor").value;
  try {
    new Function(jsSource+"\n;return typeof renderComponent === 'function' ? renderComponent : null;");
    new Function("return ("+actionsSource+");");
  } catch(error) { setDiagnostics([{source:"Export validation",message:error.message}],"Export blocked · fix source errors","error","js"); return; }

  const componentJs='(function (global) {\n  "use strict";\n'+
    '  function escapeHTML(value) { return String(value == null ? "" : value).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/\\x27/g,"&#39;"); }\n'+      jsSource.split("\n").map(line=>"  "+line).join("\n")+
    '\n  global.MyComponents = global.MyComponents || {};\n'+
    '  global.MyComponents.'+namespaceName+' = { render: renderComponent };\n'+
    '})(window);\n';
  const appJs=`Clementine.createApp({
  id: "${appId}",
  name: "${namespaceName} Demo",
  state: ${JSON.stringify(props,null,2)},
  // Move transient UI fields into persist.ephemeral when adapting this demo.
  persist: { ephemeral: [] },
  render: function (ctx) {
    return MyComponents.${namespaceName}.render({
      columns: ctx.state.columns,
      rows: ctx.state.rows,
      sortCol: ctx.state.sortCol,
      sortDir: ctx.state.sortDir,
      selectedId: ctx.state.selectedId
    });
  },
  actions: ${actionsSource}
});
`;
  const manifest={id:appId,name:namespaceName+" Demo",scripts:["../../components/"+componentName+".js","app.js"],styles:["../../components/"+componentName+".css","app.css"]};
  const readme=$("#readme-editor").value;
  const files=[
    ["components/"+componentName+".js",componentJs],
    ["components/"+componentName+".css",cssSource+"\n"],
    ["apps/"+appId+"/manifest.json",JSON.stringify(manifest,null,2)+"\n"],
    ["apps/"+appId+"/app.js",appJs],
    ["apps/"+appId+"/app.css","/* App-specific styles go here. */\n"],
    ["apps/"+appId+"/props.json",JSON.stringify(props,null,2)+"\n"],
    ["tests/"+componentName+".nursery-tests.js","// Written in Sprouts Nursery: `component` is the Nursery's test helper, not part of Sour.\n"+$("#tests-editor").value],
    ["README.md",readme]
  ];
  // Create a standards-compliant ZIP using uncompressed UTF-8 entries.
  function crc32(bytes){let c=-1;for(let i=0;i<bytes.length;i++){c^=bytes[i];for(let j=0;j<8;j++)c=(c>>>1)^((c&1)?0xEDB88320:0);}return (c^-1)>>>0;}
  const enc=new TextEncoder(), chunks=[], central=[]; let offset=0;
  files.forEach(([name,content])=>{
    const nb=enc.encode(name), data=enc.encode(content), crc=crc32(data);
    const local=new Uint8Array(30+nb.length); const lv=new DataView(local.buffer);
    lv.setUint32(0,0x04034b50,true); lv.setUint16(4,20,true); lv.setUint16(6,0x0800,true);
    lv.setUint16(8,0,true); lv.setUint32(14,crc,true); lv.setUint32(18,data.length,true); lv.setUint32(22,data.length,true);
    lv.setUint16(26,nb.length,true); lv.setUint16(28,0,true); local.set(nb,30);
    chunks.push(local,data);
    const cd=new Uint8Array(46+nb.length); const dv=new DataView(cd.buffer);
    dv.setUint32(0,0x02014b50,true); dv.setUint16(4,20,true); dv.setUint16(6,20,true); dv.setUint16(8,0x0800,true);
    dv.setUint16(10,0,true); dv.setUint32(16,crc,true); dv.setUint32(20,data.length,true); dv.setUint32(24,data.length,true);
    dv.setUint16(28,nb.length,true); dv.setUint16(30,0,true); dv.setUint16(32,0,true); dv.setUint16(34,0,true);
    dv.setUint32(38,0,true); dv.setUint32(42,offset,true); cd.set(nb,46); central.push(cd);
    offset+=local.length+data.length;
  });
  const centralSize=central.reduce((sum,c)=>sum+c.length,0);
  const end=new Uint8Array(22); const ev=new DataView(end.buffer);
  ev.setUint32(0,0x06054b50,true); ev.setUint16(8,files.length,true); ev.setUint16(10,files.length,true);
  ev.setUint32(12,centralSize,true); ev.setUint32(16,offset,true);
  const zip=new Blob([...chunks,...central,end],{type:"application/zip"});
  const url=URL.createObjectURL(zip); const a=document.createElement("a"); a.href=url; a.download=componentName+"-component.zip";
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url),1500);
  app.state.status="Exported "+componentName+"-component.zip"; app.state.statusSeverity="success";
}
