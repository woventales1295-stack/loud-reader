<script>
"use strict";
/* ---------- boot: decode inlined libraries, then start the app ---------- */
function b64text(id){
  const b64 = document.getElementById(id).textContent.trim();
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i=0;i<bin.length;i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder("utf-8").decode(bytes);
}
function b64bytes(id){
  const b64 = document.getElementById(id).textContent.trim();
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i=0;i<bin.length;i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}
function blobURL(text, type){ return URL.createObjectURL(new Blob([text], { type: type || "text/javascript" })); }
function loadJS(text){
  return new Promise((res, rej) => {
    const s = document.createElement("script"); s.src = blobURL(text);
    s.onload = () => res(); s.onerror = () => rej(new Error("script load failed"));
    document.head.appendChild(s);
  });
}
/* v2: heavy optional libraries are decoded only when first needed. */
let _unrarP=null, _mobiP=null;
function ensureUnrar(){
  if(!_unrarP){
    _unrarP=(async()=>{ if(!window.UnrarJS) await loadJS(b64text("lib-unrar")); return window.UnrarJS; })();
    _unrarP.catch(()=>{ _unrarP=null; });
  }
  return _unrarP;
}
function ensureMobi(){
  // mobi.js (foliate-js) is an ES module: load it through a blob: URL.
  if(!_mobiP){
    _mobiP=import(blobURL(b64text("lib-mobi")));
    _mobiP.catch(()=>{ _mobiP=null; });
  }
  return _mobiP;
}
/* Heavy libraries are decoded + evaluated only when a file type needs them, so the shelf
   appears almost immediately. The two common ones are warmed up in the background. */
const _libP={};
function _ensure(name, fn){ if(!_libP[name]){ _libP[name]=fn(); _libP[name].catch(()=>{ delete _libP[name]; }); } return _libP[name]; }
function ensurePdf(){ return _ensure("pdf", async()=>{
  if(!window.pdfjsLib) await loadJS(b64text("lib-pdf"));
  pdfjsLib.GlobalWorkerOptions.workerSrc = blobURL(b64text("lib-pdfworker"));
}); }
function ensureZip(){ return _ensure("zip", async()=>{ if(!window.JSZip) await loadJS(b64text("lib-jszip")); }); }
function ensureMammoth(){ return _ensure("mammoth", async()=>{ if(!window.mammoth) await loadJS(b64text("lib-mammoth")); }); }
function ensureTess(){ return _ensure("tess", async()=>{ if(!window.Tesseract) await loadJS(b64text("tess-main")); }); }
(function boot(){
  try{
    document.getElementById("boot").remove();
    appInit();
    setTimeout(()=>{ ensureZip().then(()=>ensurePdf()).catch(()=>{}); }, 1800);   // warm up while the user browses the shelf
  }catch(e){
    console.error(e);
    document.getElementById("boot").textContent = "Failed to initialize: " + e.message;
  }
})();

/* ============================================================
   The app  (started by boot() once libraries are ready)
   ============================================================ */
function appInit(){
const $ = (s) => document.querySelector(s);
const el = (t, c) => { const e = document.createElement(t); if (c) e.className = c; return e; };
const fmtSize = (b) => b < 1024 ? b+" B" : b < 1048576 ? (b/1024).toFixed(0)+" KB" : (b/1048576).toFixed(1)+" MB";
const setStatus = (t) => { $("#status").textContent = t; };
const extOf = (n) => { const m = /\.([a-z0-9]+)$/i.exec(n); return m ? m[1].toLowerCase() : ""; };
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()+Math.random()));
const BOOK_EXTS = ["pdf","epub","docx","mobi","azw","azw3","prc","fb2","txt","md","markdown","html","htm","xhtml"];
const COMIC_EXTS = ["cbz","cbr","zip","rar"];   // archives of page images (read via OCR)
const ALL_EXTS = BOOK_EXTS.concat(COMIC_EXTS);
const isComicExt = (e) => COMIC_EXTS.includes(e);
const isPagedExt = (e) => e==="pdf" || isComicExt(e); // shown as page images with a highlight box

/* ---------- in-page dialogs (WebView does not reliably show alert/confirm/prompt) ---------- */
let _dlgResolve=null;
function dlgClose(val){ $("#dlg").hidden=true; const r=_dlgResolve; _dlgResolve=null; if(r) r(val); }
// opts: {title, msg, input:{value,placeholder}, choices:[{label,value,danger}], ok, cancel, hideOk}
function dlg(opts){
  if(_dlgResolve) dlgClose(null);
  opts=opts||{};
  $("#dlgTitle").textContent=opts.title||"";
  $("#dlgMsg").textContent=opts.msg||"";
  const inp=$("#dlgInput"); inp.hidden=!opts.input;
  if(opts.input){ inp.value=opts.input.value||""; inp.placeholder=opts.input.placeholder||""; }
  const ch=$("#dlgChoices"); ch.innerHTML="";
  (opts.choices||[]).forEach(c=>{ const b=el("button", c.danger?"danger":""); b.textContent=c.label;
    b.onclick=()=>dlgClose({choice:c.value}); ch.appendChild(b); });
  $("#dlgOk").textContent=opts.ok||"OK"; $("#dlgOk").hidden=!!opts.hideOk;
  $("#dlgCancel").textContent=opts.cancel||"Cancel"; $("#dlgCancel").hidden=opts.cancel===false;
  $("#dlg").hidden=false;
  if(opts.input) setTimeout(()=>{ inp.focus(); inp.select(); },50);
  return new Promise(res=>{ _dlgResolve=res; });
}
$("#dlgOk").onclick=()=>{ const v=$("#dlgInput").hidden?{ok:true}:{ok:true,value:$("#dlgInput").value}; dlgClose(v); };
$("#dlgCancel").onclick=()=>dlgClose(null);
$("#dlgInput").addEventListener("keydown",(e)=>{ if(e.key==="Enter") $("#dlgOk").click(); });
const dlgAlert=(title,msg)=>dlg({title,msg,cancel:false});
const dlgConfirm=async(title,msg,ok,danger)=>!!(await dlg({title,msg,ok:ok||"OK"}));
const dlgPrompt=async(title,value,ph)=>{ const r=await dlg({title,input:{value:value||"",placeholder:ph||""}}); return r?r.value:null; };
const dlgChoose=async(title,choices)=>{ const r=await dlg({title,choices,hideOk:true}); return r?r.choice:null; };

/* ---------- native bridge helpers (no-ops outside the Android wrapper) ---------- */
const Native = {
  has: typeof AndroidBridge!=="undefined",
  get bg(){ return false; },
  desktop: typeof DesktopBridge!=="undefined",   // macOS (Electron) build
  keepOn(on){ try{ if(this.has) AndroidBridge.setKeepScreenOn(!!on); }catch(e){} },
  // Saves a Blob. Android: chunked base64 into Downloads/LoudReader (large single bridge
  // calls fail inside the bridge itself). Browser: normal download.
  async saveBlob(name, mime, blob){
    if(this.desktop){
      let w; try{ w=await this.openWriter(name, mime); }catch(e){ if(e&&e.message==="__cancel__") return {ok:true, uri:null, cancelled:true}; throw e; }
      const STEP=1024*1024; for(let o=0;o<blob.size;o+=STEP) await w.write(new Uint8Array(await blob.slice(o,Math.min(blob.size,o+STEP)).arrayBuffer()));
      return await w.close();
    }
    if(!this.has){
      const a=el("a"); a.href=URL.createObjectURL(blob); a.download=name; document.body.appendChild(a); a.click();
      setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); },2000); return {ok:true, uri:null};
    }
    if(!AndroidBridge.beginSave(name, mime)) return {ok:false};
    const CH=3*65536; // multiple of 3 => every chunk is independently valid base64
    for(let off=0; off<blob.size; off+=CH){
      const b64=await new Promise((res,rej)=>{ const fr=new FileReader();
        fr.onload=()=>res(String(fr.result).split(",")[1]||""); fr.onerror=()=>rej(fr.error);
        fr.readAsDataURL(blob.slice(off, Math.min(blob.size, off+CH))); });
      if(!AndroidBridge.appendChunk(b64)){ try{ AndroidBridge.abortSave(); }catch(e){} return {ok:false}; }
    }
    const uri=AndroidBridge.finishSave();
    return uri ? {ok:true, uri} : {ok:false};
  },
  // Streaming writer for big files: write(Uint8Array) as often as needed, close() once. Only ~192 KB is ever buffered.
  async openWriter(name, mime, reuseDir){
    if(this.desktop){   // macOS: chunks go straight to disk through the main process
      const id=await DesktopBridge.beginSave(name, !!reuseDir); if(id==null) throw new Error("__cancel__");
      const CH=1024*1024, buf=new Uint8Array(CH); let fill=0;
      return {
        async write(u8){ let o=0; while(o<u8.length){ const n=Math.min(CH-fill,u8.length-o); buf.set(u8.subarray(o,o+n),fill); fill+=n; o+=n; if(fill===CH){ await DesktopBridge.write(id, buf.slice(0)); fill=0; } } },
        async close(){ try{ if(fill){ await DesktopBridge.write(id, buf.slice(0,fill)); fill=0; } const path=await DesktopBridge.finish(id); return {ok:!!path, uri:path}; }catch(e){ return {ok:false}; } },
        abort(){ try{ DesktopBridge.abort(id); }catch(e){} }
      };
    }
    if(!this.has){
      const parts=[]; return { async write(u8){ parts.push(u8.slice ? u8.slice() : new Uint8Array(u8)); }, async close(){ const blob=new Blob(parts,{type:mime}); this.blob=blob; const a=el("a"); a.href=URL.createObjectURL(blob); a.download=name; document.body.appendChild(a); a.click(); setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); },2000); return {ok:true, uri:null}; } };
    }
    if(!AndroidBridge.beginSave(name, mime)) return null;
    const CH=3*65536, buf=new Uint8Array(CH); let fill=0, failed=false;
    const send=async(u8)=>{
      const b64=await new Promise((res,rej)=>{ const fr=new FileReader(); fr.onload=()=>res(String(fr.result).split(",")[1]||""); fr.onerror=()=>rej(fr.error); fr.readAsDataURL(new Blob([u8])); });
      if(!AndroidBridge.appendChunk(b64)){ failed=true; throw new Error("Writing to storage failed (is the device out of space?)."); }
    };
    return {
      async write(u8){ let o=0; while(o<u8.length){ const n=Math.min(CH-fill,u8.length-o); buf.set(u8.subarray(o,o+n),fill); fill+=n; o+=n; if(fill===CH){ await send(buf); fill=0; } } },
      async close(){ if(failed){ try{ AndroidBridge.abortSave(); }catch(e){} return {ok:false}; }
        if(fill){ await send(buf.subarray(0,fill)); fill=0; } const uri=AndroidBridge.finishSave(); return uri?{ok:true,uri}:{ok:false}; },
      abort(){ try{ AndroidBridge.abortSave(); }catch(e){} }
    };
  },
  open(uri, mime){ try{ if(this.desktop){ DesktopBridge.reveal(uri); return true; } return this.has && AndroidBridge.openUri(uri, mime); }catch(e){ return false; } },
  // Lets the user import a whole folder (with subfolders) from the device.
  // Resolves to an array of {id,name,path,size} (path includes the picked
  // folder's own name as its first segment, matching webkitRelativePath's
  // convention) or null if unsupported/cancelled.
  pickFolder(){
    if(!this.has || typeof AndroidBridge.pickFolder!=="function") return Promise.resolve(null);
    return new Promise((resolve)=>{
      window.__onFolderManifest=(manifest)=>{ window.__onFolderManifest=null; window.__onFolderCancelled=null; resolve(manifest||[]); };
      window.__onFolderCancelled=()=>{ window.__onFolderManifest=null; window.__onFolderCancelled=null; resolve(null); };
      try{ AndroidBridge.pickFolder(); }catch(e){ window.__onFolderManifest=null; window.__onFolderCancelled=null; resolve(null); }
    });
  },
  // Pulls one manifested folder-import entry's bytes (chunked, same CH as
  // saveBlob) and wraps them as a real File so it can flow through the same
  // importFiles() pipeline as a normally-picked file.
  async readImportedFile(entry){
    const CH=3*65536;
    const parts=[]; let offset=0;
    for(;;){
      let b64; try{ b64=AndroidBridge.readImportChunk(entry.id, offset, CH); }catch(e){ b64=""; }
      if(!b64) break;
      const bin=atob(b64); const bytes=new Uint8Array(bin.length);
      for(let i=0;i<bin.length;i++) bytes[i]=bin.charCodeAt(i);
      parts.push(bytes); offset+=bytes.length;
      if(bytes.length<CH) break;
    }
    const file=new File(parts, entry.name, {});
    try{ Object.defineProperty(file,"_relPath",{value:entry.path||entry.name,enumerable:false}); }catch(e){ file._relPath=entry.path||entry.name; }
    return file;
  }
};
async function saveAndReport(name, mime, blob){
  let r; try{ r=await Native.saveBlob(name, mime, blob); }catch(e){ r={ok:false}; }
  if(!r.ok){ await dlgAlert("Save failed","The file could not be saved."); return; }
  if(r.uri){
    setStatus("Saved to Downloads/LoudReader/"+name);
    if(await dlgConfirm("Saved","Saved to Downloads/LoudReader/"+name+"\n\nOpen it now?","Open")) Native.open(r.uri, mime);
  } else setStatus("Downloaded "+name);
}

/* ---------- IndexedDB: docs (heavy) + meta (light) ---------- */
const liteDoc = (d) => ({ id:d.id, name:d.name, size:d.size, type:d.type, addedAt:d.addedAt, ocrText:!!(d.ocrText && d.ocrText.length) });
const DB = (() => {
  let dbp;
  function open(){
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open("loud-reader", 8);
      r.onupgradeneeded = () => {
        const db = r.result;
        if (!db.objectStoreNames.contains("docs")) db.createObjectStore("docs", { keyPath:"id" });
        if (!db.objectStoreNames.contains("meta")) db.createObjectStore("meta", { keyPath:"id" });
        if (!db.objectStoreNames.contains("lib")){
          // light per-book catalog: the shelf lists books from here and never touches the heavy "docs" records
          const ls = db.createObjectStore("lib", { keyPath:"id" });
          if (db.objectStoreNames.contains("docs")){
            r.transaction.objectStore("docs").openCursor().onsuccess = (e) => { const c = e.target.result; if (c){ ls.put(liteDoc(c.value)); c.continue(); } };
          }
        }
        if (!db.objectStoreNames.contains("parsed")) db.createObjectStore("parsed", { keyPath:"id" });
        if (!db.objectStoreNames.contains("covers")) db.createObjectStore("covers", { keyPath:"id" });
        if (!db.objectStoreNames.contains("text")) db.createObjectStore("text", { keyPath:"id" });
        if (!db.objectStoreNames.contains("annotations")){
          const store = db.createObjectStore("annotations", { keyPath:"id" });
          store.createIndex("byDoc", "docId", { unique:false });
        }
        if (!db.objectStoreNames.contains("ink")){
          const store = db.createObjectStore("ink", { keyPath:"id" });
          store.createIndex("byDoc", "docId", { unique:false });
        }
      };
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  const run = async (store, mode, fn) => {
    const db = await open();
    return new Promise((res, rej) => { const rq = fn(db.transaction(store, mode).objectStore(store)); rq.onsuccess=()=>res(rq.result); rq.onerror=()=>rej(rq.error); });
  };
  return {
    async putDoc(d){ const db=await open(); return new Promise((res,rej)=>{ const tx=db.transaction(["docs","lib"],"readwrite");
      tx.objectStore("docs").put(d); tx.objectStore("lib").put(liteDoc(d)); tx.oncomplete=()=>res(); tx.onerror=()=>rej(tx.error); tx.onabort=()=>rej(tx.error||new Error("write aborted")); }); },
    getDoc:(id)=>run("docs","readonly",s=>s.get(id)),
    allDocs:()=>run("lib","readonly",s=>s.getAll()),
    async delDoc(id){ const db=await open(); return new Promise((res,rej)=>{ const tx=db.transaction(["docs","lib"],"readwrite");
      tx.objectStore("docs").delete(id); tx.objectStore("lib").delete(id); tx.oncomplete=()=>res(); tx.onerror=()=>rej(tx.error); }); },
    getMeta:(id)=>run("meta","readonly",s=>s.get(id)), allMeta:()=>run("meta","readonly",s=>s.getAll()),
    delMeta:(id)=>run("meta","readwrite",s=>s.delete(id)),
    setMeta(id,patch){   // serialised: two overlapping read-modify-writes used to overwrite each other's fields (lost saved positions)
      const job=()=>this.getMeta(id).then(cur=>{ cur=cur||{id}; Object.assign(cur,patch,{id}); if(id.charAt(0)!=="_"){ const t=Date.now(); if("progress" in patch||"page" in patch) cur.pu=t; if("finished" in patch) cur.fu=t; if("bookmarks" in patch) cur.bu=t; } return run("meta","readwrite",s=>s.put(cur)); });
      const r=(this._mq||Promise.resolve()).then(job,job); this._mq=r.catch(()=>{}); return r; },
    getAllOf:(st)=>run(st,"readonly",s=>s.getAll()), putOf:(st,o)=>run(st,"readwrite",s=>s.put(o)), clearOf:(st)=>run(st,"readwrite",s=>s.clear()),
    putText:(t)=>run("text","readwrite",s=>s.put(t)), getText:(id)=>run("text","readonly",s=>s.get(id)), allTextKeys:()=>run("text","readonly",s=>s.getAllKeys()), delText:(id)=>run("text","readwrite",s=>s.delete(id)),
    putCover:(c)=>run("covers","readwrite",s=>s.put(c)), allCovers:()=>run("covers","readonly",s=>s.getAll()), delCover:(id)=>run("covers","readwrite",s=>s.delete(id)),
    putParsed:(d)=>run("parsed","readwrite",s=>s.put(d)), getParsed:(id)=>run("parsed","readonly",s=>s.get(id)),
    delParsed:(id)=>run("parsed","readwrite",s=>s.delete(id)),
    putAnnotation:(a)=>run("annotations","readwrite",s=>s.put(a)),
    delAnnotation(id){ return run("annotations","readwrite",s=>s.delete(id)); },
    async annotationsForDoc(docId){
      const db = await open();
      return new Promise((res,rej)=>{
        const idx = db.transaction("annotations","readonly").objectStore("annotations").index("byDoc");
        const rq = idx.getAll(docId);
        rq.onsuccess=()=>res(rq.result); rq.onerror=()=>rej(rq.error);
      });
    },
    async delAnnotationsForDoc(docId){
      const items = await this.annotationsForDoc(docId);
      return Promise.all(items.map(a=>this.delAnnotation(a.id,true)));
    },
    putInk:(s)=>run("ink","readwrite",st=>st.put(s)),
    delInk(id){ return run("ink","readwrite",st=>st.delete(id)); },
    async inkForDoc(docId){
      const db = await open();
      return new Promise((res,rej)=>{
        const idx = db.transaction("ink","readonly").objectStore("ink").index("byDoc");
        const rq = idx.getAll(docId);
        rq.onsuccess=()=>res(rq.result); rq.onerror=()=>rej(rq.error);
      });
    },
    async delInkForDoc(docId){
      const items = await this.inkForDoc(docId);
      return Promise.all(items.map(s=>this.delInk(s.id,true)));
    },
  };
})();

/* ---------- theme ---------- */
const Theme = {
  SETTINGS_ID:"__settings__", // reserved id in the "meta" store -- never collides with a document id (those are UUIDs/timestamps)
  current:"dark",
  async init(){
    let saved=null;
    try{ const m=await DB.getMeta(this.SETTINGS_ID); saved=m&&m.theme; }catch(e){}
    const theme = (["light","dark","sepia","gray","black","white"].indexOf(saved)>=0) ? saved
      : (window.matchMedia && matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");
    this.apply(theme);
  },
  apply(theme){
    this.current=theme;
    document.documentElement.setAttribute("data-theme", theme);
    try{ const mt=document.querySelector('meta[name="theme-color"]'); if(mt) mt.content = ({white:"#f7f7f7",light:"#fbf5e9",dark:"#1e1730",sepia:"#f4ecd8",gray:"#3a3d42",black:"#000000"})[theme]||"#1e1730"; }catch(e){}
    const btn=$("#themeBtn"); if(!btn) return;
    btn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 100 18c1.1 0 1.8-.9 1.5-1.9-.3-1 .3-2.1 1.4-2.1H17a4 4 0 004-4c0-5-4-10-9-10zM7.5 12a1.5 1.5 0 110-3 1.5 1.5 0 010 3zm3-4a1.5 1.5 0 110-3 1.5 1.5 0 010 3zm4 0a1.5 1.5 0 110-3 1.5 1.5 0 010 3zm3 4a1.5 1.5 0 110-3 1.5 1.5 0 010 3z"/></svg> Theme &amp; text';
    btn.title = "Theme, fonts and spacing";
  },
  async setTheme(t){ this.apply(t); try{ await DB.setMeta(this.SETTINGS_ID,{theme:t}); }catch(e){} },
  async toggle(){
    const next = this.current==="light" ? "dark" : "light";
    this.setTheme(next);
  }
};
$("#themeBtn").onclick=()=>{ closeMoreMenu(); Settings.open(); };
Theme.init();

/* ---------- read-aloud toggle: lets the app be used for silent/direct reading ---------- */
const ReadAloud = {
  enabled:true,
  async init(){
    let saved=null;
    try{ const m=await DB.getMeta(Theme.SETTINGS_ID); saved=m&&m.readAloud; }catch(e){}
    this.enabled = saved!==false; // default on, matching existing behavior
    this.apply();
  },
  apply(){
    const btn=$("#readAloudBtn"); if(!btn) return;
    btn.innerHTML = this.enabled
      ? '<svg viewBox="0 0 24 24"><path d="M5 9v6h4l5 5V4L9 9H5zm13.5 3c0-1.77-1-3.29-2.5-4.03v8.05c1.5-.73 2.5-2.25 2.5-4.02z"/></svg> Read aloud: On'
      : '<svg viewBox="0 0 24 24"><path d="M5 9v6h4l5 5V4L9 9H5zm9.4 3 2-2-1.4-1.4-2 2-2-2L9.6 10l2 2-2 2L11 15.4l2-2 2 2 1.4-1.4z"/></svg> Read aloud: Off (direct reading)';
    btn.title = this.enabled ? "Turn off to read silently" : "Turn on to have books read aloud";
    UI.enableControls(UI.activeId!=null && (Reader.words.length>0 || Reader.lazy));
  },
  async toggle(){
    this.enabled=!this.enabled;
    if(!this.enabled && Speech.playing) Speech.pause();
    this.apply();
    try{ await DB.setMeta(Theme.SETTINGS_ID,{readAloud:this.enabled}); }catch(e){}
  }
};
$("#readAloudBtn").onclick=()=>{ ReadAloud.toggle(); };
ReadAloud.init(); // load the saved on/off state -- without this it silently resets to "on" every launch
async function parsePDF(blob, onProgress, ctx){
  if(ctx) ctx.pdfV=PDF_V;
  await ensurePdf();
  const pdf = await pdfjsLib.getDocument({ data: await blob.arrayBuffer() }).promise;
  if (ctx) ctx.pages = pdf.numPages;
  const rawLines = []; // one entry per visually-distinct line: {page, y, pageHeight, pageWidth, fontSize, items:[{str,x,y,w,h}]}
  for (let p=1;p<=pdf.numPages;p++){
    const page = await pdf.getPage(p); const content = await page.getTextContent();
    const vp = page.getViewport({scale:1});
    const pageHeight = vp.height || 792, pageWidth = vp.width || 612;
    let lineItems=[], lastY=null, lineSizes=[];
    const flush=(atY)=>{
      if(lineItems.length){
        const fs = lineSizes.length ? (lineSizes.reduce((a,b)=>a+b,0)/lineSizes.length) : 0;
        rawLines.push({ page:p, y:(atY==null?lastY:atY), pageHeight, pageWidth, fontSize:fs, items:lineItems });
        lineItems=[]; lineSizes=[];
      }
    };
    for (const it of content.items){
      const y=it.transform[5];
      if(lastY!==null && Math.abs(y-lastY)>4) flush(lastY);
      const x=it.transform[4];
      const h=Math.abs(it.transform[3])||0;
      const w=(it.width!=null && it.width>0) ? it.width : (Math.abs(it.transform[0])*(it.str||"").length*0.5);
      const fam=(content.styles && content.styles[it.fontName] && content.styles[it.fontName].fontFamily) || "serif";
      lineItems.push({str:it.str, x, y, w, h, fam});
      lineSizes.push(h);
      if(it.hasEOL) flush(y);
      lastY=y;
    }
    flush(lastY);
    onProgress && onProgress(p/pdf.numPages);
  }
  return classifyPdfLines(rawLines);
}

/* Splits a line's pdf.js text items into word-level {str,x,y,w,h} records.
   Each item's own width is distributed across its characters proportionally
   (a reasonable approximation without a full text-shaping engine) when the
   item contains internal whitespace. Adjacent items with no real gap between
   them (common for kerned runs) are merged into a single word rather than
   split, using a gap threshold relative to line height. */
// how wide a piece of text is, relative to other text in the same kind of font
let _mctx=null;
function textUnits(s, fam){
  if(!_mctx) _mctx=document.createElement("canvas").getContext("2d");
  _mctx.font="100px "+(fam||"serif");
  return _mctx.measureText(s).width;
}
function lineItemsToWords(items, pageHeight){
  const words=[]; let pending=null;
  const GAP_FRAC=0.25;
  for (const it of items){
    const pieces = (it.str||"").split(/(\s+)/);
    let cx=it.x; const total=textUnits(it.str||"", it.fam) || 1;
    for (const piece of pieces){
      if (piece==="") continue;
      const pw = it.w * (textUnits(piece, it.fam)/total);
      if (/^\s+$/.test(piece)){
        if (pending){ words.push(pending); pending=null; }
        cx += pw; continue;
      }
      const wordX=cx; cx += pw;
      if (pending){
        const gap = wordX - (pending.x+pending.w);
        if (gap > (it.h||8)*GAP_FRAC){ words.push(pending); pending={str:piece, x:wordX, baselineY:it.y, w:pw, h:it.h}; }
        else { pending.str += piece; pending.w = (wordX+pw) - pending.x; }
      } else {
        pending = {str:piece, x:wordX, baselineY:it.y, w:pw, h:it.h};
      }
    }
  }
  if (pending) words.push(pending);
  // PDF space has Y=0 at the page bottom, growing up, with `y` recorded as
  // the text baseline. Convert to Y=0 at the page top growing down (the
  // canvas/CSS convention) using a rough ascent/descent split, since exact
  // glyph metrics aren't available here -- fine for a highlight box, which
  // doesn't need pixel-perfect alignment.
  return mergeStandaloneDevanagariMarks(words.map(w=>({
    str:w.str, x:w.x, w:w.w,
    y: pageHeight - (w.baselineY + w.h*0.8),
    h: w.h
  })));
}

/* Heuristic header/footer/footnote detection for PDFs.
   Basis: text in the top/bottom ~8% margin band of a page that either (a) repeats
   near-verbatim on 2+ pages (running header/footer/title), or (b) is a short
   page-number-shaped line, is treated as header/footer. Bottom-margin text that
   doesn't match either pattern but is set noticeably smaller than the document's
   median body font size is treated as a footnote. Everything else -- including
   ordinary paragraphs that merely happen to start/end near a margin -- is left
   as body text; this deliberately favors under-triggering over accidentally
   silencing real content. Genuinely a heuristic: expect occasional misses on
   unusual layouts, not perfect extraction. */
function classifyPdfLines(rawLines){
  const TOP_FRAC=0.08, BOT_FRAC=0.08, GAP_SPLIT=20;
  const lineText = l => l.items.map(i=>i.str).join("").replace(/\s+/g," ").trim();
  const pages=[...new Set(rawLines.map(l=>l.page))].sort((a,b)=>a-b);
  const byPage={};
  rawLines.forEach(l=>{
    const frac = 1 - (l.y / (l.pageHeight||792)); // ~0 near top edge, ~1 near bottom edge
    let zone="body";
    if (frac<=TOP_FRAC) zone="top"; else if (frac>=1-BOT_FRAC) zone="bottom";
    (byPage[l.page] || (byPage[l.page]={top:[],body:[],bottom:[]}))[zone].push(l);
  });

  // Detects a vertical whitespace gutter in the body band's text items,
  // analogous to the pixel-based detector used for scanned pages, but
  // working on item X-coverage instead of rendered pixel density (text
  // items are sparse, so a coarser bucket resolution is enough). Needed
  // because pdf.js returns text items in whatever order the PDF's content
  // stream defines -- usually column-by-column for typeset documents, but
  // not guaranteed, and some producers emit roughly row-by-row across the
  // full page width, which interleaves both columns' text.
  function detectTextColumnGutter(lines, pageWidth){
    if (!pageWidth) return null;
    const BUCKETS=200;
    const occ=new Float32Array(BUCKETS);
    lines.forEach(l=>l.items.forEach(it=>{
      const b0=Math.max(0,Math.floor(it.x/pageWidth*BUCKETS));
      const b1=Math.min(BUCKETS-1,Math.ceil((it.x+it.w)/pageWidth*BUCKETS));
      for (let b=b0;b<=b1;b++) occ[b]=1;
    }));
    const searchStart=Math.floor(BUCKETS*0.35), searchEnd=Math.floor(BUCKETS*0.65);
    let bestStart=-1,bestEnd=-1,bestLen=0,curStart=-1;
    for (let b=searchStart;b<=searchEnd;b++){
      if (occ[b]===0){ if(curStart===-1) curStart=b; }
      else { if(curStart!==-1){ const len=b-curStart; if(len>bestLen){bestLen=len;bestStart=curStart;bestEnd=b;} curStart=-1; } }
    }
    if (curStart!==-1){ const len=searchEnd-curStart; if(len>bestLen){bestLen=len;bestStart=curStart;bestEnd=searchEnd;} }
    const MIN_LEN=Math.max(3,Math.floor(BUCKETS*0.015)), MAX_LEN=Math.floor((searchEnd-searchStart)*0.7);
    if (bestLen<MIN_LEN || bestLen>MAX_LEN) return null;
    let leftOcc=0,rightOcc=0;
    for (let b=Math.max(0,bestStart-15); b<bestStart; b++) leftOcc+=occ[b];
    for (let b=bestEnd; b<Math.min(BUCKETS,bestEnd+15); b++) rightOcc+=occ[b];
    if (leftOcc<3 || rightOcc<3) return null; // require real content on both sides, not just a sparse/blank page
    return ((bestStart+bestEnd)/2)/BUCKETS*pageWidth;
  }

  Object.keys(byPage).forEach(pnum=>{
    const bodyLines=byPage[pnum].body;
    if (bodyLines.length<4) return; // too little content to reliably judge column layout
    const pageWidth=bodyLines[0].pageWidth;
    const gutterX=detectTextColumnGutter(bodyLines, pageWidth);
    if (gutterX==null) return;
    const left=[], right=[];
    bodyLines.forEach(l=>{
      let leftW=0, rightW=0;
      l.items.forEach(it=>{ if ((it.x+it.w/2)<gutterX) leftW+=it.w; else rightW+=it.w; });
      (leftW>=rightW ? left : right).push(l);
    });
    left.sort((a,b)=>b.y-a.y); right.sort((a,b)=>b.y-a.y);
    byPage[pnum].body = left.concat(right);
  });

  function clusterBand(lines){
    const sorted=[...lines].sort((a,b)=>b.y-a.y); // top-to-bottom reading order
    const groups=[]; let cur=null;
    sorted.forEach(l=>{
      if(cur && Math.abs(cur.lastY-l.y)<=GAP_SPLIT){ cur.lines.push(l); cur.lastY=l.y; }
      else { cur={lines:[l], lastY:l.y}; groups.push(cur); }
    });
    return groups.map(g=>({
      text: g.lines.map(lineText).join(" ").replace(/\s+/g," ").trim(),
      words: g.lines.reduce((acc,l)=>acc.concat(lineItemsToWords(l.items, l.pageHeight)), []),
      fontSize: g.lines.reduce((a,x)=>a+x.fontSize,0)/g.lines.length,
      page: g.lines[0].page
    }));
  }

  const topGroups=[], botGroups=[];
  Object.keys(byPage).forEach(pnum=>{
    clusterBand(byPage[pnum].top).forEach(g=>topGroups.push(g));
    clusterBand(byPage[pnum].bottom).forEach(g=>botGroups.push(g));
  });

  const norm = s => s.toLowerCase().replace(/\d+/g,"#").replace(/[^\p{L}\p{N}# ]+/gu," ").replace(/\s+/g," ").trim();
  const pageNumPattern = /^[\W]*(page\s*)?#+(\s*(of|\/)\s*#+)?[\W]*$/i;
  function repeatMapFor(groups){
    const m={};
    groups.forEach(g=>{ const k=norm(g.text); if(!m[k]) m[k]=new Set(); m[k].add(g.page); });
    return m;
  }
  const topRepeat=repeatMapFor(topGroups), botRepeat=repeatMapFor(botGroups);

  const bodyFS = rawLines.filter(l=>{
    const frac=1-(l.y/(l.pageHeight||792));
    return frac>TOP_FRAC && frac<1-BOT_FRAC;
  }).map(l=>l.fontSize).filter(f=>f>0).sort((a,b)=>a-b);
  const medianFS = bodyFS.length ? bodyFS[Math.floor(bodyFS.length/2)] : 0;

  function classify(g, repeatMap, isBottom){
    if(!g.text) return "body";
    const k=norm(g.text);
    const repeated = repeatMap[k] && repeatMap[k].size>=2;
    const looksLikePageNum = g.text.split(/\s+/).length<=8 && pageNumPattern.test(norm(g.text));
    if (repeated || looksLikePageNum) return isBottom?"footer":"header";
    if (isBottom && medianFS>0 && g.fontSize>0 && g.fontSize < medianFS*0.85) return "footnote";
    return "body";
  }

  const byPageOut={};
  topGroups.forEach(g=>{ const o=(byPageOut[g.page] || (byPageOut[g.page]={top:[],bottom:[]})); if(g.text) o.top.push({text:g.text, words:g.words, role:classify(g,topRepeat,false), page:g.page, pageWidth:g.pageWidth, pageHeight:g.pageHeight}); });
  botGroups.forEach(g=>{ const o=(byPageOut[g.page] || (byPageOut[g.page]={top:[],bottom:[]})); if(g.text) o.bottom.push({text:g.text, words:g.words, role:classify(g,botRepeat,true), page:g.page, pageWidth:g.pageWidth, pageHeight:g.pageHeight}); });

  const out=[];
  pages.forEach(p=>{
    const bp=byPageOut[p]||{top:[],bottom:[]};
    bp.top.forEach(b=>out.push(b));
    const bodyLines=byPage[p]?byPage[p].body:[];
    const bodyText=bodyLines.map(lineText).join(" ").replace(/\s+/g," ").trim();
    const bodyWords=bodyLines.reduce((acc,l)=>acc.concat(lineItemsToWords(l.items, l.pageHeight)), []);
    if (bodyText) out.push({text:bodyText, words:bodyWords, role:"body", page:p});
    bp.bottom.forEach(b=>out.push(b));
  });
  return out;
}
async function parseDOCX(blob){ await ensureMammoth(); const res = await mammoth.convertToHtml({ arrayBuffer: await blob.arrayBuffer() }); return htmlToBlocks(res.value, {docx:true}); }
// resolve an href found inside archive file `fromPath` to a normalized archive path (no #fragment)
function zipPath(fromPath, href){
  href=String(href||"").split("#")[0]; if(!href) return "";
  if(/^[a-z][a-z0-9+.-]*:/i.test(href)) return "";          // http:, data:, ...
  try{ href=decodeURIComponent(href); }catch(e){}
  const base = href.startsWith("/") ? "" : fromPath.slice(0, fromPath.lastIndexOf("/")+1);
  const out=[]; (base+href).split("/").forEach(seg=>{ if(!seg||seg===".") return; if(seg==="..") out.pop(); else out.push(seg); });
  return out.join("/");
}
// a saved parse is reused only if this version of the reader would produce the same thing
const PDF_V=2;    // bump when PDF word positions change (2: widths measured per letter)
const EPUB_V=2;   // bump when EPUB reading changes (2: footnote and reference links)
const cacheUsable=(c,name)=>!!(c && c.v===PARSE_V && Array.isArray(c.blocks) && (extOf(name)!=="epub" || (c.ctx && c.ctx.epubV===EPUB_V)) &&
  (extOf(name)!=="pdf" || (c.ctx && (c.ctx.pdfV===PDF_V || c.ctx.lazy))));
async function parseEPUB(blob, onProgress, ctx){
  if(ctx) ctx.epubV=EPUB_V;
  await ensureZip();
  const zip = await JSZip.loadAsync(blob);
  const xml = (t)=>new DOMParser().parseFromString(t,"application/xml");
  const opfPath = xml(await zip.file("META-INF/container.xml").async("string")).querySelector("rootfile").getAttribute("full-path");
  const opf = xml(await zip.file(opfPath).async("string"));
  const items={}; opf.querySelectorAll("manifest > item").forEach(i=>items[i.getAttribute("id")]={ href:i.getAttribute("href"), type:i.getAttribute("media-type")||"", props:i.getAttribute("properties")||"" });
  const spine=[...opf.querySelectorAll("spine > itemref")].map(i=>i.getAttribute("idref"));
  const getFile=(path)=>zip.file(path)||zip.file(path.replace(/^\.?\//,""));
  const blocks=[], fileStart={}, anchors={}, cssCache={};
  let n=0;
  for (const idref of spine){
    n++; if(onProgress) onProgress(n/spine.length);
    const it=items[idref]; if(!it||!it.href) continue;
    const path=zipPath(opfPath, it.href);
    const f=getFile(path); if(!f) continue;
    const base=blocks.length; fileStart[path]=base;
    const htmlStr=await f.async("string");
    let css=""; const lre=/<link\b[^>]*>/gi; let lm;
    while((lm=lre.exec(htmlStr))){ const tag=lm[0]; if(!/stylesheet/i.test(tag)) continue; const hm=/href\s*=\s*["']([^"']+)["']/i.exec(tag); if(!hm) continue;
      const cp=zipPath(path, hm[1].split("#")[0]); if(!(cp in cssCache)){ const cf=getFile(cp); cssCache[cp]=cf ? await cf.async("string") : ""; } css+="\n"+cssCache[cp]; }
    const part=htmlToBlocks(htmlStr, {
      epub:true, css,
      resolveImg:(src)=>zipPath(path, src),
      onAnchor:(id,local)=>{ if(!(path+"#"+id in anchors)) anchors[path+"#"+id]=base+local; },
      resolveHref:(href)=>{
        if(!href || /^[a-z][a-z0-9+.-]*:/i.test(href)) return null;   // web / mail links: the app is offline
        const at=href.indexOf("#"), file=at<0?href:href.slice(0,at); let frag=at<0?"":href.slice(at+1);
        try{ frag=decodeURIComponent(frag); }catch(e){}
        return (file ? zipPath(path, file) : path)+"#"+frag;
      }
    });
    if (part.length) part[0].brk=true;
    for (const b of part) blocks.push(b);
  }
  for (const b of blocks){ if(!b.ln) continue;
    b.ln=b.ln.map(([k,to])=>{ let t=anchors[to]; if(t==null) t=fileStart[to.slice(0,to.lastIndexOf("#"))]; return t==null?null:[k,t]; }).filter(Boolean);
  }
  // table of contents: EPUB3 nav document, else the EPUB2 NCX
  try{
    const toc=[];
    const navItem=Object.values(items).find(i=>/\bnav\b/.test(i.props));
    const ncxItem=(opf.querySelector("spine")&&items[opf.querySelector("spine").getAttribute("toc")]) || Object.values(items).find(i=>/dtbncx/.test(i.type));
    const resolve=(from,href,title,lvl)=>{
      const path=zipPath(from, href); const frag=(String(href).split("#")[1]||"");
      let blk=null; if(frag){ try{ blk=anchors[path+"#"+decodeURIComponent(frag)]; }catch(e){} if(blk==null) blk=anchors[path+"#"+frag]; }
      if(blk==null) blk=fileStart[path];
      title=String(title||"").replace(/\s+/g," ").trim();
      if(blk!=null && title) toc.push({title, blk, lvl:Math.max(1,Math.min(3,lvl))});
    };
    if(navItem){
      const np=zipPath(opfPath, navItem.href); const nf=getFile(np);
      if(nf){
        const nd=new DOMParser().parseFromString(await nf.async("string"),"text/html");
        const nav=[...nd.querySelectorAll("nav")].find(x=>/toc/i.test(x.getAttribute("epub:type")||x.getAttribute("role")||x.id||"")) || nd.querySelector("nav");
        const walk=(ol,lvl)=>{ if(!ol) return; [...ol.children].forEach(li=>{ if(li.tagName!=="LI") return;
          const a=li.querySelector(":scope > a, :scope > span > a"); const label=li.querySelector(":scope > a, :scope > span");
          if(a) resolve(np, a.getAttribute("href")||"", a.textContent, lvl); else if(label){ /* heading without link */ }
          const sub=li.querySelector(":scope > ol"); if(sub) walk(sub, lvl+1); }); };
        if(nav) walk(nav.querySelector("ol"), 1);
      }
    }
    if(toc.length<2 && ncxItem){
      const cp=zipPath(opfPath, ncxItem.href); const cf=getFile(cp);
      if(cf){
        toc.length=0;
        const nd=xml(await cf.async("string"));
        const walk=(parent,lvl)=>{ [...parent.children].forEach(el2=>{ if(el2.localName!=="navPoint") return;
          const label=el2.querySelector(":scope > navLabel > text"); const c=el2.querySelector(":scope > content");
          if(c) resolve(cp, c.getAttribute("src")||"", label?label.textContent:"", lvl);
          walk(el2, lvl+1); }); };
        const map=nd.querySelector("navMap"); if(map) walk(map,1);
      }
    }
    toc.sort((x,y)=>x.blk-y.blk);
    const seen=new Set(); const clean=toc.filter(t=>{ const k=t.blk+"|"+t.title; if(seen.has(k)) return false; seen.add(k); return true; });
    if(ctx) ctx.toc=clean;
  }catch(e){ console.warn("toc parse failed", e); }
  return blocks;
}
/* role tagging: "body" is read aloud, anything else is shown (dimmed) but skipped.
   - DOCX: mammoth never includes header1.xml/footer1.xml content in convertToHtml's
     output, so running headers/footers are already absent -- nothing to strip there.
     Footnotes/endnotes DO come through: an inline superscript reference marker plus
     a list item near the end of the body, both carrying ids like "footnote-3" by
     mammoth's own convention. Both are tagged/stripped here.
   - EPUB: reflowable text has no page concept in this app, so headers/footers
     structurally don't apply. Footnotes are detected via the EPUB3/ARIA semantic
     markers (epub:type="noteref"/"footnote", role="doc-noteref"/"doc-footnote")
     where publishers use them -- this is best-effort, since plenty of EPUBs mark
     footnotes with nothing more than an arbitrary class name or none at all. */
/* ---- inline formatting (italic, bold, underline, strike, sup, sub, code): bit flags per word ---- */
const FMT_TAG={EM:1,I:1,CITE:1,DFN:1,VAR:1,STRONG:2,B:2,U:4,INS:4,S:8,STRIKE:8,DEL:8,SUP:16,SUB:32,CODE:64,TT:64,KBD:64,SAMP:64};
function declFmt(txt){
  let s=0,c=0; const m=String(txt||"").toLowerCase();
  m.split(";").forEach(d=>{
    const i=d.indexOf(":"); if(i<0) return; const k=d.slice(0,i).trim(), v=d.slice(i+1).replace(/!important/g,"").trim();
    if(k==="font-style"){ if(/italic|oblique/.test(v)) s|=1; else if(v==="normal") c|=1; }
    else if(k==="font-weight"){ if(/^(bold|bolder|[6-9]00)$/.test(v)) s|=2; else if(/^(normal|lighter|[1-5]00)$/.test(v)) c|=2; }
    else if(k==="text-decoration"||k==="text-decoration-line"){ if(/underline/.test(v)) s|=4; if(/line-through/.test(v)) s|=8; if(v==="none") c|=12; }
    else if(k==="vertical-align"){ if(v==="super") s|=16; else if(v==="sub") s|=32; else if(v==="baseline") c|=48; }
  });
  return {s,c};
}
const _cssFmtCache=new Map();
function parseCssFmt(css){
  if(!css) return null; let r=_cssFmtCache.get(css); if(r) return r;
  r={tag:{},cls:{},tcls:{}};
  const txt=css.replace(/\/\*[\s\S]*?\*\//g,"").replace(/@[a-z-]+[^{;]*;/gi,"");
  const re=/([^{}]+)\{([^{}]*)\}/g; let m;
  while((m=re.exec(txt))){
    const d=declFmt(m[2]); if(!d.s && !d.c) continue;
    m[1].split(",").forEach(sel=>{
      sel=sel.trim().toLowerCase(); const mm=/^([a-z][a-z0-9]*)?(?:\.([\w-]+))?$/.exec(sel); if(!mm||(!mm[1]&&!mm[2])) return;
      const put=(o,k)=>{ const e=o[k]||(o[k]={s:0,c:0}); e.s=(e.s&~d.c)|d.s; e.c=(e.c&~d.s)|d.c; };
      if(mm[1]&&mm[2]) put(r.tcls,mm[1]+"."+mm[2]); else if(mm[2]) put(r.cls,mm[2]); else put(r.tag,mm[1]);
    });
  }
  if(_cssFmtCache.size>40) _cssFmtCache.clear();
  _cssFmtCache.set(css,r); return r;
}
function htmlToBlocks(html, opts){
  opts = opts || {};
  const doc = (typeof html==="string") ? new DOMParser().parseFromString(html,"text/html") : html; // string or an already-parsed Document (MOBI sections)
  let cssText=opts.css||""; doc.querySelectorAll("style").forEach(st=>{ cssText+="\n"+st.textContent; });
  const CF=parseCssFmt(cssText);
  const fmtOf=(el,f)=>{
    let set=FMT_TAG[el.tagName]||0, clr=0; const add=(r)=>{ if(!r) return; set=(set&~r.c)|r.s; clr=(clr&~r.s)|r.c; };
    if(CF){ const tg=el.tagName.toLowerCase(); add(CF.tag[tg]); const cl=el.getAttribute("class"); if(cl) cl.split(/\s+/).forEach(c=>{ if(c){ add(CF.cls[c]); add(CF.tcls[tg+"."+c]); } }); }
    const st=el.getAttribute("style"); if(st) add(declFmt(st));
    return (f & ~clr) | set;
  };
  doc.querySelectorAll("script,style,head").forEach(n=>n.remove());

  // Strip inline footnote/endnote reference markers so a bare "1" isn't read
  // aloud mid-sentence. Uses only plain attribute selectors (no CSS namespace
  // escaping) for reliability.
  if (!opts.epub) doc.querySelectorAll('sup a[id^="footnote-ref-"], sup a[id^="endnote-ref-"], a[role="doc-noteref"]').forEach(a=>{
    const sup=a.closest("sup"); (sup||a).remove();
  });
  const SUPD="\u2070\u00b9\u00b2\u00b3\u2074\u2075\u2076\u2077\u2078\u2079";
  const linkOf=(a)=>{   // an in-book link: { to:"file#id", note:true when it is a footnote/reference marker }
    if (!opts.resolveHref || a.tagName!=="A") return null;
    const to=opts.resolveHref(a.getAttribute("href")||""); if(!to) return null;
    const mark=/^\s*[\[(]?\d{1,4}[\])]?\s*$/.test(a.textContent||"");
    const note=mark && (/noteref/i.test((a.getAttribute("epub:type")||"")+" "+(a.getAttribute("role")||"")) || !!a.closest("sup") || !!a.querySelector("sup"));
    return { to, note };
  };
  const anchorIn=(el2)=>{ if(!opts.onAnchor) return; const id=el2.id || (el2.tagName==="A" && el2.getAttribute("name")); if(id) opts.onAnchor(id, blocks.length); };

  function isFootnoteNode(n){
    if (opts.docx){
      let a=n;
      while(a){ if(a.id && /^(footnote|endnote)-/i.test(a.id)) return true; a=a.parentElement; }
    }
    if (opts.epub){
      let a=n;
      while(a){
        const et=(a.getAttribute && (a.getAttribute("epub:type")||a.getAttribute("role")))||"";
        if (/footnote/i.test(et)) return true;
        a=a.parentElement;
      }
    }
    return false;
  }

  // Structural walk: every piece of text is emitted exactly once, in document order, as
  // its own paragraph. (The old "querySelectorAll(p,li,blockquote,td…)" approach duplicated
  // text whenever blocks nested -- <li><p>, <blockquote><p>, <td><p> -- and silently dropped
  // text that sat directly in a <div> or after a <br>, which is how many converted EPUBs are built.)
  doc.querySelectorAll("nav,audio,video,object,canvas,rt,[hidden]").forEach(n=>{ if(!/footnote|endnote|rearnote/i.test(n.getAttribute("epub:type")||"")) n.remove(); });
  const BLOCK=new Set("P H1 H2 H3 H4 H5 H6 LI BLOCKQUOTE TD TH PRE DIV SECTION ARTICLE ASIDE UL OL TABLE TBODY THEAD TFOOT TR DL DT DD FIGURE FIGCAPTION HEADER FOOTER MAIN BODY FORM ADDRESS DETAILS SUMMARY CENTER HGROUP".split(" "));
  const BLOCK_SEL="p,h1,h2,h3,h4,h5,h6,li,blockquote,td,th,pre,div,section,article,aside,ul,ol,table,tr,dl,dt,dd,figure,figcaption,details,center";
  const kindFor=(tag,inherit)=>{
    if (/^H[1-6]$/.test(tag)) return "h"+tag[1];
    if (tag==="BLOCKQUOTE") return "quote";
    if (tag==="LI"||tag==="DT"||tag==="DD") return "li";
    if (tag==="PRE") return "pre";
    if (tag==="P"||tag==="DIV"||tag==="TD"||tag==="TH") return (inherit==="li"||inherit==="quote") ? inherit : undefined;
    return inherit;
  };
  const blocks=[];
  function walk(n, kind, fl){
    fl=fl||0; let run=[];
    const runText=()=>{ let t=""; for(const g of run) t+=g.t; return t; };
    const flush=()=>{
      const segs=run; run=[];
      let plain=true; for(const g of segs){ if(g.f||g.l){ plain=false; break; } }
      let t, fr=null, ln=null;
      if (plain){ t=""; for(const g of segs) t+=g.t; t=t.replace(/\s+/g," ").trim(); }
      else{
        let out="", mk=[], lk=[], prev=true;
        for(const g of segs){ const x=g.t; for(let i=0;i<x.length;i++){ const ch=x.charCodeAt(i); const sp=(ch===32||ch===10||ch===9||ch===13||ch===12||ch===160||ch===0x2009||ch===0x200a||ch===0x2003||ch===0x2002);
          if(sp){ if(!prev){ out+=" "; mk.push(g.f); lk.push(null); prev=true; } } else {
            let ch2=x[i], f=g.f;
            if(g.l && g.l.note){ const d=ch2.charCodeAt(0)-48; if(d>=0&&d<=9){ ch2=SUPD[d]; f&=~16; if(prev && out && !(lk[lk.length-1]) && SUPD.indexOf(ch2)>=0){ out=out.slice(0,-1); mk.pop(); lk.pop(); } } }
            out+=ch2; mk.push(f); lk.push(g.l||null); prev=false; } } }
        if(out.endsWith(" ")){ out=out.slice(0,-1); mk.pop(); lk.pop(); }
        t=out;
        if (t){   // per-word flag = the formatting most of its letters carry
          fr=[]; let pos=0, tk=0, runS=-1, runF=0;
          const parts=t.split(" ");
          for(const w of parts){
            let to=null; for(let i=0;i<w.length;i++){ if(lk[pos+i]){ to=lk[pos+i].to; break; } }
            if(to) (ln||(ln=[])).push([tk,to]);
            let best=0, cnt={}, bc=-1;
            for(let i=0;i<w.length;i++){ const f=mk[pos+i]; cnt[f]=(cnt[f]||0)+1; if(cnt[f]>bc){ bc=cnt[f]; best=f; } }
            pos+=w.length+1;
            if(best!==runF){ if(runF) fr.push([runS,tk,runF]); runS=tk; runF=best; }
            tk++;
          }
          if(runF) fr.push([runS,tk,runF]);
          if(!fr.length) fr=null;
        }
      }
      if (!t) return;
      const blk={ text:t, role: isFootnoteNode(n) ? "footnote" : "body" };
      if (kind) blk.kind=kind;
      if (fr) blk.fl=fr;
      if (ln) blk.ln=ln;
      blocks.push(blk);
    };
    const inl=(c,f,l)=>{
      const f2=fmtOf(c,f); l=linkOf(c)||l;
      c.childNodes.forEach(x=>{
        if (x.nodeType===3) run.push({t:x.nodeValue,f:f2,l});
        else if (x.nodeType===1){ anchorIn(x); if (x.tagName==="BR") run.push({t:" ",f:f2}); else inl(x,f2,l); }
      });
    };
    n.childNodes.forEach(c=>{
      if (c.nodeType===3){ run.push({t:c.nodeValue,f:fl}); return; }
      if (c.nodeType!==1) return;
      const tag=c.tagName;
      if (opts.onAnchor && (c.id || (tag==="A" && c.getAttribute("name")))){ if (BLOCK.has(tag)) flush(); anchorIn(c); }
      if (tag==="IMG" || (tag.toLowerCase()==="svg")){
        let src=""; let alt="";
        if (tag==="IMG"){ src=c.getAttribute("src")||""; alt=c.getAttribute("alt")||""; const w=parseInt(c.getAttribute("width"),10), h=parseInt(c.getAttribute("height"),10); if ((w&&w<48)||(h&&h<48)) return; }
        else { const im=c.querySelector("image"); if (im) src=im.getAttribute("xlink:href")||im.getAttribute("href")||""; }
        if (src){
          const ref = /^data:image\//i.test(src) ? src : (opts.resolveImg ? opts.resolveImg(src) : "");
          if (ref){ flush(); blocks.push({ img:ref, alt, role:"body" }); }
        }
        return;
      }
      if (tag==="HR"){ flush(); return; }
      if (tag==="BR"){
        // a <br> mid-sentence (hard-wrapped lines from converted books) is just a space;
        // after a finished sentence, a short line (verse) or a doubled <br> it ends the paragraph
        const cur=runText().replace(/\s+/g," ").trim();
        if (!cur || cur.length<45 || /[.!?\u2026:;"\u201d\u2019)\]]$/.test(cur) || (c.previousSibling && c.previousSibling.nodeName==="BR")) flush(); else run.push({t:" ",f:fl});
        return;
      }
      if (BLOCK.has(tag) || (c.querySelector && c.querySelector(BLOCK_SEL+",img,svg"))){ flush(); walk(c, kindFor(tag, kind), fmtOf(c, fl)); }
      else inl(c, fl);
    });
    flush();
  }
  if (doc.body) walk(doc.body, undefined, fmtOf(doc.body,0));
  if (!blocks.length){ const t=(doc.body?doc.body.textContent:"").replace(/\s+/g," ").trim(); if(t) blocks.push({text:t, role:"body"}); }
  return blocks;
}
/* ---------- v2 formats: TXT / Markdown / FB2 / HTML / MOBI / comics ---------- */
function decodeBytes(buf, hint){
  const u8=new Uint8Array(buf);
  if(u8[0]===0xEF&&u8[1]===0xBB&&u8[2]===0xBF) return new TextDecoder("utf-8").decode(u8.subarray(3));
  if(u8[0]===0xFF&&u8[1]===0xFE) return new TextDecoder("utf-16le").decode(u8.subarray(2));
  if(u8[0]===0xFE&&u8[1]===0xFF) return new TextDecoder("utf-16be").decode(u8.subarray(2));
  if(hint){ try{ return new TextDecoder(hint).decode(u8); }catch(e){} }
  try{ return new TextDecoder("utf-8",{fatal:true}).decode(u8); }
  catch(e){ return new TextDecoder("windows-1252").decode(u8); }
}
// Light Markdown -> plain-text blocks: drops syntax characters so they aren't read aloud.
function markdownToBlocks(text){
  const blocks=[]; let para=[]; let inFence=false;
  const flush=()=>{ const t=para.join(" ").replace(/\s+/g," ").trim(); if(t) blocks.push({text:t,role:"body"}); para=[]; };
  const inline=(l)=>l
    .replace(/!\[([^\]]*)\]\([^)]*\)/g,"$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g,"$1")
    .replace(/\[([^\]]+)\]\[[^\]]*\]/g,"$1")
    .replace(/<(https?:[^>]+)>/g,"$1")
    .replace(/<\/?[a-zA-Z][^>]*>/g,"")
    .replace(/`+([^`]*)`+/g,"$1")
    .replace(/(\*\*|__)(.+?)\1/g,"$2")
    .replace(/(^|[\s(])(\*|_)(?=\S)(.+?)(?<=\S)\2(?=$|[\s).,;:!?])/g,"$1$3")
    .replace(/~~(.+?)~~/g,"$1");
  for(const raw of text.replace(/\r\n?/g,"\n").split("\n")){
    if(/^\s*(```|~~~)/.test(raw)){ flush(); inFence=!inFence; continue; }
    if(inFence){ const t=raw.trim(); if(t) blocks.push({text:t,role:"body"}); continue; }
    let l=raw.trim();
    if(!l){ flush(); continue; }
    if(/^([-*_]\s*){3,}$/.test(l)||/^(=+|-+)$/.test(l)) { flush(); continue; }   // rules / setext underlines
    if(/^\[[^\]]+\]:\s*\S+/.test(l)) continue;                                      // reference link definitions
    if(/^\|?[\s:|-]+\|?$/.test(l) && l.includes("-")) continue;                      // table separator rows
    const heading=/^#{1,6}\s+/.test(l);
    l=l.replace(/^#{1,6}\s+/,"").replace(/\s+#+\s*$/,"").replace(/^(>\s*)+/,"");
    const item=/^([-*+]|\d+[.)])\s+/.test(l);
    l=l.replace(/^([-*+]|\d+[.)])\s+/,"").replace(/^\[[ xX]\]\s+/,"");
    if(l.startsWith("|")||l.includes(" | ")) l=l.replace(/\|/g," ");
    l=inline(l);
    if(heading||item){ flush(); const t=l.replace(/\s+/g," ").trim(); if(t) blocks.push({text:t,role:"body"}); }
    else para.push(l);
  }
  flush(); return blocks;
}
function plainTextToBlocks(text){
  text=text.replace(/\r\n?/g,"\n");
  let parts=text.split(/\n[ \t]*\n+/).map(x=>x.replace(/\s+/g," ").trim()).filter(Boolean);
  if(parts.length<=1 && text.split("\n").filter(l=>l.trim()).length>3)   // no blank lines at all: one block per line
    parts=text.split("\n").map(x=>x.trim()).filter(Boolean);
  return parts.map(t=>({text:t,role:"body"}));
}
async function parseTextFile(blob, ext){
  const text=decodeBytes(await blob.arrayBuffer());
  return (ext==="md"||ext==="markdown") ? markdownToBlocks(text) : plainTextToBlocks(text);
}
async function parseHTMLFile(blob){ return htmlToBlocks(decodeBytes(await blob.arrayBuffer()), {}); }
async function parseFB2(blob){
  const buf=await blob.arrayBuffer();
  const head=new TextDecoder("latin1").decode(new Uint8Array(buf,0,Math.min(300,buf.byteLength)));
  const m=/encoding=["']([\w-]+)["']/i.exec(head);
  const d=new DOMParser().parseFromString(decodeBytes(buf, m&&m[1]),"application/xml");
  if(d.getElementsByTagName("parsererror").length) throw new Error("This FB2 file is not valid XML.");
  [...d.getElementsByTagName("a")].forEach(a=>{ if(a.getAttribute("type")==="note") a.remove(); }); // inline note markers
  const blocks=[];
  [...d.getElementsByTagName("body")].forEach(body=>{
    const notes=(body.getAttribute("name")||"")==="notes";
    body.querySelectorAll("p,v").forEach(n=>{
      const t=(n.textContent||"").replace(/\s+/g," ").trim(); if(t) blocks.push({text:t, role:notes?"footnote":"body"});
    });
  });
  return blocks;
}
async function parseMOBI(blob){
  const mod=await ensureMobi();
  const unzlib=async(u8)=>{ const ds=new DecompressionStream("deflate"); const w=ds.writable.getWriter(); w.write(u8); w.close();
    return new Uint8Array(await new Response(ds.readable).arrayBuffer()); };
  const mobi=new mod.MOBI({unzlib}); let book;
  try{ book=await mobi.open(blob); }
  catch(e){ throw new Error("Could not read this MOBI/AZW file ("+(e&&e.message||e)+")."); }
  if(mobi.headers && mobi.headers.palmdoc && mobi.headers.palmdoc.encryption>0)
    throw new Error("This book is DRM-protected and cannot be read.");
  const blocks=[];
  for(const sec of (book.sections||[])){
    let d; try{ d=await sec.createDocument(); }catch(e){ continue; }
    for(const b of htmlToBlocks(d,{})) blocks.push(b);
  }
  return blocks;
}

/* Comics / image archives (CBZ, CBR, ZIP, RAR). Pages are shown as images; reading aloud needs OCR. */
const IMG_RE=/\.(jpe?g|png|gif|webp|bmp|avif)$/i;
const naturalCmp=(a,b)=>a.localeCompare(b,undefined,{numeric:true,sensitivity:"base"});
const comicCache={id:null, entries:null};
const imgMime=(n)=>{ const e=extOf(n); return e==="jpg"?"image/jpeg":"image/"+e; };
async function loadComicEntries(doc, onProgress){
  if(comicCache.id===doc.id && comicCache.entries) return comicCache.entries;
  const head=new Uint8Array(await doc.blob.slice(0,8).arrayBuffer());
  const isRar=head[0]===0x52&&head[1]===0x61&&head[2]===0x72&&head[3]===0x21; // "Rar!"
  let entries=[];
  if(isRar){
    const U=await ensureUnrar();
    const data=new Uint8Array(await doc.blob.arrayBuffer());
    const wasm=b64bytes("unrar-wasm");
    const ex=await U.createExtractorFromData({wasmBinary: wasm.buffer, data});
    const names=[...ex.getFileList().fileHeaders].filter(h=>!h.flags.directory && IMG_RE.test(h.name) && !/(^|\/)(__MACOSX|\._)/.test(h.name)).map(h=>h.name).sort(naturalCmp);
    const byName=new Map(); let n=0;
    for(const f of ex.extract({files:names}).files){
      // the bundled unrar build yields the bytes directly as `extraction`; newer builds wrap them as `extraction.data`
      const bytes=f.extraction && (f.extraction.data || (f.extraction instanceof Uint8Array ? f.extraction : null));
      if(bytes) byName.set(f.fileHeader.name, new Blob([bytes],{type:imgMime(f.fileHeader.name)}));
      if(onProgress) onProgress(++n/Math.max(1,names.length));
    }
    entries=names.filter(nm=>byName.has(nm)).map(nm=>({name:nm, getBlob:()=>Promise.resolve(byName.get(nm))}));
  } else {
    await ensureZip(); const zip=await JSZip.loadAsync(doc.blob);
    const files=[]; zip.forEach((path,f)=>{ if(!f.dir && IMG_RE.test(path) && !/(^|\/)(__MACOSX|\._)/.test(path)) files.push(f); });
    files.sort((a,b)=>naturalCmp(a.name,b.name));
    entries=files.map(f=>({name:f.name, getBlob:()=>f.async("blob").then(b=>b.type?b:new Blob([b],{type:imgMime(f.name)}))}));
  }
  if(!entries.length) throw new Error("No page images were found in this archive.");
  comicCache.id=doc.id; comicCache.entries=entries;
  return entries;
}
// Presents image pages through the small subset of the pdf.js page API that the reader and OCR use.
async function openImageBook(doc, onProgress){
  const entries=await loadComicEntries(doc, onProgress);
  const cache=new Map();
  const bmp=async(n)=>{
    if(cache.has(n)) return cache.get(n);
    const b=await createImageBitmap(await entries[n-1].getBlob());
    cache.set(n,b);
    if(cache.size>6){ const k=cache.keys().next().value; try{ cache.get(k).close(); }catch(e){} cache.delete(k); }
    return b;
  };
  return {
    numPages:entries.length, lazyDims:true,
    async getPage(n){
      const b=await bmp(n);
      return {
        getViewport:({scale})=>({width:b.width*scale, height:b.height*scale}),
        render:({canvasContext,viewport})=>({promise:Promise.resolve().then(()=>{ canvasContext.drawImage(b,0,0,viewport.width,viewport.height); })})
      };
    },
    destroy(){ cache.forEach(b=>{ try{ b.close(); }catch(e){} }); cache.clear(); }
  };
}
async function openPageSource(doc){
  if(isComicExt(extOf(doc.name))) return openImageBook(doc);
  await ensurePdf(); return pdfjsLib.getDocument({ data: await doc.blob.arrayBuffer() }).promise;
}
async function parseComic(doc, onProgress, ctx){
  const entries=await loadComicEntries(doc, onProgress);
  if(ctx){ ctx.pages=entries.length; ctx.comic=true; }
  return []; // no text until OCR is run
}

async function parseDoc(doc, onProgress, ctx){
  const ext = extOf(doc.name);
  if (ext==="pdf") return parsePDF(doc.blob,onProgress,ctx);
  if (ext==="docx") return parseDOCX(doc.blob);
  if (ext==="epub") return parseEPUB(doc.blob,onProgress,ctx);
  if (["mobi","azw","azw3","prc"].includes(ext)) return parseMOBI(doc.blob);
  if (ext==="fb2") return parseFB2(doc.blob);
  if (["txt","md","markdown"].includes(ext)) return parseTextFile(doc.blob, ext);
  if (["html","htm","xhtml"].includes(ext)) return parseHTMLFile(doc.blob);
  if (isComicExt(ext)) return parseComic(doc, onProgress, ctx);
  throw new Error("Unsupported file type: ."+ext);
}

/* ---------- OCR (fully embedded, self-contained worker — no network) ----------
   Tesseract's worker normally fetches its WASM core (via importScripts) and the
   language model (via fetch) from URLs. Here we prepend a shim to the worker that
   intercepts both and serves them from base64 baked into the worker itself, so
   nothing is ever requested over the network. */
/* Detects a vertical whitespace gutter near the horizontal center of a
   rendered page image, indicating a 2-column layout. Returns the gutter's
   x-coordinate (px) to split on, or null for single-column (or anything
   ambiguous -- deliberately conservative, since a wrong split is worse than
   no split). Tesseract's own automatic column detection is not used for
   ordering: it's known to sometimes read straight across both columns by
   row instead of down one column then the other, which is exactly the
   failure this works around. */
// A word consisting entirely of Devanagari combining marks (matras, virama,
// anusvara, visarga, candrabindu, and related vowel-sign variants) can never
// legally stand alone -- these always attach to a preceding consonant/vowel.
// If word-boundary detection (gap-based in the text-layer path, or
// Tesseract's own segmentation in the OCR path) wrongly splits one off, it
// ends up as its own entry in Reader.words[] -- and since the TTS utterance
// is built by joining words with a space, that space gets spoken aloud as a
// syllable break. This merges any such stray mark into the previous word,
// extending its bounding box to cover both when position data is present.
const DEVANAGARI_PURE_MARK = /^[\u0900-\u0903\u093A\u093C\u093E-\u094D\u0951-\u0957\u0962\u0963]+$/;
function mergeStandaloneDevanagariMarks(words){
  const out=[];
  for (const w of words){
    const str = (w.str!==undefined) ? w.str : w.text;
    if (out.length && str && DEVANAGARI_PURE_MARK.test(str)){
      const prev = out[out.length-1];
      if (prev.str!==undefined) prev.str += str; else prev.text += str;
      if (prev.x!=null && w.x!=null){
        const left=Math.min(prev.x, w.x), right=Math.max(prev.x+prev.w, w.x+w.w);
        const top=Math.min(prev.y, w.y), bot=Math.max(prev.y+prev.h, w.y+w.h);
        prev.x=left; prev.w=right-left; prev.y=top; prev.h=bot-top;
      }
    } else {
      out.push(Object.assign({}, w));
    }
  }
  return out;
}

function detectColumnGutter(canvas){
  try{
    const ctx = canvas.getContext("2d");
    const w = canvas.width, h = canvas.height;
    const yStart = Math.floor(h*0.12), yEnd = Math.floor(h*0.88); // skip likely header/footer bands
    const bandH = Math.max(1, yEnd-yStart);
    const img = ctx.getImageData(0, yStart, w, bandH).data;
    const colDensity = new Float32Array(w);
    const rowStep = Math.max(1, Math.floor(bandH/300)); // sample ~300 rows for speed
    let sampledRows = 0;
    for (let y=0; y<bandH; y+=rowStep){
      sampledRows++;
      const rowOff = y*w*4;
      for (let x=0; x<w; x++){
        const idx = rowOff + x*4;
        const lum = (img[idx]+img[idx+1]+img[idx+2])/3;
        if (lum < 180) colDensity[x] += 1; // count "ink" pixels per column
      }
    }
    if (!sampledRows) return null;
    for (let x=0;x<w;x++) colDensity[x] /= sampledRows;

    // Look for the widest contiguous blank band within the middle third of the page.
    const searchStart = Math.floor(w*0.35), searchEnd = Math.floor(w*0.65);
    const DENSITY_THRESH = 0.01;
    let bestStart=-1, bestEnd=-1, bestLen=0, curStart=-1;
    for (let x=searchStart; x<=searchEnd; x++){
      if (colDensity[x] < DENSITY_THRESH){ if(curStart===-1) curStart=x; }
      else { if(curStart!==-1){ const len=x-curStart; if(len>bestLen){bestLen=len;bestStart=curStart;bestEnd=x;} curStart=-1; } }
    }
    if (curStart!==-1){ const len=searchEnd-curStart; if(len>bestLen){bestLen=len;bestStart=curStart;bestEnd=searchEnd;} }

    const MIN_GUTTER_PX = Math.max(8, Math.floor(w*0.008));
    const MAX_GUTTER_PX = Math.floor((searchEnd-searchStart)*0.6); // too wide = probably sparse/blank page, not a real gutter
    if (bestLen < MIN_GUTTER_PX || bestLen > MAX_GUTTER_PX) return null;

    // Require real ink density just outside both sides of the candidate gutter,
    // confirming there's actually a column of text on each side (not just a
    // stray gap on a sparsely-filled page).
    const sideSample = 40, MIN_SIDE_DENSITY = 0.03;
    let leftD=0, ln=0; for(let x=Math.max(0,bestStart-sideSample); x<bestStart; x++){ leftD+=colDensity[x]; ln++; }
    let rightD=0, rn=0; for(let x=bestEnd; x<Math.min(w,bestEnd+sideSample); x++){ rightD+=colDensity[x]; rn++; }
    leftD = ln?leftD/ln:0; rightD = rn?rightD/rn:0;
    if (leftD<MIN_SIDE_DENSITY || rightD<MIN_SIDE_DENSITY) return null;

    return Math.floor((bestStart+bestEnd)/2);
  } catch(e){ return null; }
}
function cropCanvas(src, sx, sy, sw, sh){
  const c = el("canvas"); c.width=sw; c.height=sh;
  c.getContext("2d").drawImage(src, sx, sy, sw, sh, 0, 0, sw, sh);
  return c;
}

const OCR_OUT = { text:true, blocks:true };
const OCR = {
  cancel:false, _workerURL:null, _langBytesEng:null, _langBytesHin:null,
  _buildWorkerURL(){
    if (this._workerURL) return this._workerURL;
    const coreB64 = document.getElementById("tess-core").textContent.trim();
    const langEngB64 = document.getElementById("tess-lang").textContent.trim();
    const langHinB64 = document.getElementById("tess-lang-hin").textContent.trim();
    const workerText = b64text("tess-worker");
    const shim =
      'var __CORE_B64="' + coreB64 + '";\n' +
      'var __LANG_ENG_B64="' + langEngB64 + '";\n' +
      'var __LANG_HIN_B64="' + langHinB64 + '";\n' +
      '(function(){\n' +
      'function _t(b){var s=atob(b),n=s.length,a=new Uint8Array(n);for(var i=0;i<n;i++)a[i]=s.charCodeAt(i);return new TextDecoder("utf-8").decode(a);}\n' +
      'function _b(b){var s=atob(b),n=s.length,a=new Uint8Array(n);for(var i=0;i<n;i++)a[i]=s.charCodeAt(i);return a;}\n' +
      'var _imp=self.importScripts.bind(self);\n' +
      'self.importScripts=function(){for(var i=0;i<arguments.length;i++){if(typeof arguments[i]==="string"&&/tesseract-core/.test(arguments[i])){(0,eval)(_t(__CORE_B64));return;}}return _imp.apply(self,arguments);};\n' +
      'var _f=self.fetch?self.fetch.bind(self):null;\n' +
      'self.fetch=function(u,o){try{var s=(typeof u==="string")?u:(u&&u.url);' +
      'if(s&&/hin\\.traineddata/.test(s)){return Promise.resolve(new Response(_b(__LANG_HIN_B64),{status:200,headers:{"Content-Type":"application/octet-stream"}}));}' +
      'if(s&&/eng\\.traineddata/.test(s)){return Promise.resolve(new Response(_b(__LANG_ENG_B64),{status:200,headers:{"Content-Type":"application/octet-stream"}}));}' +
      '}catch(e){}return _f?_f(u,o):Promise.reject(new Error("network disabled"));};\n' +
      '})();\n';
    this._workerURL = blobURL(shim + workerText);
    return this._workerURL;
  },
  async run(doc, onProgress, langOrder){
    this.cancel = false;
    if (!this._langBytesEng) this._langBytesEng = b64bytes("tess-lang");
    if (!this._langBytesHin) this._langBytesHin = b64bytes("tess-lang-hin");
    const langBytesEng = this._langBytesEng, langBytesHin = this._langBytesHin;

    // Also cover the case where the language model is requested from the main thread.
    // Routes by matching the language code in the filename -- NOT a blind single-blob
    // return -- since eng+hin loads two separate trained-data files.
    const origFetch = self.fetch ? self.fetch.bind(self) : null;
    self.fetch = function(u, o){
      try{
        const s=(typeof u==="string")?u:(u&&u.url);
        if(s && /hin\.traineddata/.test(s)) return Promise.resolve(new Response(langBytesHin,{status:200}));
        if(s && /eng\.traineddata/.test(s)) return Promise.resolve(new Response(langBytesEng,{status:200}));
      }catch(e){}
      return origFetch ? origFetch(u,o) : Promise.reject(new Error("network disabled"));
    };

    let worker, pdfSrcRef=null;
    try{
      const pdf = await openPageSource(doc); pdfSrcRef=pdf;
      const comic = isComicExt(extOf(doc.name));
      await ensureTess(); worker = await Tesseract.createWorker(langOrder||"hin+eng", 1, {
        workerPath: this._buildWorkerURL(), workerBlobURL:false,
        corePath:"core", langPath:"lang", gzip:true,
        logger:(m)=>{ if(m.status==="recognizing text") onProgress && onProgress({ frac:m.progress }); }
      });
      // Devanagari-specific tuning recommended by the hin.traineddata file itself
      // (visible as embedded config text) but not applied by default. Most
      // importantly: pageseg_devanagari_split_strategy splits the shirorekha
      // (the connecting head-stroke across Devanagari letters) before
      // recognition -- without it, conjunct clusters are a well-documented
      // source of garbled Hindi output. tessedit_char_blacklist(1) is
      // deliberately NOT set here, unlike the file's own Hindi-only
      // recommendation -- this worker does combined eng+hin recognition, and
      // blacklisting "1" would break English/numeral recognition in mixed
      // documents (page numbers, amounts, dates).
      try{
        await worker.setParameters({
          pageseg_devanagari_split_strategy: 1,
          segment_nonalphabetic_script: 1,
          tosp_old_to_method: "T",
          tosp_old_to_constrain_sp_kn: "T",
          tosp_old_sp_kn_th_factor: "4.0",
          tosp_only_small_gaps_for_kern: "T",
          tosp_use_pre_chopping: "T",
          classify_misfit_junk_penalty: "0.125",
          merge_fragments_in_matrix: "F"
        });
      }catch(e){ /* non-fatal: recognition still runs with defaults if this fails */ }
      const blocks=[];
      let lastPage=0;
      for (let p=1;p<=pdf.numPages;p++){
        if (this.cancel) break;
        onProgress && onProgress({ page:p, pages:pdf.numPages, frac:0 });
        const page=await pdf.getPage(p);
        const vp1=page.getViewport({scale:1});
        // Image pages are already raster: never upscale much (memory), and cap huge scans.
        const scale = comic ? Math.min(2, Math.max(0.5, 2200/vp1.width)) : Math.min(3.5, Math.max(1.5, 2200/vp1.width));
        const vp=page.getViewport({scale});
        const pageHeightPts=vp1.height;
        const canvas=el("canvas"); canvas.width=vp.width; canvas.height=vp.height;
        const cx=canvas.getContext("2d",{willReadFrequently:true});
        await page.render({canvasContext:cx, viewport:vp}).promise;
        const gutterX = detectColumnGutter(canvas);

        // Converts Tesseract's word bboxes (canvas pixel space, top-down,
        // possibly relative to a cropped column) into the same top-down
        // PDF-point-scaled space used by the text-layer extraction path.
        function wordsFromResult(res, xOffsetPx){
          // tesseract.js 5+/6 only returns word boxes inside data.blocks (and only when asked for them)
          let raw = (res && res.data && Array.isArray(res.data.words)) ? res.data.words : null;
          if (!raw && res && res.data && Array.isArray(res.data.blocks)){
            raw=[]; res.data.blocks.forEach(bl=>(bl.paragraphs||[]).forEach(pa=>(pa.lines||[]).forEach(li=>(li.words||[]).forEach(w=>raw.push(w)))));
          }
          if (!raw || !raw.length) return null; // signals "no word-level data available"
          const out=[];
          raw.forEach(w=>{
            if (!w || !w.text || !w.bbox) return;
            const t=w.text.trim(); if(!t) return;
            const x0=(w.bbox.x0+xOffsetPx)/scale, x1=(w.bbox.x1+xOffsetPx)/scale;
            const y0=w.bbox.y0/scale, y1=w.bbox.y1/scale;
            out.push({str:t, x:x0, y:y0, w:Math.max(0.5,x1-x0), h:Math.max(0.5,y1-y0)});
          });
          return out;
        }

        let pageText, pageWords=null;
        if (gutterX != null){
          const left = cropCanvas(canvas, 0, 0, gutterX, canvas.height);
          const right = cropCanvas(canvas, gutterX, 0, canvas.width-gutterX, canvas.height);
          const leftRes = await worker.recognize(left, {}, OCR_OUT);
          const rightRes = await worker.recognize(right, {}, OCR_OUT);
          pageText = leftRes.data.text + "\n\n" + rightRes.data.text;
          const lw=wordsFromResult(leftRes,0), rw=wordsFromResult(rightRes,gutterX);
          if (lw && rw) pageWords = lw.concat(rw);
        } else {
          const res = await worker.recognize(canvas, {}, OCR_OUT);
          pageText = res.data.text;
          pageWords = wordsFromResult(res, 0);
        }

        if (pageWords && pageWords.length){
          // Match OCR'd words back to text-derived paragraphs by position in
          // reading order: cut a new block every time as many words have
          // been consumed as that paragraph contains. Assumes Tesseract's
          // data.words is in the same order/count as data.text tokenizes to
          // -- true in the normal case; a mismatch (e.g. an unusual
          // hyphenation) only misaligns the highlight box for that one
          // paragraph, not the read-aloud text itself, and never carries
          // past a page boundary since this resets every page.
          let wi=0;
          pageText.split(/\n{2,}/).forEach(par=>{
            const t=par.replace(/\s+/g," ").trim(); if(!t) return;
            const n=t.split(/\s+/).filter(Boolean).length;
            let slice=pageWords.slice(wi, wi+n); wi+=n;
            slice=mergeStandaloneDevanagariMarks(slice);
            const mergedText=slice.map(w=>w.str).join(" ") || t;
            blocks.push({text:mergedText, words:slice, page:p, role:"body"});
          });
        } else {
          pageText.split(/\n{2,}/).forEach(par=>{ const t=par.replace(/\s+/g," ").trim(); if(t) blocks.push({text:t, page:p, role:"body"}); });
        }
        lastPage=p;
      }
      return { blocks, pages: lastPage };
    } finally {
      if (origFetch) self.fetch = origFetch;
      if (worker) { try{ await worker.terminate(); }catch(e){} }
      try{ if(pdfSrcRef && pdfSrcRef.destroy) pdfSrcRef.destroy(); }catch(e){}
    }
  }
};

/* ---------- reader model ---------- */
function fmtCls(f){ return (f&1?" fi":"")+(f&2?" fb":"")+(f&4?" fu":"")+(f&8?" fs":"")+(f&16?" fsup":"")+(f&32?" fsub":"")+(f&64?" fc":"")+(f&128?" flink":""); }
class TextWord{
  constructor(text, skip, bi){ this.text=text; this.skip=skip; this.b=bi; this._s=null; }
  get span(){ const B=Reader.blocks[this.b]; if(B && !B.done) Reader._mat(B); return this._s; }
}
const Reader = {
  words:[], sentStart:[], sentEnd:[], starts:[], pageStartWord:{}, totalPages:0, bodyWordCount:0,
  mode:"text", pdfProxy:null, pageWrappers:{}, pageDisplayScale:{}, pagePtWidth:{}, pagePtHeight:{}, _io:null,

  // Text view. Every word needs to be addressable, but a real <span> per word (150k+ DOM
  // nodes for a normal novel) made opening a book take many seconds and every tap laggy.
  // So paragraphs start as ONE text node; a paragraph's per-word <span>s are created the
  // first time anything asks a word for its .span (the getter below) or when it scrolls
  // near the screen. Span metrics are identical to plain text, so layout never shifts.
  // paragraph as plain text (one text node, or a few for formatted runs): the cheap resting state
  _plain(B, toks){
    const p=B.p; if(!toks){ toks=[]; for(let k=0;k<B.n;k++) toks.push(this.words[B.first+k].text); }
    p.textContent=""; B.tn=null;
    if (!B.f){ p.textContent=toks.join(" "); return; }
    const f=B.f; B.tn=[]; let acc=0, k=0;
    const addT=(txt)=>{ const n=document.createTextNode(txt); p.appendChild(n); B.tn.push({n, s:acc}); acc+=txt.length; };
    while(k<toks.length){
      let e=k+1; while(e<toks.length && f[e]===f[k]) e++;
      const seg=toks.slice(k,e).join(" ");
      if (k>0) addT(" ");
      if (f[k]){ const sp=el("span",fmtCls(f[k]).trim()); const n=document.createTextNode(seg); sp.appendChild(n); p.appendChild(sp); B.tn.push({n, s:acc}); acc+=seg.length; }
      else addT(seg);
      k=e;
    }
  },
  // go back to the resting state (drops the per-word spans); long sessions otherwise pile up tens of thousands of nodes
  _unmat(B){
    if (!B.done) return; B.done=false;
    for (let k=0;k<B.n;k++){ const w=this.words[B.first+k]; if (w) w._s=null; }
    this._plain(B);
    HL.refresh(B);
  },
  prune(){
    const L=this._matList; if(!L || L.length<70) return;
    const paged=typeof Pager!=="undefined" && Pager.on, W=window.innerWidth, H=window.innerHeight;
    const keep=[]; let drop=0; const limit=L.length-40;
    if (!paged && this.blocks.length){   // scroll mode: two paragraph bisections instead of measuring every paragraph
      const H2=window.innerHeight; const lo=Math.max(0,Reading._blkSearch(r=>r.bottom>-2*H2)-1), hi=Reading._blkSearch(r=>r.top>3*H2);
      for (let i=0;i<L.length;i++){
        const B=L[i]; if(!B.done) continue;
        const p=B.p;
        if (i>=limit || (B.bi>=lo && B.bi<=hi) || !p.isConnected || p.querySelector('[class*="hl-"],.note-icon,.speaking,.sel-preview,.searchhit')) keep.push(B); else { this._unmat(B); drop++; }
      }
      this._matList=keep; return drop;
    }
    for (let i=0;i<L.length;i++){
      const B=L[i]; if(!B.done) continue;
      if (i>=limit){ keep.push(B); continue; }
      const p=B.p; let busy = !p.isConnected || p.querySelector('[class*="hl-"],.note-icon,.speaking,.sel-preview,.searchhit');
      if (!busy){ const r=p.getBoundingClientRect(); busy = paged ? (r.right>-2.5*W && r.left<3.5*W) : (r.bottom>-2*H && r.top<3*H); }
      if (busy) keep.push(B); else { this._unmat(B); drop++; }
    }
    this._matList=keep; return drop;
  },
  _mat(B){
    if (B.done) return; B.done=true; (this._matList||(this._matList=[])).push(B);
    const p=B.p, words=this.words; p.textContent="";
    const frag=document.createDocumentFragment();
    for (let k=0;k<B.n;k++){
      if (k>0) frag.appendChild(document.createTextNode(" "));
      const w=words[B.first+k]; const span=el("span","w"+(B.f?fmtCls(B.f[k]):"")); span.textContent=w.text; span.dataset.i=B.first+k; w._s=span; frag.appendChild(span);
    }
    p.appendChild(frag);
    HL.refresh(B);
  },
  // horizontal position of a word measured from the left edge of #content, WITHOUT creating its
  // <span> (creating spans dirties layout, and in paged mode that re-flows every column of the book)
  wordLeft(i){
    const w=this.words[i]; if(!w) return 0;
    const c=$("#content").getBoundingClientRect().left;
    if(w._s) return w._s.getBoundingClientRect().left-c;
    const B=this.blocks[w.b]; if(!B) return 0;
    if(B.done){ const s=w._s; return s ? s.getBoundingClientRect().left-c : 0; }
    if(!B.offs){ const o=new Int32Array(B.n); let acc=0; for(let k=0;k<B.n;k++){ o[k]=acc; acc+=this.words[B.first+k].text.length+1; } B.offs=o; }
    let tn=B.p.firstChild; if(!tn) return 0;
    const k=i-B.first; let off=B.offs[k]; const len=w.text.length;
    if(B.tn){ for(const t of B.tn){ if(off>=t.s && off<t.s+t.n.length){ tn=t.n; off-=t.s; break; } } }
    const r=document.createRange(); try{ r.setStart(tn,off); r.setEnd(tn,Math.min(off+len, tn.length)); }catch(e){ return 0; }
    const rc=r.getClientRects()[0]||r.getBoundingClientRect();
    return rc.left-c;
  },
  // make sure the paragraph under a screen point has its word spans (needed for press-to-select)
  matAtPoint(x,y){
    const h=document.elementFromPoint(x,y); const p=h&&h.closest&&h.closest("#content p"); if(p&&p._B&&!p._B.done) this._mat(p._B);
  },
  imgLoader:null,
  // EPUB pictures live inside the zip: unpack each one only when it comes near the screen
  setImageSource(doc){
    if (this._imgUrls){ this._imgUrls.forEach(u=>{ try{ URL.revokeObjectURL(u); }catch(e){} }); }
    this._imgUrls=[]; this.imgLoader=null;
    if (extOf(doc.name)!=="epub") return;
    let zp=null; const cache=new Map();
    const types={png:"image/png",jpg:"image/jpeg",jpeg:"image/jpeg",gif:"image/gif",webp:"image/webp",svg:"image/svg+xml",bmp:"image/bmp"};
    this.imgLoader=(path)=>{
      if (cache.has(path)) return cache.get(path);
      const pr=(async()=>{
        await ensureZip(); if(!zp) zp=JSZip.loadAsync(doc.blob); const zip=await zp;
        const f=zip.file(path)||zip.file(path.replace(/^\//,"")); if(!f) throw new Error("missing image");
        const buf=await f.async("uint8array");
        const url=URL.createObjectURL(new Blob([buf],{type:types[path.split(".").pop().toLowerCase()]||"image/jpeg"}));
        this._imgUrls.push(url); return url;
      })();
      cache.set(path,pr); return pr;
    };
  },
  // Scroll mode: paragraphs sit in groups of 40 that the browser can skip as a whole. Thousands of
  // individually watched paragraphs made every frame slow on long books.
  group(){
    const c=$("#content"); if(!this.blocks.length || c.querySelector(":scope > .cvg")) return;
    const kids=Array.prototype.slice.call(c.children), groups=[]; let g=null, n=0, bi=0;
    for(const k of kids){
      if(!g || n>=40){ g={ el:el("div","cvg"), lo:bi, hi:bi-1 }; groups.push(g); n=0; c.appendChild(g.el); }
      g.el.appendChild(k); n++; if(k._B) g.hi=bi++;
    }
    this.groups=groups; HL.refreshAll();
  },
  ungroup(){
    const c=$("#content"); let did=false;
    c.querySelectorAll(":scope > .cvg").forEach(g=>{ did=true; while(g.firstChild) c.insertBefore(g.firstChild,g); g.remove(); });
    this.groups=null; if(did) HL.refreshAll();
  },
  // before measuring text that may be far away: render its group, or its coordinates are only a guess
  reveal(node){
    const g=node && node.closest && node.closest(".cvg"); if(!g) return;
    g.style.contentVisibility="visible"; clearTimeout(g._rv); g._rv=setTimeout(()=>{ g.style.contentVisibility=""; },900);
  },
  render(blocks, opts){
    this.mode="text";
    this._teardownPdf();
    opts = opts || {};
    this.groups=null;
    const content=$("#content"); content.innerHTML="";
    HL.clear(); this.words=[]; this.sentStart=[]; this.sentEnd=[]; this.starts=[]; this.blocks=[]; this.blockWord=[]; this._matList=[];
    this.pageStartWord={}; this.totalPages=0; this.bodyWordCount=0;
    if (this._iio){ this._iio.disconnect(); this._iio=null; }
    this._iio = new IntersectionObserver((entries)=>{
      for (const e of entries){ if (e.isIntersecting){ this._iio.unobserve(e.target); this.loadFigure(e.target); } }
    }, { root:$("#reader"), rootMargin:"300% 300% 300% 300%" });
    const frag=document.createDocumentFragment(); this._figs=[];
    let lastPage=null;
    blocks.forEach((raw,bi)=>{
      this.blockWord[bi]=this.words.length;
      const b = (typeof raw==="string") ? {text:raw, role:"body"} : raw;
      const role=b.role||"body";
      if (b.img){   // picture: shown in place, no words, loaded lazily
        const fig=el("figure","k-img"); const im=el("img"); im.alt=b.alt||""; im.decoding="async"; fig.appendChild(im); fig._src=b.img;
        frag.appendChild(fig); this._figs.push(fig); return;
      }
      const hasWords = Array.isArray(b.words) && b.words.length>0;
      if (!hasWords && !(b.text||"").trim()) return;
      if (b.page!=null){
        if (b.page!==lastPage){ if(this.pageStartWord[b.page]==null) this.pageStartWord[b.page]=this.words.length; lastPage=b.page; }
        if (b.page>this.totalPages) this.totalPages=b.page;
      }
      const p=el("p"); if(role!=="body") p.className="aux"; if(b.kind) p.classList.add("k-"+b.kind);
      const toks = hasWords ? b.words.map(w=>w.str) : b.text.split(/\s+/).filter(Boolean);
      if (!toks.length) return;
      const bk=this.blocks.length, B={p, first:this.words.length, n:toks.length, done:false, kind:b.kind||"", bi:bk};
      this.blocks.push(B); p._B=B;
      const skip = role!=="body";
      for (let k=0;k<toks.length;k++) this.words.push(new TextWord(toks[k], skip, bk));
      if (!skip) this.bodyWordCount+=toks.length;
      if (Array.isArray(b.fl) && b.fl.length){   // formatted paragraph: italic/bold runs are real elements from the start, so they show even before word spans exist
        const f=new Uint8Array(toks.length); b.fl.forEach(r=>{ for(let q=r[0];q<r[1]&&q<f.length;q++) f[q]=r[2]; });
        B.f=f;
      }
      if (b.brk) B.brk=true;
      if (b.ln && b.ln.length){   // in-book links: word -> target paragraph
        B.ln=new Map(b.ln);
        if(!B.f) B.f=new Uint8Array(toks.length);
        for(const k of B.ln.keys()) if(k<B.f.length) B.f[k]|=128;
      }
      this._plain(B, toks);
      this.words[this.words.length-1].blockEnd=true;
      frag.appendChild(p);
    });
    if (opts.totalPages && opts.totalPages>this.totalPages) this.totalPages=opts.totalPages;
    content.appendChild(frag); this._sd=true;
    if (!(typeof Pager!=="undefined" && Pager.on)) this.group();
    this._figs.forEach(f=>this._iio.observe(f));
  },
  loadFigure(fig){
    if (fig._loaded) return; fig._loaded=true;
    const im=fig.firstChild, src=fig._src;
    const done=()=>{ fig.classList.add("loaded");
      const w=im.naturalWidth, h=im.naturalHeight;
      if (h && (h<=160 || (w/h>=4 && h<=300))){ fig.classList.add("small"); if(typeof Pager!=="undefined" && Pager.on) Pager.reflowSoon(); }
    };
    im.onload=done; im.onerror=()=>{ fig.classList.add("broken"); };
    if (/^data:/i.test(src)){ im.src=src; return; }
    if (!this.imgLoader){ fig.classList.add("broken"); return; }
    this.imgLoader(src).then(u=>{ im.src=u; }).catch(()=>fig.classList.add("broken"));
  },

  // Renders the PDF as real page images (like any other PDF viewer) with a
  // highlight box overlaid at the current word's position, instead of
  // reflowing extracted text into styled paragraphs. Text is still extracted
  // in the background (already done by the time this is called) purely to
  // drive speech and highlighting.
  async renderPdf(blocks, doc, opts){
    opts = opts || {};
    this.mode="pdf";
    this._teardownPdf();
    const content=$("#content"); content.innerHTML="";
    this.words=[]; this.sentStart=[]; this.sentEnd=[]; this.starts=[];
    this.pageStartWord={}; this.totalPages=0; this.bodyWordCount=0;
    this.pageWrappers={}; this.pageDisplayScale={}; this.pagePtWidth={}; this.pagePtHeight={};

    let lastPage=null;
    blocks.forEach(raw=>{
      const b = (typeof raw==="string") ? {text:raw, role:"body"} : raw;
      const text=b.text||""; if(!text) return;
      const role=b.role||"body";
      if (b.page!=null){
        if (b.page!==lastPage){ if(this.pageStartWord[b.page]==null) this.pageStartWord[b.page]=this.words.length; lastPage=b.page; }
        if (b.page>this.totalPages) this.totalPages=b.page;
      }
      if (Array.isArray(b.words) && b.words.length){
        b.words.forEach(w=>{
          this.words.push({text:w.str, page:b.page, x:w.x, y:w.y, w:w.w, h:w.h, skip: role!=="body"});
          if (role==="body") this.bodyWordCount++;
        });
      } else {
        // No position data for this block (e.g. an OCR page where
        // word-level output wasn't available) -- still read normally, just
        // without a highlight box for these specific words.
        text.split(/\s+/).filter(Boolean).forEach(tok=>{
          this.words.push({text:tok, page:b.page, x:null, y:null, w:null, h:null, skip: role!=="body"});
          if (role==="body") this.bodyWordCount++;
        });
      }
      if (this.words.length) this.words[this.words.length-1].blockEnd=true;
    });
    if (opts.totalPages && opts.totalPages>this.totalPages) this.totalPages=opts.totalPages;
    this._sd=true;

    this.pdfProxy = await openPageSource(doc);
    const n = Math.max(this.totalPages, this.pdfProxy.numPages||0);
    if (n>this.totalPages) this.totalPages=n;   // pages without any text still count
    const frag=document.createDocumentFragment();
    let firstDims=null; // image books: don't decode every page up front; assume page 1's shape until each page renders
    let lazyD=!!this.pdfProxy.lazyDims;
    if (!lazyD && n>12){   // most PDFs have one page size: check three pages instead of loading every page before showing the book
      try{ const ds=[]; for(const q of [1,2,3]){ const v=(await this.pdfProxy.getPage(q)).getViewport({scale:1}); ds.push(v); }
        if (ds.every(v=>Math.abs(v.width-ds[0].width)<1 && Math.abs(v.height-ds[0].height)<1)){ lazyD=true; firstDims=ds[0]; } }catch(e){}
    }
    for (let p=1;p<=n;p++){
      let vp1;
      if (lazyD && firstDims) vp1=firstDims;
      else {
        try{ vp1=(await this.pdfProxy.getPage(p)).getViewport({scale:1}); }
        catch(e){ vp1={width:612,height:792}; }
        if (lazyD) firstDims=vp1;
      }
      this.pagePtWidth[p]=vp1.width; this.pagePtHeight[p]=vp1.height;
      const wrapper=el("div","pdfpage"); wrapper.dataset.page=String(p); wrapper.dataset.rendered="0";
      wrapper.style.paddingTop=(vp1.height/vp1.width*100)+"%";
      wrapper.appendChild(el("canvas"));
      wrapper.appendChild(el("div","pdfhl"));
      const label=el("div","pdfpagenum"); label.textContent="Page "+p; wrapper.appendChild(label);
      wrapper.addEventListener("click",(e)=>{
        const canvas=wrapper.querySelector("canvas"); const rect=canvas.getBoundingClientRect();
        const scale=this.pageDisplayScale[p] || (rect.width/(this.pagePtWidth[p]||612));
        const px=(e.clientX-rect.left)/scale, py=(e.clientY-rect.top)/scale;
        const idx=this.wordIndexNearPoint(p, px, py);
        if (idx!=null) handleWordTap(idx);
      });
      this.pageWrappers[p]=wrapper;
      frag.appendChild(wrapper);
    }
    content.appendChild(frag);

    this._io = new IntersectionObserver((entries)=>{
      entries.forEach(entry=>{
        const wrapper=entry.target; const p=Number(wrapper.dataset.page);
        if (entry.isIntersecting){ if (wrapper.dataset.rendered!=="1") renderPageCanvas(wrapper,p); }
        else if (wrapper.dataset.rendered==="1"){ clearPageCanvas(wrapper); }
      });
    }, { root: $("#reader"), rootMargin: "120% 100% 120% 100%" });
    Object.values(this.pageWrappers).forEach(w=>this._io.observe(w));
  },

  _teardownPdf(){
    if (this._io){ this._io.disconnect(); this._io=null; }
    if (this.pdfProxy){ try{ this.pdfProxy.destroy(); }catch(e){} this.pdfProxy=null; }
    this.pageWrappers={};
    if (typeof Ink!=="undefined") Ink._drawing=null; // old canvases are gone with the DOM rebuild
  },

  wordIndexNearPoint(page, px, py){
    let best=null, bestDist=Infinity;
    let pi=this._pageIdx;
    if (!pi || pi.words!==this.words || pi.n!==this.words.length){
      pi=this._pageIdx={ words:this.words, n:this.words.length, m:new Map() };
      for (let i=0;i<this.words.length;i++){ const pg=this.words[i].page; let r=pi.m.get(pg); if(!r) pi.m.set(pg,[i,i]); else r[1]=i; }
    }
    const span=pi.m.get(page); if(!span) return null;
    for (let i=span[0];i<=span[1];i++){
      const w=this.words[i]; if (w.page!==page || w.x==null) continue;
      const dx=(w.x+w.w/2)-px, dy=(w.y+w.h/2)-py;
      const dist=dx*dx+dy*dy;
      if (dist<bestDist){ bestDist=dist; best=i; }
    }
    return best;
  },

  buildSentences(){
    this._sd=false; const n=this.words.length; this._ss=new Array(n); this._se=new Array(n); this._st=[];
    let start=0; const closers=/[.!?…]["'”’)\]]*$/;
    for(let i=0;i<n;i++){ const w=this.words[i];
      if(closers.test(w.text)||w.blockEnd||(i-start>=40)||i===n-1){
        for(let j=start;j<=i;j++){ this._ss[j]=start; this._se[j]=i; }
        this._st.push(start); start=i+1;
      }
    }
  },
  textFrom(a,b){ let s=""; for(let i=a;i<=b;i++){ s+=(i>a?" ":"")+this.words[i].text; } return s; },
  wordIndexForPage(n){
    if(!this.totalPages) return null;
    n=Math.max(1, Math.min(n, this.totalPages));
    if(this.pageStartWord[n]!=null) return this.pageStartWord[n];
    for(let p=n;p<=this.totalPages;p++){ if(this.pageStartWord[p]!=null) return this.pageStartWord[p]; }
    for(let p=n;p>=1;p--){ if(this.pageStartWord[p]!=null) return this.pageStartWord[p]; }
    return null;
  }
};
// Sentence boundaries are only needed for audio and a few position helpers, so they're built on first use, not while opening a book.
Object.defineProperties(Reader,{
  sentStart:{ get(){ if(this._sd) this.buildSentences(); return this._ss; }, set(v){ this._ss=v; }, configurable:true },
  sentEnd:{ get(){ if(this._sd) this.buildSentences(); return this._se; }, set(v){ this._se=v; }, configurable:true },
  starts:{ get(){ if(this._sd) this.buildSentences(); return this._st; }, set(v){ this._st=v; }, configurable:true }
});
Reader._ss=[]; Reader._se=[]; Reader._st=[]; Reader._sd=false; Reader.lazy=false;

async function renderPageCanvas(wrapper, pageNum){
  if (wrapper.dataset.rendered==="1" || wrapper.dataset.rendering==="1" || !Reader.pdfProxy) return;
  wrapper.dataset.rendering="1";
  try{
    const page = await Reader.pdfProxy.getPage(pageNum);
    const vp1 = page.getViewport({scale:1});
    Reader.pagePtWidth[pageNum]=vp1.width; Reader.pagePtHeight[pageNum]=vp1.height;
    if (Pager.on) Pager.fitWrapper(wrapper, pageNum);
    const cssWidth = wrapper.clientWidth || 800;
    const displayScale = cssWidth / vp1.width;
    Reader.pagePtWidth[pageNum]=vp1.width; Reader.pagePtHeight[pageNum]=vp1.height;
    if(!Pager.on) wrapper.style.paddingTop=(vp1.height/vp1.width*100)+"%"; else wrapper.dataset.pt=(vp1.height/vp1.width*100)+"%";
    const boost = (Pager.on && Pager.z>1) ? Pager.z : 1;
    const dpr = Math.max(1, Math.min(Math.min(2, window.devicePixelRatio||1)*boost, 3200/cssWidth)); // capped to bound memory
    const vp = page.getViewport({scale: displayScale*dpr});
    const canvas = wrapper.querySelector("canvas");
    canvas.width = Math.round(vp.width); canvas.height = Math.round(vp.height);
    await page.render({canvasContext:canvas.getContext("2d"), viewport:vp}).promise;
    try{ page.cleanup(); }catch(e){}   // let pdf.js drop its per-page caches (they pile up over a long read)
    Reader.pageDisplayScale[pageNum] = displayScale;
    wrapper.dataset.rendered="1";
    if (typeof Annot!=="undefined") Annot.items.filter(a=>a.page===pageNum).forEach(a=>Annot.renderOne(a));
    if (typeof Ink!=="undefined") Ink.redrawPage(wrapper, pageNum);
  } catch(e){ console.error("PDF page render failed", pageNum, e); }
  finally { wrapper.dataset.rendering="0"; }
}
function clearPageCanvas(wrapper){
  // Un-render pages that scroll far out of view: a book-length PDF rendered
  // fully at once would hold hundreds of full-resolution canvases in memory
  // simultaneously and crash the WebView. The wrapper's height is already
  // reserved via padding-top (set from the page's aspect ratio before any
  // rendering happens), so clearing the canvas doesn't shift scroll position.
  wrapper.querySelectorAll("canvas").forEach(c=>{ c.width=0; c.height=0; });   // the page and its drawing layer
  wrapper.querySelectorAll(".pdfannot:not(.sel-preview-pdf)").forEach(n=>n.remove());
  wrapper.dataset.rendered="0";
}

/* ---------- speech ---------- */
const Speech = {
  synth:window.speechSynthesis, playing:false, cursor:0, utter:null, voices:[],
  loadVoices(){
    this.voices=this.synth?this.synth.getVoices():[];
    const sel=$("#voiceSel");
    if(!this.voices.length){ sel.innerHTML="<option>Default</option>"; return; }
    const cur=sel.value; sel.innerHTML="";
    this.voices.forEach((v,i)=>{ const o=el("option"); o.value=i; o.textContent=`${v.name} (${v.lang})${v.default?" ★":""}`; sel.appendChild(o); });
    if(!cur){ const def=this.voices.findIndex(v=>v.default); const en=this.voices.findIndex(v=>/^en/i.test(v.lang)); sel.value=def>=0?def:(en>=0?en:0); } else sel.value=cur;
  },
  currentVoice(){ const i=parseInt($("#voiceSel").value,10); return Number.isFinite(i)?this.voices[i]:null; },
  speakFrom(wordIdx, force){
    if(!this.synth){ dlgAlert("No speech engine","This device has no text-to-speech engine available."); return; }
    this.synth.cancel();
    if(!force){
      // Silently skip past whole header/footer/footnote blocks rather than
      // reading them -- but only for automatic continuation/navigation.
      // A direct tap on that text (force=true) is still honored below.
      while(wordIdx<Reader.words.length && Reader.words[wordIdx].skip){
        wordIdx = Reader.sentEnd[wordIdx]+1;
      }
    }
    if(wordIdx>=Reader.words.length){ this.stop(true); return; }
    const endWord=Reader.sentEnd[wordIdx]; const text=Reader.textFrom(wordIdx,endWord).replace(/[\u2070\u00b9\u00b2\u00b3\u2074-\u2079]/g," ");
    const offs=[]; let acc=0;
    for(let i=wordIdx;i<=endWord;i++){ offs.push({at:acc,word:i}); acc+=Reader.words[i].text.length+1; }
    this.cursor=wordIdx;
    const u=new SpeechSynthesisUtterance(text);
    const v=this.currentVoice(); if(v){ u.voice=v; u.lang=v.lang; }
    u.rate=parseFloat($("#rate").value); u.pitch=parseFloat($("#pitch").value);
    u.onboundary=(e)=>{ if(e.name && e.name!=="word") return;
      let lo=0,hi=offs.length-1,pick=0;
      while(lo<=hi){ const mid=(lo+hi)>>1; if(offs[mid].at<=e.charIndex){ pick=mid; lo=mid+1; } else hi=mid-1; }
      highlight(offs[pick].word); this.cursor=offs[pick].word; saveProgress();
    };
    u.onend=()=>{ if(!this.playing) return; markReadUpTo(endWord); this.cursor=endWord+1; this.speakFrom(endWord+1); };
    u.onerror=(ev)=>{ if(ev.error!=="interrupted"&&ev.error!=="canceled") setStatus("Speech error: "+ev.error); };
    this.utter=u; this.synth.speak(u);
  },
  play(force){ if(Reader.lazy && ReadAloud.enabled){ ensureText().then(ok=>{ if(ok) this.play(force); }); return; }
    if(!Reader.words.length || !ReadAloud.enabled) return;
    const resuming = this.synth.paused&&this.synth.speaking;
    this.playing=true; UI.setPlaying(true); Reading.keepAwake(); showDock(true);
    if(resuming){ Follow.setOn(true); this.synth.resume(); }
    else{
      if(!force){ this.cursor=Reading.audioStartIndex(); }   // start where the reader is looking, not where audio last stopped
      Follow.setOn(true); this.speakFrom(this.cursor||0, force);
    }
    updateDockInfo(); },
  pause(){ this.playing=false; UI.setPlaying(false); Reading.keepAwake(); if(this.synth.speaking) this.synth.pause(); saveProgress(true); updateDockInfo(); Follow.setOn(true); },
  toggle(){ this.playing?this.pause():this.play(); },
  stop(finished){ this.playing=false; UI.setPlaying(false); Reading.keepAwake(); if(this.synth) this.synth.cancel(); if(finished) setStatus("Finished."); saveProgress(true); if(typeof updateDockInfo==="function") updateDockInfo(); Follow.setOn(true); },
  seekTo(wordIdx,resume){ wordIdx=Math.max(0,Math.min(wordIdx,Reader.words.length-1)); const s=Reader.sentStart[wordIdx];
    this.cursor=s; highlight(s); markReadUpTo(s-1); saveProgress(true); if(resume&&this.playing) this.speakFrom(s); },
  next(){ this.jump(Reader.sentEnd[this.cursor]+1); },
  prev(){ const cs=Reader.sentStart[this.cursor]; this.jump(cs>0?Reader.sentStart[cs-1]:0); },
  jump(wordIdx){ if(wordIdx>=Reader.words.length){ this.stop(true); return; } wordIdx=Math.max(0,wordIdx); this.cursor=wordIdx;
    highlight(wordIdx); markReadUpTo(wordIdx-1); saveProgress(true); if(this.playing) this.speakFrom(wordIdx); }
};

let lastHi=-1;
// Margins scale with the reader's actual current height so this behaves
// sensibly in both the normal layout (header/footer visible, #reader is
// shorter) and fullscreen (header/footer hidden, #reader nearly fills the
// screen) -- fixed pixel margins tuned for one don't translate to the other.
//
// Auto-scroll is coalesced through one rAF slot and only fires when the
// target actually needs to move into view. Calling el.scrollIntoView every
// single word (every ~200-500ms while reading, faster at higher speeds)
// used to start a brand-new smooth-scroll animation on top of whatever the
// previous word's scroll was still doing, which reads as a jittery, stepped
// scroll rather than one continuous glide. Coalescing to the latest target
// and skipping the call entirely when already comfortably in view fixes that.
let _scrollRAF=0, _scrollTarget=null;
function smoothScrollIntoViewIfNeeded(target){
  if(!Follow.shouldScroll()) return;
  if(Pager.on){ Pager.followTarget(target); return; }   // reading position is the user's; audio only drives the view while "follow" is on
  _scrollTarget=target;
  if(_scrollRAF) return;
  _scrollRAF=requestAnimationFrame(()=>{
    _scrollRAF=0;
    const t=_scrollTarget; _scrollTarget=null;
    if(!t || !t.isConnected) return;
    Reader.reveal(t);
    const container=t.closest("#reader")||$("#reader");
    const cr=container.getBoundingClientRect(), tr=t.getBoundingClientRect();
    const margin=Math.max(40, cr.height*0.18);
    if(tr.top<cr.top+margin || tr.bottom>cr.bottom-margin){
      t.scrollIntoView({block:"center",behavior:"smooth"});
    }
  });
}
function highlight(i){
  if(i===lastHi) return;
  if (Reader.mode==="pdf"){ highlightPdf(i); lastHi=i; return; }
  if(lastHi>=0 && Reader.words[lastHi] && Reader.words[lastHi].span) Reader.words[lastHi].span.classList.remove("speaking");
  const w=Reader.words[i];
  if(w && w.span){ w.span.classList.add("speaking"); w.span.classList.remove("read");
    smoothScrollIntoViewIfNeeded(w.span);
  }
  lastHi=i;
}
let _readMark=-1;
function markReadUpTo(i){
  if (Reader.mode==="pdf") return; // no trailing "already read" shading over a real page image
  if (!RS.dimRead){ _readMark=-1; return; }
  const W=Reader.words; if(!W.length) return;
  i=Math.min(i, W.length-1);
  // only touch words whose paragraph is already on the page; incremental from the previous mark
  const lo=Math.min(_readMark, i)+1, hi=Math.max(_readMark, i);
  for(let k=Math.max(0,lo-1);k<=hi&&k<W.length;k++){ const s=W[k]._s; if(!s) continue; if(k<=i){ s.classList.remove("speaking"); s.classList.add("read"); } else s.classList.remove("read"); }
  _readMark=i;
}
let _lastHlBox=null; // {page,left,top} of the previously shown .pdfhl box, for the snap-vs-glide decision below
function highlightPdf(i, noScroll){
  const w=Reader.words[i]; if(!w || w.page==null || w.x==null) return;
  Object.keys(Reader.pageWrappers).forEach(p=>{
    if (Number(p)!==w.page){ const hl=Reader.pageWrappers[p].querySelector(".pdfhl"); if(hl) hl.style.display="none"; }
  });
  const wrapper=Reader.pageWrappers[w.page]; if(!wrapper) return;
  const positionAndShow=()=>{
    const scale=Reader.pageDisplayScale[w.page] || (wrapper.clientWidth/(Reader.pagePtWidth[w.page]||612));
    const hl=wrapper.querySelector(".pdfhl");
    const left=w.x*scale, top=w.y*scale;
    const width=Math.max(w.w,4)*scale, height=Math.max(w.h,4)*scale;
    // A CSS-transitioned move reads as a natural, legible glide between two
    // nearby words (same line, or wrapping to the next) but as a distracting
    // box flying across the page for a big jump (a seek, skip-sentence, or
    // a tap far away) -- so those snap straight to the new spot instead of
    // animating through everything in between.
    const prev=_lastHlBox;
    const bigJump = !prev || prev.page!==w.page || Math.hypot(left-prev.left, top-prev.top) > height*4;
    // Toggled before the position changes: "noglide" turns the CSS transition
    // off so a big jump snaps instantly, and stays off until a later small
    // move re-enables it -- so a run of big jumps (fast seeking) never
    // animates either.
    hl.classList.toggle("noglide", bigJump);
    hl.style.left=left+"px"; hl.style.top=top+"px";
    hl.style.width=width+"px"; hl.style.height=height+"px";
    hl.style.display="block";
    _lastHlBox={page:w.page,left,top};
    if(!noScroll) smoothScrollIntoViewIfNeeded(hl);
  };
  if (wrapper.dataset.rendered==="1") positionAndShow();
  else renderPageCanvas(wrapper, w.page).then(positionAndShow);
}

let _saveT=0;
const _autoFin=new Set();
function saveProgress(force){
  if(UI.activeId==null) return;
  if(!Reader.words.length){
    if(!Reading.imageOnly() || Reading.statId!==UI.activeId) return;
    const now=Date.now(); if(!force && now-_saveT<2500) return; _saveT=now;
    const pg=Reading.pageNow(), tp=Reader.totalPages||1;
    DB.setMeta(UI.activeId,{ page:pg, progress:pg-1, wordCount:tp, lastOpened:now });
    if(tp>2 && pg>=tp && !_autoFin.has(UI.activeId)){ _autoFin.add(UI.activeId); DB.setMeta(UI.activeId,{finished:true,finishedAt:now}); toast("Finished — nice! (marked in your library)"); }   // pct = (page-1)/(pages-1) in the shelf maths
    return;
  }
  const now=Date.now(); if(!force && now-_saveT<2500) return; _saveT=now;
  if(!_autoFin.has(UI.activeId) && Reader.words.length>200 && Reading.pos>=Reader.words.length*0.985){ _autoFin.add(UI.activeId); DB.setMeta(UI.activeId,{finished:true,finishedAt:now}); toast("Finished — nice! (marked in your library)"); }
  DB.setMeta(UI.activeId,{ progress:Reading.pos, audioPos:Speech.cursor, wordCount:Reader.words.length, lastOpened:now });
}

const UI = {
  activeId:null,
  setPlaying(on){ $("#playIcon").innerHTML=on?'<path d="M6 5h4v14H6zM14 5h4v14h-4z"/>':'<path d="M8 5v14l11-7z"/>'; $("#playBtn").title=on?"Pause":"Play"; },
  enableControls(on){
    const ttsOn = on && (typeof ReadAloud==="undefined" || ReadAloud.enabled);
    ["#playBtn","#prevBtn","#nextBtn","#voiceSel","#rate","#pitch"].forEach(s=>{ const e=$(s); if(e) e.disabled=!ttsOn || (Reader.lazy && (s==="#prevBtn"||s==="#nextBtn")); });
    $("#seek").disabled=!on; // scrubbing/position-marking still works without read-aloud
    if(typeof updateDockInfo==="function") updateDockInfo();
  },
  updateSeek(){ /* the reading position drives the progress UI now: see Reading.update */ },
  refreshLibrary(){ return Shelf.render(); }
};

/* ---------- backup & restore: everything in one file (books, folders, highlights, notes, ink, settings, reading stats) ---------- */
/* ---- streaming ZIP (STORE) writer/reader: a library can be many GB, so nothing here may hold more than a small buffer in memory ---- */
const _crcT=(()=>{ const t=new Uint32Array(256); for(let n=0;n<256;n++){ let c=n; for(let k=0;k<8;k++) c=c&1?0xEDB88320^(c>>>1):c>>>1; t[n]=c>>>0; } return t; })();
function _crc(c,u8){ for(let i=0;i<u8.length;i++) c=_crcT[(c^u8[i])&255]^(c>>>8); return c; }
function _dosTime(d){ return { t:(d.getHours()<<11)|(d.getMinutes()<<5)|(d.getSeconds()>>1), d:((d.getFullYear()-1980)<<9)|((d.getMonth()+1)<<5)|d.getDate() }; }
let MAX_PART=1.6*1024*1024*1024;   // each backup file stays well under the 4 GB zip limit; bigger libraries are split into parts
class ZipOut{
  constructor(sink){ this.sink=sink; this.off=0; this.ents=[]; this.enc=new TextEncoder(); const x=_dosTime(new Date()); this.dt=x.t; this.dd=x.d; }
  async _w(u8){ await this.sink.write(u8); this.off+=u8.length; }
  async _local(name){
    const nb=this.enc.encode(name), h=new Uint8Array(30+nb.length), v=new DataView(h.buffer);
    v.setUint32(0,0x04034b50,true); v.setUint16(4,20,true); v.setUint16(6,0x0808,true); v.setUint16(8,0,true);
    v.setUint16(10,this.dt,true); v.setUint16(12,this.dd,true); v.setUint16(26,nb.length,true); h.set(nb,30);
    const ent={name:nb, off:this.off, crc:0, size:0}; await this._w(h); return ent;
  }
  async _done(ent){
    ent.crc=(ent.crc^0xFFFFFFFF)>>>0; const d=new Uint8Array(16), v=new DataView(d.buffer);
    v.setUint32(0,0x08074b50,true); v.setUint32(4,ent.crc,true); v.setUint32(8,ent.size,true); v.setUint32(12,ent.size,true);
    await this._w(d); this.ents.push(ent);
  }
  async addBytes(name,u8){ const e=await this._local(name); e.crc=_crc(0xFFFFFFFF,u8); e.size=u8.length; await this._w(u8); await this._done(e); }
  async addBlob(name,blob,onBytes){
    if(blob.size>=0xFFFFFFFF) throw new Error("A single book is larger than 4 GB.");
    const e=await this._local(name); e.crc=0xFFFFFFFF; const STEP=1024*1024;
    for(let o=0;o<blob.size;o+=STEP){ const u=new Uint8Array(await blob.slice(o,Math.min(blob.size,o+STEP)).arrayBuffer()); e.crc=_crc(e.crc,u); e.size+=u.length; await this._w(u); if(onBytes) onBytes(u.length); }
    await this._done(e);
  }
  async finish(){
    const cdOff=this.off; let n=0;
    for(const e of this.ents){
      const h=new Uint8Array(46+e.name.length), v=new DataView(h.buffer);
      v.setUint32(0,0x02014b50,true); v.setUint16(4,20,true); v.setUint16(6,20,true); v.setUint16(8,0x0808,true); v.setUint16(10,0,true);
      v.setUint16(12,this.dt,true); v.setUint16(14,this.dd,true); v.setUint32(16,e.crc,true); v.setUint32(20,e.size,true); v.setUint32(24,e.size,true);
      v.setUint16(28,e.name.length,true); v.setUint32(42,e.off,true); h.set(e.name,46); await this._w(h); n++;
    }
    const cdSize=this.off-cdOff, t=new Uint8Array(22), v=new DataView(t.buffer);
    v.setUint32(0,0x06054b50,true); v.setUint16(8,n,true); v.setUint16(10,n,true); v.setUint32(12,cdSize,true); v.setUint32(16,cdOff,true);
    await this._w(t);
  }
}
async function zipOpen(file){   // reads only the directory at the end; entries are lazy slices of the file
  const size=file.size, tl=Math.min(size,65557+22); if(size<22) return null;
  const tail=new Uint8Array(await file.slice(size-tl).arrayBuffer()); let p=tail.length-22;
  while(p>=0 && !(tail[p]===0x50&&tail[p+1]===0x4b&&tail[p+2]===5&&tail[p+3]===6)) p--;
  if(p<0) return null;
  const dv=new DataView(tail.buffer,tail.byteOffset), n=dv.getUint16(p+10,true), cdSize=dv.getUint32(p+12,true), cdOff=dv.getUint32(p+16,true);
  if(n===0xFFFF||cdOff===0xFFFFFFFF||cdOff+cdSize>size) return null;
  const cd=new Uint8Array(await file.slice(cdOff,cdOff+cdSize).arrayBuffer()), cv=new DataView(cd.buffer), dec=new TextDecoder(), ents={}; let q=0;
  for(let i=0;i<n;i++){
    if(cv.getUint32(q,true)!==0x02014b50) return null;
    const method=cv.getUint16(q+10,true), csize=cv.getUint32(q+20,true), nl=cv.getUint16(q+28,true), el=cv.getUint16(q+30,true), cl=cv.getUint16(q+32,true), lho=cv.getUint32(q+42,true);
    ents[dec.decode(cd.subarray(q+46,q+46+nl))]={method,csize,lho}; q+=46+nl+el+cl;
  }
  const blob=async(name)=>{
    const e=ents[name]; if(!e) return null; if(e.method!==0) throw new Error("This backup uses an unsupported compression.");
    const lh=new DataView(await file.slice(e.lho,e.lho+30).arrayBuffer()); const st=e.lho+30+lh.getUint16(26,true)+lh.getUint16(28,true);
    return file.slice(st,st+e.csize);
  };
  return { has:(n)=>!!ents[n], blob, async text(name){ const b=await blob(name); return b?await b.text():null; } };
}
const Backup = {
  FORMAT:"loudreader-backup", VER:1,
  async make(){
    const ids=(await DB.allDocs()).map(d=>d.id), stamp=(()=>{ const d=new Date(); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); })();
    const created=Date.now(), results=[]; let part=0, z=null, sink=null, docs=[], done=0, books=0, bytes=0, total=0;
    for(const d of await DB.allDocs()) total+=d.size||0;
    const fname=()=>"LoudReader-backup-"+stamp+(part>1?"-part"+part:"")+".lrbackup";
    const open=async()=>{ part++; sink=await Native.openWriter(fname(),"application/octet-stream", part>1); if(!sink) throw new Error("Couldn't create the backup file. Check free storage."); z=new ZipOut(sink); docs=[]; };
    const close=async(first)=>{
      const data={format:this.FORMAT, version:this.VER, created, part, docs,
        meta:first?await DB.getAllOf("meta"):[], annotations:first?await DB.getAllOf("annotations"):[], ink:first?await DB.getAllOf("ink"):[]};
      await z.addBytes("data.json", new TextEncoder().encode(JSON.stringify(data)));
      await z.finish(); const r=await sink.close(); if(!r||!r.ok) throw new Error("The file couldn't be written. Check free storage."); results.push({name:fname(), size:z.off, uri:r.uri, notes:data.annotations.length});
    };
    await open(); let firstPart=true, lastYield=Date.now();
    try{
    for(let i=0;i<ids.length;i++){
      const d=await DB.getDoc(ids[i]); if(!d) continue;
      const {blob,...rest}=d; const sz=blob?blob.size:0;
      if(z.off>0 && docs.length && z.off+sz+4096>MAX_PART){ await close(firstPart); firstPart=false; await open(); }
      docs.push(rest); books++;
      if(blob) await z.addBlob("books/"+d.id, blob, (n)=>{ bytes+=n; if(Date.now()-lastYield>400){ lastYield=Date.now(); setStatus("Backing up… "+(i+1)+" of "+ids.length+" books · "+Math.round(bytes/1048576)+(total?" of "+Math.round(total/1048576):"")+" MB"); } });
      setStatus("Backing up… "+(i+1)+" of "+ids.length+" books · "+Math.round(bytes/1048576)+(total?" of "+Math.round(total/1048576):"")+" MB");
      await new Promise(r=>setTimeout(r,0));
    }
    await close(firstPart);
    }catch(e){ try{ sink&&sink.abort&&sink.abort(); }catch(_){} throw e; }
    return {results, books, notes:results.reduce((a,r)=>a+r.notes,0), size:results.reduce((a,r)=>a+r.size,0)};
  },
  async backup(){
    closeMoreMenu();
    if(this._busy) return; this._busy=true;
    try{
      const r=await this.make(); setStatus("");
      await dlgAlert("Backup saved", r.books+" book"+(r.books===1?"":"s")+", "+r.notes+" highlight/note"+(r.notes===1?"":"s")+" and your settings ("+(r.size/1048576).toFixed(1)+" MB)"+(Native.has?" saved to Downloads/LoudReader":(Native.desktop&&r.results[0]&&r.results[0].uri?" saved to "+r.results[0].uri:""))+(r.results.length>1?" in "+r.results.length+" files — keep them together; when restoring, select all of them at once.":"."));
    }catch(e){ setStatus(""); if(!(e&&e.message==="__cancel__")) await dlgAlert("Backup failed",String(e&&e.message||e)); }
    finally{ this._busy=false; }
  },
  restorePick(){ closeMoreMenu(); const inp=$("#backupInput"); inp.value=""; inp.click(); },
  async restore(files){
    files=Array.from(files||[]).sort((a,b)=>a.name.localeCompare(b.name)); if(!files.length) return;
    if(this._busy) return; this._busy=true;
    try{
      let mode=null, added=0, notes=0, totalBooks=0; const have=new Set((await DB.allDocs()).map(d=>d.id));
      for(let fi=0;fi<files.length;fi++){
        const file=files[fi]; setStatus("Reading backup"+(files.length>1?" "+(fi+1)+" of "+files.length:"")+"…");
        let Z=await zipOpen(file), readText, getBlob;
        if(Z){ readText=(n)=>Z.text(n); getBlob=(n)=>Z.blob(n); }
        else { await ensureZip(); const zip=await JSZip.loadAsync(file); readText=async(n)=>{ const f=zip.file(n); return f?await f.async("string"):null; }; getBlob=async(n)=>{ const f=zip.file(n); return f?await f.async("blob"):null; }; }
        const jt=await readText("data.json"); if(!jt) throw new Error("\""+file.name+"\" isn't a BuX backup file.");
        const data=JSON.parse(jt);
        if(data.format!==this.FORMAT) throw new Error("\""+file.name+"\" isn't a BuX backup file.");
        if(data.version>this.VER) throw new Error("This backup was made by a newer version of the app. Update the app first.");
        if(!mode){
          mode=await dlgChoose("Restore from backup"+(files.length>1?" ("+files.length+" files)":"")+" — "+data.docs.length+" book"+(data.docs.length===1?"":"s")+(files.length>1?" in the first file":""),[
            {label:"Merge with my current library",value:"merge"},
            {label:"Replace everything with the backup",value:"replace",danger:true}]);
          if(!mode){ setStatus(""); return; }
          if(mode==="replace"){ if(!await dlgConfirm("Replace everything?","Your current books, highlights and settings will be erased and replaced by the backup. This can’t be undone.","Replace")){ setStatus(""); return; }
            for(const st of ["docs","lib","meta","annotations","ink","parsed","covers","text"]) await DB.clearOf(st); have.clear(); }
        }
        let i=0; totalBooks+=data.docs.length;
        for(const d of data.docs){
          i++; setStatus("Restoring… "+i+" of "+data.docs.length+" books"+(files.length>1?" (file "+(fi+1)+" of "+files.length+")":""));
          if(have.has(d.id)) continue;
          const blob=await getBlob("books/"+d.id); if(!blob) continue;
          await DB.putDoc(Object.assign({},d,{blob})); have.add(d.id); added++;
          await new Promise(r=>setTimeout(r,0));
        }
        for(const m of data.meta){ if(mode==="merge" && m.id!==Theme.SETTINGS_ID){ const cur=await DB.getMeta(m.id); if(cur){ if((cur.readSecs||0)>=(m.readSecs||0)) continue; } } await DB.putOf("meta",m); }
        for(const a of data.annotations){ await DB.putOf("annotations",a); notes++; }
        for(const k of data.ink) await DB.putOf("ink",k);
      }
      setStatus("");
      await dlgAlert("Restore complete", added+" book"+(added===1?"":"s")+" added, "+notes+" highlights/notes and your settings restored. The app will now reload.");
      location.reload();
    }catch(e){ setStatus(""); await dlgAlert("Restore failed",String(e&&e.message||e)); }
    finally{ this._busy=false; }
  }
};
$("#backupBtn").onclick=()=>Backup.backup();
$("#restoreBtn").onclick=()=>Backup.restorePick();
$("#backupInput").addEventListener("change",(e)=>{ const f=e.target.files; if(f&&f.length) Backup.restore(f); });

/* ---------- offline dictionary (WordNet 3.1, compiled by tools/dict/make_dict.py) ---------- */
const Dict = {
  txt:null, starts:null, loading:null,
  async load(){
    if(this.txt) return;
    if(!this.loading) this.loading=(async()=>{
      const bytes=b64bytes("dict-wn"); const ds=new DecompressionStream("gzip"); const w=ds.writable.getWriter(); w.write(bytes); w.close();
      const buf=await new Response(ds.readable).arrayBuffer(); const t=new TextDecoder("utf-8").decode(buf);
      const st=[0]; let p=-1; while((p=t.indexOf("\n",p+1))!==-1 && p+1<t.length) st.push(p+1);
      this.txt=t; this.starts=st;
    })();
    await this.loading;
  },
  _entry(w){
    const t=this.txt, st=this.starts; let lo=0, hi=st.length-1;
    while(lo<=hi){
      const mid=(lo+hi)>>1, s=st[mid], tab=t.indexOf("\t",s), key=t.substring(s,tab);
      if(key===w){ const e=t.indexOf("\n",tab); return t.substring(tab+1, e<0?t.length:e); }
      if(key<w) lo=mid+1; else hi=mid-1;
    }
    return null;
  },
  IRR:{ was:"be",were:"be",is:"be",are:"be",am:"be",been:"be",being:"be",had:"have",has:"have",did:"do",does:"do",done:"do",went:"go",gone:"go",goes:"go",saw:"see",seen:"see",took:"take",taken:"take",gave:"give",given:"give",came:"come",made:"make",said:"say",got:"get",gotten:"get",knew:"know",known:"know",thought:"think",told:"tell",found:"find",felt:"feel",left:"leave",kept:"keep",began:"begin",begun:"begin",ran:"run",wrote:"write",written:"write",brought:"bring",bought:"buy",sold:"sell",stood:"stand",heard:"hear",met:"meet",sat:"sit",spoke:"speak",spoken:"speak",rose:"rise",risen:"rise",fell:"fall",fallen:"fall",grew:"grow",grown:"grow",drew:"draw",drawn:"draw",ate:"eat",eaten:"eat",drank:"drink",drunk:"drink",sang:"sing",sung:"sing",swam:"swim",flew:"fly",flown:"fly",threw:"throw",thrown:"throw",broke:"break",broken:"break",chose:"choose",chosen:"choose",wore:"wear",worn:"wear",slept:"sleep",lost:"lose",built:"build",sent:"send",spent:"spend",lay:"lie",lain:"lie",led:"lead",held:"hold",paid:"pay",taught:"teach",caught:"catch",fought:"fight",sought:"seek",won:"win",hid:"hide",hidden:"hide",forgot:"forget",forgotten:"forget",children:"child",men:"man",women:"woman",feet:"foot",teeth:"tooth",mice:"mouse",geese:"goose",people:"person",lives:"life",wives:"wife",knives:"knife",leaves:"leaf",wolves:"wolf",better:"good",best:"good",worse:"bad",worst:"bad",more:"many",most:"many",less:"little",least:"little" },
  candidates(w){
    const out=[w]; const add=(x)=>{ if(x && x.length>1 && out.indexOf(x)<0) out.push(x); };
    if(this.IRR[w]) add(this.IRR[w]);
    const e=(suf,rep)=>{ if(w.length>suf.length+1 && w.endsWith(suf)) add(w.slice(0,-suf.length)+rep); };
    e("ies","y"); e("ves","f"); e("ves","fe"); e("ses","s"); e("xes","x"); e("zes","z"); e("ches","ch"); e("shes","sh"); e("men","man"); e("s","");
    e("ied","y"); e("ed",""); e("ed","e"); e("ing",""); e("ing","e");
    if(/([b-df-hj-np-tv-z])\1(ed|ing)$/.test(w)) add(w.replace(/([b-df-hj-np-tv-z])\1(ed|ing)$/,"$1"));
    e("est",""); e("est","e"); e("er",""); e("er","e"); e("ier","y"); e("iest","y"); e("ly",""); e("ily","y"); e("ness",""); e("ment",""); e("'s",""); e("s'","");
    if(/([b-df-hj-np-tv-z])\1(er|est)$/.test(w)) add(w.replace(/([b-df-hj-np-tv-z])\1(er|est)$/,"$1"));
    return out;
  },
  clean(q){ return String(q||"").toLowerCase().replace(/[’‘`]/g,"'").replace(/^[^a-z0-9]+|[^a-z0-9]+$/g,"").trim(); },
  async find(q){
    await this.load(); const w=this.clean(q); if(!w) return null;
    const hits=[];
    for(const c of this.candidates(w)){ const e=this._entry(c); if(e){ hits.push({ word:c, form:c!==w?w:null, raw:e }); if(hits.length>=2) break; } }
    return hits.length?hits:null;
  },
  suggest(q){
    const w=this.clean(q); if(!w||!this.txt) return [];
    const t=this.txt, st=this.starts; let lo=0, hi=st.length-1;
    while(lo<hi){ const mid=(lo+hi)>>1; const key=t.substring(st[mid], t.indexOf("\t",st[mid])); if(key<w) lo=mid+1; else hi=mid; }
    const out=[]; const pre=w.slice(0,Math.max(2,w.length-2));
    for(let i=Math.max(0,lo-3); i<st.length && out.length<6; i++){ const key=t.substring(st[i], t.indexOf("\t",st[i])); if(key.startsWith(pre) && key!==w) out.push(key); else if(key>pre+"￿") break; }
    return out;
  },
  POSN:{n:"noun",v:"verb",adj:"adjective",adv:"adverb"},
  async show(q){
    const card=$("#dictCard"), body=$("#dictBody"), inp=$("#dictIn");
    card.hidden=false; inp.value=q||""; body.innerHTML='<div class="dnone">Loading dictionary…</div>';
    if(!q){ body.innerHTML='<div class="dnone">Type a word and tap Look up.</div>'; setTimeout(()=>inp.focus(),60); return; }
    await this.render(q);
  },
  async render(q){
    const body=$("#dictBody"); const rs=await this.find(q); body.innerHTML="";
    if(!rs){
      const d=el("div","dnone"); d.textContent="No entry for “"+this.clean(q)+"”."; body.appendChild(d);
      const sg=this.suggest(q); if(sg.length){ const w=el("div","dsug"); sg.forEach(x=>{ const b=el("button"); b.textContent=x; b.onclick=()=>{ $("#dictIn").value=x; this.render(x); }; w.appendChild(b); }); body.appendChild(w); }
      return;
    }
    rs.forEach((r,ri)=>this._renderOne(body,r,ri));
    body.scrollTop=0;
  },
  _renderOne(body,r,ri){
    const h=el("div","dw"); h.textContent=r.word; if(ri) h.style.marginTop="22px"; body.appendChild(h);
    if(r.form){ const f=el("div","dform"); f.textContent="“"+r.form+"” is a form of “"+r.word+"”"; body.appendChild(f); }
    const by={}; const order=[];
    r.raw.split("¦").forEach(s=>{ const [pos,df,ex,sy]=s.split("|"); if(!by[pos]){ by[pos]=[]; order.push(pos); } by[pos].push({df,ex,sy}); });
    order.forEach(pos=>{
      const tag=el("span","dpos"); tag.textContent=this.POSN[pos]||pos; body.appendChild(tag);
      const ol=el("ol"); by[pos].forEach(x=>{ const li=el("li"); li.appendChild(document.createTextNode(x.df));
        if(x.ex){ const e=el("span","dex"); e.textContent="“"+x.ex+"”"; li.appendChild(e); }
        if(x.sy){ const y=el("span","dsyn"); y.innerHTML="<b>Also:</b> "; y.appendChild(document.createTextNode(x.sy.split(",").join(", "))); li.appendChild(y); }
        ol.appendChild(li); }); body.appendChild(ol);
    });
  },
  hide(){ $("#dictCard").hidden=true; }
};
$("#dictGo").onclick=()=>Dict.render($("#dictIn").value);
$("#dictIn").addEventListener("keydown",(e)=>{ if(e.key==="Enter"){ e.preventDefault(); Dict.render($("#dictIn").value); $("#dictIn").blur(); } });
$("#dictClose").onclick=()=>Dict.hide();
$("#dictCard").addEventListener("click",(e)=>{ if(e.target.id==="dictCard") Dict.hide(); });
$("#dictMenuBtn").onclick=()=>{ closeMoreMenu(); Dict.show(""); };

/* ---------- book covers: pulled out of the file once, kept as a small JPEG ---------- */
const COVER_V=1;
const Covers = {
  map:new Map(), loaded:false, queue:[], running:false,
  async load(){ if(this.loaded) return; try{ (await DB.allCovers()).forEach(c=>this.map.set(c.id,c)); }catch(e){} this.loaded=true; },
  url(id){ const c=this.map.get(id); return (c && c.img) ? c.img : null; },
  tried(id){ const c=this.map.get(id); return !!(c && c.v>=COVER_V); },
  // shrink any image blob to a ~240px-wide JPEG data URL
  async shrink(blob){
    let bmp; try{ bmp=await createImageBitmap(blob); }catch(e){ return null; }
    try{
      if(bmp.width<40 || bmp.height<60) return null;
      const k=Math.min(1, 240/bmp.width, 360/bmp.height); const w=Math.max(1,Math.round(bmp.width*k)), h=Math.max(1,Math.round(bmp.height*k));
      const cv=document.createElement("canvas"); cv.width=w; cv.height=h; const g=cv.getContext("2d");
      g.fillStyle="#fff"; g.fillRect(0,0,w,h); g.drawImage(bmp,0,0,w,h);
      return cv.toDataURL("image/jpeg",0.82);
    } finally { try{ bmp.close(); }catch(e){} }
  },
  async fromEpub(blob){
    await ensureZip(); const zip=await JSZip.loadAsync(blob);
    const rd=async(p)=>{ const f=zip.file(p) || zip.file(decodeURIComponent(p)); return f ? f.async("string") : null; };
    const cont=await rd("META-INF/container.xml"); if(!cont) return null;
    const opfPath=(/full-path=["']([^"']+)["']/.exec(cont)||[])[1]; if(!opfPath) return null;
    const opf=new DOMParser().parseFromString(await rd(opfPath)||"","application/xml");
    const items=[...opf.getElementsByTagName("item")];
    const isImg=(it)=>/^image\//.test(it.getAttribute("media-type")||"") || /\.(jpe?g|png|gif|webp)$/i.test(it.getAttribute("href")||"");
    let it=items.find(x=>/(^|\s)cover-image(\s|$)/.test(x.getAttribute("properties")||"") && isImg(x));
    if(!it){ const m=[...opf.getElementsByTagName("meta")].find(x=>(x.getAttribute("name")||"")==="cover"); if(m){ const id=m.getAttribute("content"); it=items.find(x=>x.getAttribute("id")===id); if(it && !isImg(it)) it=null; } }
    if(!it) it=items.find(x=>isImg(x) && /cover/i.test((x.getAttribute("id")||"")+" "+(x.getAttribute("href")||"")));
    if(!it){   // cover page (xhtml) that wraps the picture
      const ref=[...opf.getElementsByTagName("reference")].find(x=>(x.getAttribute("type")||"")==="cover");
      const pg=ref && zipPath(opfPath, ref.getAttribute("href").split("#")[0]);
      const html=pg && await rd(pg);
      const im=html && /(?:src|xlink:href)=["']([^"']+\.(?:jpe?g|png|gif|webp))["']/i.exec(html);
      if(im){ const f=zip.file(zipPath(pg, im[1])); if(f) return f.async("blob"); }
    }
    if(!it) it=items.find(isImg);
    if(!it) return null;
    const f=zip.file(zipPath(opfPath, it.getAttribute("href"))); return f ? f.async("blob") : null;
  },
  async fromPdf(blob){
    if(blob.size>250*1024*1024) return null;
    await ensurePdf(); const pdf=await pdfjsLib.getDocument({data:await blob.arrayBuffer()}).promise;
    try{
      const page=await pdf.getPage(1); const v0=page.getViewport({scale:1}); const sc=Math.min(2, 300/Math.max(1,v0.width)); const vp=page.getViewport({scale:sc});
      const cv=document.createElement("canvas"); cv.width=Math.ceil(vp.width); cv.height=Math.ceil(vp.height);
      await page.render({canvasContext:cv.getContext("2d"), viewport:vp}).promise;
      return await new Promise(r=>cv.toBlob(r,"image/jpeg",0.85));
    } finally { try{ pdf.destroy(); }catch(e){} }
  },
  async fromComic(blob){
    const head=new Uint8Array(await blob.slice(0,8).arrayBuffer());
    if(head[0]===0x52&&head[1]===0x61&&head[2]===0x72&&head[3]===0x21){
      if(blob.size>150*1024*1024) return null;
      const U=await ensureUnrar(); const wasm=b64bytes("unrar-wasm");
      const ex=await U.createExtractorFromData({wasmBinary:wasm.buffer, data:new Uint8Array(await blob.arrayBuffer())});
      const names=[...ex.getFileList().fileHeaders].filter(h=>!h.flags.directory && IMG_RE.test(h.name) && !/(^|\/)(__MACOSX|\._)/.test(h.name)).map(h=>h.name).sort(naturalCmp);
      if(!names.length) return null;
      for(const f of ex.extract({files:[names[0]]}).files){ const b=f.extraction && (f.extraction.data || (f.extraction instanceof Uint8Array ? f.extraction : null)); if(b) return new Blob([b],{type:imgMime(names[0])}); }
      return null;
    }
    await ensureZip(); const zip=await JSZip.loadAsync(blob);
    const files=[]; zip.forEach((path,f)=>{ if(!f.dir && IMG_RE.test(path) && !/(^|\/)(__MACOSX|\._)/.test(path)) files.push(f); });
    files.sort((a,b)=>naturalCmp(a.name,b.name)); if(!files.length) return null;
    const b=await files[0].async("blob"); return b.type?b:new Blob([b],{type:imgMime(files[0].name)});
  },
  async fromFb2(blob){
    const buf=await blob.arrayBuffer(); const head=new TextDecoder("latin1").decode(new Uint8Array(buf,0,Math.min(300,buf.byteLength)));
    const m=/encoding=["']([\w-]+)["']/i.exec(head);
    const d=new DOMParser().parseFromString(decodeBytes(buf, m&&m[1]),"application/xml");
    const im=d.querySelector("coverpage image"); if(!im) return null;
    const ref=(im.getAttribute("l:href")||im.getAttribute("xlink:href")||im.getAttribute("href")||"").replace(/^#/,"");
    const bin=[...d.getElementsByTagName("binary")].find(b=>b.getAttribute("id")===ref); if(!bin) return null;
    const raw=atob((bin.textContent||"").replace(/\s+/g,"")); const u=new Uint8Array(raw.length); for(let i=0;i<raw.length;i++) u[i]=raw.charCodeAt(i);
    return new Blob([u],{type:bin.getAttribute("content-type")||"image/jpeg"});
  },
  async fromMobi(blob){
    const mod=await ensureMobi();
    const unzlib=async(u8)=>{ const ds=new DecompressionStream("deflate"); const w=ds.writable.getWriter(); w.write(u8); w.close(); return new Uint8Array(await new Response(ds.readable).arrayBuffer()); };
    const mobi=new mod.MOBI({unzlib}); const book=await mobi.open(blob);
    return (book && book.getCover) ? await book.getCover() : null;
  },
  async extract(id){
    const doc=await DB.getDoc(id); if(!doc || !doc.blob) return null;
    const ext=extOf(doc.name); let b=null;
    if(doc.blob.size>90*1024*1024) return null;     // huge files: keep the generated cover rather than stall the phone
    if(ext==="epub") b=await this.fromEpub(doc.blob);
    else if(ext==="pdf") b=await this.fromPdf(doc.blob);
    else if(["cbz","cbr","zip","rar"].includes(ext)) b=await this.fromComic(doc.blob);
    else if(ext==="fb2") b=await this.fromFb2(doc.blob);
    else if(["mobi","azw","azw3","prc"].includes(ext)) b=await this.fromMobi(doc.blob);
    return b ? this.shrink(b) : null;
  },
  want(d){ return !this.tried(d.id) && ["epub","pdf","cbz","cbr","zip","rar","fb2","mobi","azw","azw3","prc"].includes(extOf(d.name)); },
  request(docs){
    docs.forEach(d=>{ if(this.want(d) && !this.queue.some(q=>q.id===d.id)) this.queue.push(d); });
    this.pump();
  },
  async pump(){
    if(this.running) return; this.running=true;
    try{
      while(this.queue.length){
        await idleFor(2500);   // only while the shelf is on screen and untouched: never compete with reading or scrolling
        const d=this.queue.shift(); if(!this.want(d)) continue;
        let img=null; try{ img=await this.extract(d.id); }catch(e){ img=null; }
        if(!(await DB.getDoc(d.id).then(x=>!!x).catch(()=>false))) continue;     // deleted meanwhile
        const rec={id:d.id, img, v:COVER_V}; this.map.set(d.id,rec); try{ await DB.putCover(rec); }catch(e){}
        if(img) Shelf.applyCover(d.id);
        await new Promise(r=>setTimeout(r,120));
      }
    } finally { this.running=false; }
  }
};

/* ---------- library-wide full-text search: every book is indexed once, in the background ---------- */
const TEXT_V=1, SEARCH_EXTS=["epub","pdf","docx","mobi","azw","azw3","prc","fb2","txt","md","markdown","html","htm","xhtml"];
const idleFor=(ms)=>new Promise(async(res)=>{ while(Date.now()-(UI.lastTouch||0)<ms || !Shelf.visible || document.hidden) await new Promise(r=>setTimeout(r,600)); res(); });
const GSearch = {
  running:false, token:0, status:"", done:0, total:0, q:"",
  want(d){ return SEARCH_EXTS.includes(extOf(d.name)) && !(d.size>80*1024*1024); },
  async blocksFor(doc){
    if(doc.ocrText && doc.ocrText.length) return doc.ocrText;
    let cached=null; try{ cached=await DB.getParsed(doc.id); }catch(e){}
    if(cacheUsable(cached,doc.name)) return cached.blocks;
    return parseDoc(doc,null,{});
  },
  async indexDoc(doc){
    const blocks=await this.blocksFor(doc); const chunks=[]; let w=0, cur=null, cn=0;
    for(const b of blocks){
      if(!b || b.img) continue;
      const toks=(Array.isArray(b.words)&&b.words.length)?b.words.map(x=>x.str):String(b.text||"").split(/\s+/).filter(Boolean);
      if(!toks.length) continue;
      if(!cur){ cur={w0:w, parts:[]}; cn=0; }
      cur.parts.push(toks.join(" ")); cn+=toks.length; w+=toks.length;
      if(cn>=1200){ chunks.push({w0:cur.w0, t:cur.parts.join(" ")}); cur=null; }
    }
    if(cur) chunks.push({w0:cur.w0, t:cur.parts.join(" ")});
    await DB.putText({id:doc.id, v:TEXT_V, n:w, chunks});
  },
  async pump(){
    if(this.running || Native.bg) return; this.running=true;
    try{
      for(;;){
        await idleFor(3000);       // never work while you are touching the screen or reading
        const docs=(await DB.allDocs()).filter(d=>this.want(d));
        const have=new Set(await DB.allTextKeys().catch(()=>[]));
        const todo=docs.filter(d=>!have.has(d.id));
        this.total=docs.length; this.done=docs.length-todo.length;
        this.paint();
        if(!todo.length) break;
        const d=todo[0]; const full=await DB.getDoc(d.id).catch(()=>null);
        if(full){ try{ await this.indexDoc(full); }catch(e){ try{ await DB.putText({id:d.id, v:TEXT_V, n:0, chunks:[], failed:true}); }catch(_){} } }
        await new Promise(r=>setTimeout(r,700));
      }
    } finally { this.running=false; this.paint(); }
  },
  paint(){
    const st=$("#gStatus"); if(!st) return;
    if(this.total && this.done<this.total){ st.hidden=false; st.textContent="Indexing books for search… "+this.done+" of "+this.total; }
    else if(this.q){ st.hidden=false; st.textContent="Searched "+this.total+" book"+(this.total===1?"":"s"); }
    else st.hidden=true;
  },
  esc(t){ return t.replace(/[&<>]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;"}[c])); },
  async search(q){
    q=q.trim(); const tok=++this.token; this.q=q;
    const box=$("#gResults"); const on=q.length>0; document.body.classList.toggle("searching",on); box.hidden=!on; $("#gClear").hidden=!on;
    if(!on){ this.paint(); Shelf.render(); return; }
    this.pump();
    if(q.length<2){ box.innerHTML='<div class="gnone">Type at least 2 letters.</div>'; return; }
    const needle=q.toLowerCase().replace(/\s+/g," ");
    const docs=await DB.allDocs(); const metas=await DB.allMeta(); const covers=Covers; await covers.load();
    const out=[]; let total=0;
    for(const d of docs){
      if(tok!==this.token) return;
      const nameHit=d.name.toLowerCase().includes(needle);
      let rec=null; try{ rec=await DB.getText(d.id); }catch(e){}
      const hits=[];
      if(rec && rec.chunks){
        for(const ch of rec.chunks){
          const low=ch.t.toLowerCase(); let from=0, at, lastOff=0, lastW=ch.w0;
          while((at=low.indexOf(needle,from))!==-1 && hits.length<300){
            for(let k=lastOff;k<at;k++) if(low.charCodeAt(k)===32) lastW++;
            lastOff=at;
            const s=Math.max(0,at-46), e=Math.min(ch.t.length,at+needle.length+70);
            hits.push({w:lastW, pre:(s>0?"…":"")+ch.t.slice(s,at), mid:ch.t.slice(at,at+needle.length), post:ch.t.slice(at+needle.length,e)+(e<ch.t.length?"…":"")});
            from=at+Math.max(1,needle.length);
          }
          if(hits.length>=300) break;
        }
      }
      if(nameHit||hits.length){ out.push({d,hits,nameHit}); total+=hits.length; }
    }
    if(tok!==this.token) return;
    out.sort((a,b)=>(b.nameHit-a.nameHit)||(b.hits.length-a.hits.length));
    box.innerHTML="";
    if(!out.length){ const n=el("div","gnone"); n.textContent=(this.done<this.total)?"No matches yet — still indexing "+(this.total-this.done)+" book(s).":"No matches for “"+q+"”."; box.appendChild(n); this.paint(); return; }
    const hueOf=(str)=>{ let h=0; for(let i=0;i<str.length;i++) h=(h*31+str.charCodeAt(i))>>>0; return [12,24,36,48,92,150,178,205,258,282,322,350][h%12]; };
    out.forEach(r=>{
      const card=el("div","gbook"); const head=el("div","gtitle"); const sw=el("div","sw"); const title=r.d.name.replace(/\.[^.]+$/,"");
      sw.style.setProperty("--h",hueOf(title)); const cu=covers.url(r.d.id); if(cu) sw.style.backgroundImage="url("+cu+")";
      const b=el("b"); b.textContent=title; const sm=el("small"); sm.textContent=r.hits.length?(r.hits.length>=300?"300+":r.hits.length)+" match"+(r.hits.length===1?"":"es"):"title match";
      head.append(sw,b,sm); head.onclick=()=>this.open(r.d.id,null); card.appendChild(head);
      const mk=(h)=>{ const x=el("button","ghit"); x.innerHTML=this.esc(h.pre)+"<mark>"+this.esc(h.mid)+"</mark>"+this.esc(h.post); x.onclick=()=>this.open(r.d.id,h.w); return x; };
      r.hits.slice(0,4).forEach(h=>card.appendChild(mk(h)));
      if(r.hits.length>4){ const m=el("button","gmore"); m.textContent="Show "+(Math.min(r.hits.length,300)-4)+" more"; m.onclick=()=>{ m.remove(); r.hits.slice(4,60).forEach(h=>card.appendChild(mk(h))); }; card.appendChild(m); }
      box.appendChild(card);
    });
    this.paint();
  },
  async open(id,w){
    const q=this.q; $("#gSearch").value=""; this.token++; this.q=""; document.body.classList.remove("searching"); $("#gResults").hidden=true; $("#gClear").hidden=true;
    if(w!=null) await DB.setMeta(id,{progress:w});
    await openDoc(id);
    if(w!=null){ setTimeout(()=>{ try{ const hits=Reading.search(q); if(hits.length){ let bi=0,bd=1e12; hits.forEach((h,i)=>{ const dd=Math.abs(h.a-w); if(dd<bd){ bd=dd; bi=i; } }); Reading.gotoHit(bi); } }catch(e){} },500); }
  }
};
{ let t=0; $("#gSearch").addEventListener("input",()=>{ clearTimeout(t); t=setTimeout(()=>GSearch.search($("#gSearch").value),260); }); }
$("#gClear").onclick=()=>{ $("#gSearch").value=""; GSearch.search(""); };

/* ---------- shelf: library home screen with folders ---------- */
// bookcase fronts: short shelves have a pair of glass doors with knobs, long ones a single lift-up door
const LONG_SHELF=12;   // this many books (or a name too long for half the screen) makes a long shelf
function shelfDoors(tile,cav){
  cav.querySelectorAll(".door").forEach(d=>d.remove());
  (tile.classList.contains("long")?["lift"]:["l","r"]).forEach(k=>{
    const d=el("div","door "+k); d.appendChild(el("i",k==="lift"?"handle":"knob")); cav.appendChild(d);
  });
}
const Shelf = {
  cwd:null, misc:false, visible:false, overReader:false, sort:"recent",
  selectMode:false, selected:new Set(),
  async _load(){
    const [docs,metas]=await Promise.all([DB.allDocs(),DB.allMeta()]);
    const metaById={}; metas.forEach(m=>metaById[m.id]=m);
    const folders=metas.filter(m=>m.kind==="folder");
    const fids=new Set(folders.map(f=>f.id));
    const folderOf=(d)=>{ const f=metaById[d.id]&&metaById[d.id].folderId; return (f&&fids.has(f))?f:null; };
    return {docs,metaById,folders,fids,folderOf};
  },
  chain(folders, id){ const out=[]; let cur=id; const seen=new Set();
    while(cur && !seen.has(cur)){ seen.add(cur); const f=folders.find(x=>x.id===cur); if(!f) break; out.unshift(f); cur=f.parent||null; }
    return out; },
  show(overReader){ this.visible=true; this.overReader=!!overReader&&UI.activeId!=null; $("#shelf").hidden=false; if(typeof Reading!=="undefined") Reading.syncChrome(); return this.render(); },
  hide(){ if(this.selectMode) this.exitSelectMode(true); this.visible=false; $("#shelf").hidden=true; if(typeof Reading!=="undefined") Reading.syncChrome(); },
  async up(){
    if(this.misc){ this.misc=false; return this.render(); }
    const {folders}=await this._load(); const f=folders.find(x=>x.id===this.cwd);
    this.cwd=(f&&f.parent)||null; return this.render();
  },
  async render(){
    if(!this.visible) return;
    if(typeof Reading!=="undefined" && UI.activeId!=null){ try{ await Reading.flush(); }catch(e){} }
    const {docs,metaById,folders,fids,folderOf}=await this._load();
    if(this.cwd && !fids.has(this.cwd)) this.cwd=null;
    if(this.cwd) this.misc=false;
    // breadcrumbs
    const crumbs=$("#crumbs"); crumbs.innerHTML="";
    const mk=(label,id,last)=>{ const b=el("button"); b.textContent=label; b.onclick=()=>{ this.cwd=id; if(id===null && label==="Library") this.misc=false; this.render(); }; crumbs.appendChild(b);
      if(!last){ const sp=el("span","sep"); sp.textContent="›"; crumbs.appendChild(sp); } };
    const chain=this.chain(folders,this.cwd);
    mk("Library",null,chain.length===0 && !this.misc);
    chain.forEach((f,i)=>mk(f.name,f.id,i===chain.length-1));
    if(this.misc) mk("Misc.",null,true);
    // data for this level
    await Covers.load();
    const stOf=(d)=>{ const m=metaById[d.id]||{}; if(m.finished) return "finished"; return (m.progress>0 || m.page>1 || (m.readSecs||0)>20)?"reading":"unread"; };
    const flt=this.filter||"all";
    let here=docs.filter(d=>folderOf(d)===this.cwd);
    if(flt!=="all") here=here.filter(d=>stOf(d)===flt);
    const subs=(flt!=="all"||this.misc)?[]:folders.filter(f=>((f.parent&&fids.has(f.parent))?f.parent:null)===this.cwd).sort((a,b)=>naturalCmp(a.name||"",b.name||""));
    const pctOf=(d)=>{ const m=metaById[d.id]; return (m&&m.progress>0&&m.wordCount>1)?Math.min(100,Math.round(m.progress/(m.wordCount-1)*100)):0; };
    const last=(d)=>(metaById[d.id]&&metaById[d.id].lastOpened)||d.addedAt||0;
    if(this.sort==="name") here.sort((a,b)=>naturalCmp(a.name,b.name));
    else if(this.sort==="progress") here.sort((a,b)=>pctOf(b)-pctOf(a)||last(b)-last(a));
    else here.sort((a,b)=>last(b)-last(a));
    // the top level is a room of shelves; books that aren't in a folder share the "Misc." shelf
    const shelves=!this.cwd && !this.misc && flt==="all";
    const loose=shelves?here:[]; if(shelves) here=[];
    this._renderNow(docs,metaById);
    GSearch.pump();
    const list=$("#libList"); list.innerHTML="";
    list.classList.toggle("inShelf", !!(this.cwd || this.misc));   // inside a shelf the books stand in a bookcase
    if(!subs.length && !here.length && !loose.length){
      list.innerHTML = this.cwd ? '<div class="empty">This folder is empty.<br>Tap “Add book” to import books here.</div>'
        : '<div class="empty">Your library is empty.<br>Tap “Add book” to import PDF, EPUB, MOBI, DOCX, FB2, TXT, Markdown, HTML or comic (CBZ/CBR) files.</div>';
      return;
    }
    const hueOf=(str)=>{ let h=0; for(let i=0;i<str.length;i++) h=(h*31+str.charCodeAt(i))>>>0; return [12,24,36,48,92,150,178,205,258,282,322,350][h%12]; };
    // a shelf: a little bookcase drawn in the theme's colours, with its name underneath
    const shelfTile=(name,n,seed)=>{
      const li=el("li","shelfTile"); li.title=name;
      const box=el("div","shelfBox"), cav=el("div","cavity"), row=el("div","spines");
      const long=n>=LONG_SHELF; if(long) li.classList.add("long");
      for(let i=0;i<Math.min(long?30:9,n);i++){ const b=el("b"); const k=(seed+i*7)%11;
        b.style.height=(54+((k*17+i*5)%40))+"%"; b.style.width=(9+(k%4)*2)+"px";
        b.style.setProperty("--c",(seed*13+i*47)%360); row.appendChild(b); }
      cav.appendChild(row); box.appendChild(cav);
      shelfDoors(li,cav);
      const nm=el("div","nm"); nm.textContent=name; const ct=el("div","ct"); ct.textContent=n+(n===1?" book":" books");
      li.append(box,nm,ct); return li;
    };
    const seedOf=(str)=>{ let h=0; for(let i=0;i<str.length;i++) h=(h*31+str.charCodeAt(i))>>>0; return h%997; };
    subs.forEach(f=>{
      const n=docs.filter(d=>folderOf(d)===f.id).length+folders.filter(x=>x.parent===f.id).length;
      const li=shelfTile(f.name,n,seedOf(f.name));
      if(this.selectMode){
        const chk=el("div","checkmark"+(this.selected.has(f.id)?" checked":""));
        li.classList.add("selectableItem"); if(this.selected.has(f.id)) li.classList.add("selected");
        li.appendChild(chk); li.onclick=()=>{ this.toggleSelect(f.id); this.render(); };
      } else {
        const more=el("button","more"); more.textContent="⋯"; more.title="Folder options"; more.onclick=(e)=>{ e.stopPropagation(); this.folderMenu(f); };
        li.appendChild(more); li.onclick=()=>this.openShelf(li,()=>{ this.cwd=f.id; });
      }
      list.appendChild(li);
    });
    if(loose.length){
      const li=shelfTile("Misc.",loose.length,5);
      li.classList.add("misc"); li.onclick=()=>this.openShelf(li,()=>{ this.misc=true; });
      list.appendChild(li);
    }
    here.forEach(d=>{
      const li=el("li","bk"); if(d.id===UI.activeId) li.classList.add("active"); li.dataset.id=d.id; li.title=d.name;
      const ext=extOf(d.name); const title=d.name.replace(/\.[^.]+$/,"").replace(/[_]+/g," ");
      li.style.setProperty("--h",hueOf(title));
      const cv=el("div","cover"); const t=el("div","ttl"); t.textContent=title; const fm=el("div","fmt"); fm.textContent=ext.toUpperCase().slice(0,5);
      cv.append(t,fm);
      const cu=Covers.url(d.id); if(cu){ cv.classList.add("img"); cv.style.backgroundImage="url("+cu+")"; }
      const fin=!!(metaById[d.id]&&metaById[d.id].finished);
      if(fin){ const fb=el("div","finBadge"); fb.textContent="✓ Finished"; cv.appendChild(fb); }
      const pc=fin?0:pctOf(d); if(pc>0){ const bar=el("div","pc"); const i=el("i"); i.style.width=pc+"%"; bar.appendChild(i); cv.appendChild(bar); const tx=el("div","pcTxt"); tx.textContent=pc+"%"; cv.appendChild(tx); }
      li.appendChild(cv);
      if(this.selectMode){
        const chk=el("div","checkmark"+(this.selected.has(d.id)?" checked":""));
        li.classList.add("selectableItem"); if(this.selected.has(d.id)) li.classList.add("selected");
        li.appendChild(chk); li.onclick=()=>{ this.toggleSelect(d.id); this.render(); };
      } else {
        const more=el("button","more"); more.textContent="⋯"; more.title="Book options";
        more.onclick=(e)=>{ e.stopPropagation(); this.bookMenu(d); };
        li.appendChild(more); li.onclick=()=>openDoc(d.id);
      }
      list.appendChild(li);
    });
    this.fitFolderNames();
    Covers.request(here);
  },
  // the tapped bookcase comes forward and its glass doors open: a pair swings out, a long one lifts
  // up and slides back into the cabinet. Then the books settle in.
  async openShelf(tile, go){
    if(this._opening) return; this._opening=true;
    const still=matchMedia("(prefers-reduced-motion: reduce)").matches;
    const box=tile.querySelector(".shelfBox"), host=$("#shelf"), long=tile.classList.contains("long");
    let fly=null, veil=null;
    const run=(node,frames,opts)=>node.animate(frames,Object.assign({fill:"forwards"},opts)).finished.catch(()=>{});
    try{
      if(!still && box.animate){
        const r=box.getBoundingClientRect(), h=host.getBoundingClientRect();
        veil=el("div","shelfVeil"); Object.assign(veil.style,{left:h.left+"px", top:h.top+"px", width:h.width+"px", height:h.height+"px"});
        fly=box.cloneNode(true); fly.classList.add("shelfFly"); if(long) fly.classList.add("long");
        Object.assign(fly.style,{left:r.left+"px", top:r.top+"px", width:r.width+"px", height:r.height+"px"});
        document.body.append(veil,fly);
        const w=Math.min(h.width-24,520), ht=Math.min(h.height*.7, w*(long?.72:.86));
        run(veil,[{opacity:0},{opacity:1}],{duration:240});
        await run(fly,[{left:r.left+"px", top:r.top+"px", width:r.width+"px", height:r.height+"px"},
          {left:(h.left+(h.width-w)/2)+"px", top:(h.top+(h.height-ht)/2)+"px", width:w+"px", height:ht+"px"}],{duration:260, easing:"cubic-bezier(.3,.7,.2,1)"});
        const ease="cubic-bezier(.45,.05,.3,1)";
        if(long){
          const d=fly.querySelector(".door.lift"), dh=d.getBoundingClientRect().height;
          await run(d,[{transform:"translateZ(0px) rotateX(0deg)"},{transform:"translateZ(0px) rotateX(89deg)", offset:.55},
            {transform:`translateZ(${-dh}px) rotateX(89deg)`}],{duration:620, easing:ease});
        } else {
          await Promise.all([run(fly.querySelector(".door.l"),[{transform:"rotateY(0deg)"},{transform:"rotateY(-108deg)"}],{duration:460, easing:ease}),
            run(fly.querySelector(".door.r"),[{transform:"rotateY(0deg)"},{transform:"rotateY(108deg)"}],{duration:460, easing:ease})]);
        }
      }
      go(); host.scrollTop=0; await this.render();
      if(fly){
        [...document.querySelectorAll("#libList > li")].slice(0,12).forEach((li,i)=>li.animate(
          [{opacity:0, transform:"translateY(18px) scale(.94)"},{opacity:1, transform:"none"}],{duration:260, delay:40+i*28, easing:"ease-out", fill:"backwards"}));
        await Promise.all([run(fly,[{opacity:1, transform:"scale(1)"},{opacity:0, transform:"scale(1.12)"}],{duration:240}), run(veil,[{opacity:1},{opacity:0}],{duration:240})]);
      }
    } finally { if(fly) fly.remove(); if(veil) veil.remove(); this._opening=false; }
  },
  // a long folder name shrinks to stay on one line instead of wrapping or being cut off
  fitFolderNames(){
    document.querySelectorAll("#libList .shelfTile .nm").forEach(n=>{
      n.style.fontSize=""; if(!n.clientWidth) return;
      let px=parseFloat(getComputedStyle(n).fontSize);
      while(px>14 && n.scrollWidth>n.clientWidth) n.style.fontSize=(--px)+"px";
      // still too long at a readable size: give that shelf the whole row
      const tile=n.closest(".shelfTile");
      if(n.scrollWidth>n.clientWidth && !tile.classList.contains("long")){ tile.classList.add("long"); shelfDoors(tile,tile.querySelector(".cavity")); }
      if(tile.classList.contains("long")){ n.style.fontSize=""; px=parseFloat(getComputedStyle(n).fontSize); while(px>13 && n.scrollWidth>n.clientWidth) n.style.fontSize=(--px)+"px"; }
    });
  },
  _renderNow(docs,metaById){
    const box=$("#nowRead"); const strip=box.querySelector(".nowStrip"); strip.innerHTML="";
    const fmt=(s)=>s>=3600?Math.floor(s/3600)+"h "+String(Math.floor(s%3600/60)).padStart(2,"0")+"m":Math.max(1,Math.round(s/60))+" min";
    const act=docs.map(d=>{ const m=metaById[d.id]||{}; const wc=m.wordCount||0; const pct=(m.progress>0&&wc>1)?m.progress/(wc-1):0; return {d,secs:m.readSecs||0,pct,last:m.lastOpened||0}; })
      .filter(x=>(x.secs>=60 || x.pct>0.005) && x.pct<0.985)
      .sort((a,b)=>(b.secs-a.secs)||(b.last-a.last)).slice(0,8);
    if(!act.length || this.cwd || this.misc || this.selectMode){ box.hidden=true; return; }
    const hueOf=(str)=>{ let h=0; for(let i=0;i<str.length;i++) h=(h*31+str.charCodeAt(i))>>>0; return [12,24,36,48,92,150,178,205,258,282,322,350][h%12]; };
    act.forEach((x,i)=>{
      const li=el("div","bk"); li.title=x.d.name; const title=x.d.name.replace(/\.[^.]+$/,"").replace(/[_]+/g," "); li.style.setProperty("--h",hueOf(title));
      const cv=el("div","cover"); const t=el("div","ttl"); t.textContent=title; const fm=el("div","fmt"); fm.textContent=extOf(x.d.name).toUpperCase().slice(0,5); cv.append(t,fm);
      const cu=Covers.url(x.d.id); if(cu){ cv.classList.add("img"); cv.style.backgroundImage="url("+cu+")"; }
      const pc=Math.round(x.pct*100); if(pc>0){ const bar=el("div","pc"); const ii=el("i"); ii.style.width=pc+"%"; bar.appendChild(ii); cv.appendChild(bar); }
      const rk=el("div","rk"); rk.textContent="#"+(i+1); const tm=el("div","tm"); tm.textContent=x.secs>=60?fmt(x.secs):(pc+"%");
      li.append(cv,rk,tm); li.onclick=()=>openDoc(x.d.id); strip.appendChild(li);
    });
    box.hidden=false;
  },
  applyCover(id){
    const li=document.querySelector('#libList li.bk[data-id="'+id+'"]'); const u=Covers.url(id); if(!li||!u) return;
    const cv=li.querySelector(".cover"); if(cv){ cv.classList.add("img"); cv.style.backgroundImage="url("+u+")"; }
  },
  toggleSelect(id){
    if(this.selected.has(id)) this.selected.delete(id); else this.selected.add(id);
    this.updateSelectBar();
  },
  updateSelectBar(){
    const n=this.selected.size; $("#selectCount").textContent=n+" selected";
    $("#selectMoveBtn").disabled=!n; $("#selectDelBtn").disabled=!n;
  },
  async selectAll(){
    const {docs,folders,fids,folderOf}=await this._load();
    const shelves=!this.cwd && !this.misc && (this.filter||"all")==="all";
    const ids=[...(shelves?[]:docs.filter(d=>folderOf(d)===this.cwd).map(d=>d.id)),...(this.misc?[]:folders.filter(f=>((f.parent&&fids.has(f.parent))?f.parent:null)===this.cwd).map(f=>f.id))];
    if(ids.every(i=>this.selected.has(i))) this.selected.clear(); else ids.forEach(i=>this.selected.add(i));
    this.updateSelectBar(); this.render();
  },
  enterSelectMode(){
    this.selectMode=true; this.selected.clear();
    $("#selectBar").hidden=false; $("#selectModeBtn").classList.add("active");
    this.updateSelectBar(); this.render();
  },
  exitSelectMode(quiet){
    this.selectMode=false; this.selected.clear();
    $("#selectBar").hidden=true; $("#selectModeBtn").classList.remove("active");
    if(!quiet) this.render();
  },
  _subtree(folders,id){ const out=new Set([id]); let grew=true; while(grew){ grew=false; folders.forEach(f=>{ if(f.parent && out.has(f.parent) && !out.has(f.id)){ out.add(f.id); grew=true; } }); } return out; },
  async _purgeBook(id){
    if(UI.activeId===id) closeCurrentDoc();
    await Promise.all([DB.delDoc(id),DB.delParsed(id).catch(()=>{}),DB.delCover(id).catch(()=>{}),DB.delText(id).catch(()=>{}),DB.delMeta(id),DB.delAnnotationsForDoc(id),DB.delInkForDoc(id)]);
    if(comicCache.id===id){ comicCache.id=null; comicCache.entries=null; }
    Covers.map.delete(id);
    this.selected.delete(id);
  },
  async deleteSelected(){
    if(!this.selected.size) return;
    const {docs,folders}=await this._load();
    const fSel=folders.filter(f=>this.selected.has(f.id)), bSel=docs.filter(d=>this.selected.has(d.id));
    const allF=new Set(); fSel.forEach(f=>this._subtree(folders,f.id).forEach(i=>allF.add(i)));
    const metas=await DB.allMeta(); const inside=new Set(docs.filter(d=>{ const m=metas.find(x=>x.id===d.id); return m&&m.folderId&&allF.has(m.folderId); }).map(d=>d.id));
    bSel.forEach(d=>inside.add(d.id));
    const msg=(inside.size)+" book(s)"+(allF.size?" and "+allF.size+" folder(s)":"")+" will be permanently removed, along with their highlights and notes. This can’t be undone.";
    if(!await dlgConfirm("Delete "+this.selected.size+" selected item(s)?",msg,"Delete")) return;
    for(const id of inside) await this._purgeBook(id);
    for(const id of allF) await DB.delMeta(id);
    this.exitSelectMode();
    toast("Deleted");
  },
  async moveSelected(){
    if(!this.selected.size) return;
    const {folders}=await this._load();
    const label=(f)=>this.chain(folders,f.id).map(x=>x.name).join(" / ");
    const banned=new Set(); folders.filter(f=>this.selected.has(f.id)).forEach(f=>this._subtree(folders,f.id).forEach(i=>banned.add(i)));   // a folder can't go inside itself
    const opts=[{label:"📚 Library (top level)",value:"__root"}];
    folders.filter(f=>!banned.has(f.id)).sort((a,b)=>naturalCmp(label(a),label(b))).forEach(f=>opts.push({label:"📁 "+label(f),value:f.id}));
    opts.push({label:"＋ New folder…",value:"__new"});
    let c=await dlgChoose("Move "+this.selected.size+" item(s) to",opts); if(c==null) return;
    if(c==="__new"){ c=await this.newFolder(this.cwd); if(!c) return; }
    const target=c==="__root"?null:c;
    for(const id of this.selected){
      if(folders.some(f=>f.id===id)) await DB.setMeta(id,{parent:target}); else await DB.setMeta(id,{folderId:target});
    }
    this.exitSelectMode();
  },
  async newFolder(parent){
    const name=(await dlgPrompt("New folder","","Folder name")||"").trim(); if(!name) return null;
    const id="folder:"+uid(); await DB.setMeta(id,{kind:"folder",name,parent:parent==null?null:parent,createdAt:Date.now()});
    return id;
  },
  // Non-interactive version of newFolder, used by folder import: walks/creates
  // a chain of nested folders (segs, e.g. ["Sci-Fi","Asimov"]) under parentId,
  // reusing any that already exist by name at each level, and returns the leaf id.
  async ensureFolderPath(parentId, segs){
    let cur=parentId;
    for(const name of segs){
      if(!name) continue;
      const {folders}=await this._load();
      const existing=folders.find(f=>f.name===name && (f.parent||null)===(cur||null));
      if(existing){ cur=existing.id; continue; }
      const id="folder:"+uid();
      await DB.setMeta(id,{kind:"folder",name,parent:cur==null?null:cur,createdAt:Date.now()});
      cur=id;
    }
    return cur;
  },
  async folderMenu(f){
    const c=await dlgChoose(f.name,[{label:"Rename",value:"rename"},{label:"Delete folder (keep its books)",value:"del",danger:true},{label:"Delete folder and everything in it",value:"delall",danger:true}]);
    if(c==="rename"){ const n=(await dlgPrompt("Rename folder",f.name)||"").trim(); if(n){ await DB.setMeta(f.id,{name:n}); } }
    else if(c==="del"){
      if(!await dlgConfirm("Delete folder?","“"+f.name+"” will be removed. Its books and sub-folders move up one level.","Delete")) return;
      const {docs,folders}=await this._load(); const parent=f.parent||null;
      for(const d of docs){ const m=await DB.getMeta(d.id); if(m&&m.folderId===f.id) await DB.setMeta(d.id,{folderId:parent}); }
      for(const x of folders){ if(x.parent===f.id) await DB.setMeta(x.id,{parent}); }
      await DB.delMeta(f.id);
    }
    else if(c==="delall"){
      const {docs,folders}=await this._load(); const sub=this._subtree(folders,f.id); const metas=await DB.allMeta();
      const ids=docs.filter(d=>{ const m=metas.find(x=>x.id===d.id); return m&&m.folderId&&sub.has(m.folderId); }).map(d=>d.id);
      if(!await dlgConfirm("Delete folder and contents?","“"+f.name+"”, its "+ids.length+" book(s) and sub-folders will be permanently removed, along with highlights and notes.","Delete")) return;
      for(const id of ids) await this._purgeBook(id);
      for(const i of sub) await DB.delMeta(i);
    }
    await this.render();
  },
  async bookMenu(d){
    const m0=(await DB.getMeta(d.id))||{};
    const c=await dlgChoose(d.name,[{label:"Open",value:"open"},{label:m0.finished?"Mark as unfinished":"Mark as finished",value:"fin"},{label:"Book info",value:"info"},{label:"Move to folder…",value:"move"},{label:"Delete from library",value:"del",danger:true}]);
    if(c==="open") openDoc(d.id);
    else if(c==="fin"){ await DB.setMeta(d.id,{finished:!m0.finished, finishedAt:m0.finished?null:Date.now()}); toast(m0.finished?"Marked as unfinished":"Marked as finished"); await this.render(); }
    else if(c==="info") await bookInfo(d);
    else if(c==="move") await this.moveBook(d);
    else if(c==="del") await this.deleteBook(d);
  },
  async moveBook(d){
    const {folders,metaById}=await this._load(); const cur=(metaById[d.id]&&metaById[d.id].folderId)||null;
    const label=(f)=>this.chain(folders,f.id).map(x=>x.name).join(" / ");
    const opts=[{label:(cur==null?"✓ ":"")+"📚 Library (top level)",value:"__root"}];
    folders.slice().sort((a,b)=>naturalCmp(label(a),label(b))).forEach(f=>opts.push({label:(cur===f.id?"✓ ":"")+"📁 "+label(f),value:f.id}));
    opts.push({label:"＋ New folder…",value:"__new"});
    let c=await dlgChoose("Move “"+d.name+"” to",opts); if(c==null) return;
    if(c==="__new"){ c=await this.newFolder(this.cwd); if(!c) return; }
    await DB.setMeta(d.id,{folderId:c==="__root"?null:c});
    await this.render();
  },
  async deleteBook(d){
    if(!await dlgConfirm("Remove book?","Remove “"+d.name+"” from your library? Its highlights and notes are deleted too.","Remove")) return;
    await this._purgeBook(d.id); this.updateSelectBar();
    await this.render();
  }
};
$("#newFolderBtn").onclick=async()=>{ if(await Shelf.newFolder(Shelf.cwd)){ Shelf.misc=false; Shelf.render(); } };
$("#filterSel").onchange=(e)=>{ Shelf.filter=e.target.value; Shelf.render(); try{ DB.setMeta(Theme.SETTINGS_ID,{filter:Shelf.filter}); }catch(_){} };
$("#sortSel").onchange=(e)=>{ Shelf.sort=e.target.value; Shelf.render(); try{ DB.setMeta(Theme.SETTINGS_ID,{sort:Shelf.sort}); }catch(_){} };
(async()=>{ try{ const m=await DB.getMeta(Theme.SETTINGS_ID); if(m&&m.sort){ Shelf.sort=m.sort; $("#sortSel").value=m.sort; } if(m&&m.filter){ Shelf.filter=m.filter; $("#filterSel").value=m.filter; syncChips(); Shelf.render(); } }catch(e){} })();

const WELCOME_HTML=$("#content").innerHTML;
function closeCurrentDoc(){
  UI.activeId=null; Speech.stop(); currentDoc=null; currentBlocks=null;   // null the id first so stop() doesn't re-save progress for a deleted book
  Reader.render([]); $("#content").innerHTML=WELCOME_HTML;
  $("#welcomeAdd").onclick=()=>$("#fileInput").click();
  $("#docTitle").textContent="No document open"; setStatus("Add a book to begin."); if(typeof Reading!=="undefined"){ Reading.syncChrome(); showDock(false); }
  UI.enableControls(false); hideOcrBar(true); updatePageNav(); updateViewModeBtn(false,"text");
  if(!Shelf.visible) Shelf.show(false);
}

// opts.targetFolderId overrides Shelf.cwd as the destination (used by folder
// import, which fans a single picked tree out across several folders).
// opts.silent skips the per-batch dialogs/auto-open/status line -- the caller
// (importFolder) reports a single combined summary once all batches are in.
async function importFiles(fileList, opts){
  opts=opts||{};
  const all=[...fileList];
  const files=all.filter(f=>ALL_EXTS.includes(extOf(f.name)));
  const skipped=all.filter(f=>!ALL_EXTS.includes(extOf(f.name)));
  if(!files.length){
    if(!opts.silent) await dlgAlert("Unsupported file","Supported formats: PDF, EPUB, MOBI/AZW/AZW3, DOCX, FB2, TXT, Markdown, HTML, CBZ/CBR (ZIP/RAR of images).");
    return {added:0, skipped:skipped.length, firstId:null};
  }
  const target = opts.targetFolderId!==undefined ? opts.targetFolderId : Shelf.cwd;
  let firstId=null;
  let n=0;
  for(let f of files){ const id=uid(); n++;
    if(files.length>1 && !opts.quiet) setStatus("Importing "+n+" / "+files.length+"…");
    if(f._entry){ try{ f=await Native.readImportedFile(f._entry); }catch(e){ continue; } }   // folder import: one file in memory at a time
    await DB.putDoc({id,name:f.name,size:f.size,type:f.type,addedAt:Date.now(),blob:f});
    f=null; await new Promise(r=>setTimeout(r,0));
    if(target) await DB.setMeta(id,{folderId:target});
    if(!firstId) firstId=id; }
  if(opts.silent) return {added:files.length, skipped:skipped.length, firstId};
  await UI.refreshLibrary();
  if(skipped.length) await dlgAlert("Some files were skipped","Not a supported format:\n"+skipped.map(f=>"• "+f.name).join("\n"));
  if(files.length===1 && firstId) openDoc(firstId);
  else setStatus("Added "+files.length+" books.");
  return {added:files.length, skipped:skipped.length, firstId};
}

// Imports a batch of files that carry folder structure (webkitRelativePath
// from a real <input webkitdirectory>, or the ._relPath this app attaches to
// files pulled via Native.pickFolder/readImportedFile), recreating that
// structure as nested folders under the currently open folder.
async function importFolder(fileList){
  const all=[...fileList];
  if(!all.length) return;
  const relPath=(f)=>f.webkitRelativePath || f._relPath || f.name;
  const groups=new Map(); // "Sub/Dir" (relative to the picked root) -> files[]
  all.forEach(f=>{
    const parts=relPath(f).split("/").filter(Boolean);
    parts.pop();   // drop the filename itself
    parts.shift(); // drop the picked root folder's own name -- that's Shelf.cwd, not a new subfolder
    const key=parts.join("/");
    if(!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(f);
  });
  let added=0, skipped=0;
  for(const [dirKey, files] of groups){
    const segs=dirKey?dirKey.split("/"):[];
    const folderId = segs.length ? await Shelf.ensureFolderPath(Shelf.cwd, segs) : Shelf.cwd;
    const r = await importFiles(files, {targetFolderId:folderId, silent:true});
    added+=r.added; skipped+=r.skipped;
  }
  await UI.refreshLibrary();
  if(!added){ await dlgAlert("No supported files found","That folder didn't contain any files in a supported format."); return; }
  setStatus(`Imported ${added} book(s) from folder`+(skipped?`, skipped ${skipped} unsupported file(s).`:"."));
}

let parseToken=0;
const PARSE_V=3;
/* A PDF that has never been read aloud / read as text here is opened straight away as page images. Reading every page's text just to
   show the book is wasted work, so it waits until someone presses play. (Books that already have highlights, a text position or a view
   preference for text are loaded the normal way, because those need the words.) */
async function shouldDeferText(doc){
  if(extOf(doc.name)!=="pdf" || (doc.ocrText&&doc.ocrText.length)) return false;
  try{
    const set=await DB.getMeta(Theme.SETTINGS_ID); if(set && set.viewMode==="text") return false;
    const m=await DB.getMeta(doc.id); if(m && ((m.progress>0 && !m.page) || m.audioPos>0)) return false;
    if((await DB.annotationsForDoc(doc.id)).length) return false;
  }catch(e){ return false; }
  return true;
}
async function openDoc(id){
  const token=++parseToken; Speech.stop();
  try{ await Reading.flush(); }catch(e){}
  const doc=await DB.getDoc(id); if(!doc) return;
  UI.activeId=id; Shelf.hide();
  hideOcrBar(true);
  $("#docTitle").textContent=doc.name;
  $("#content").innerHTML='<div class="welcome"><h1>⏳</h1><p>Preparing this document…</p></div>';
  setStatus("Reading "+doc.name+" …"); UI.enableControls(false);
  try{
    let blocks, fromOcr=false;
    if(doc.ocrText&&doc.ocrText.length){ blocks=doc.ocrText; fromOcr=true; }
    else {
      // parsed text is cached (PDF text extraction is the slow part), so reopening a book is instant
      let cached=null; try{ cached=await DB.getParsed(id); }catch(e){}
      if(cacheUsable(cached,doc.name)){ blocks=cached.blocks; doc._ctx=cached.ctx||{}; }
      else if(await shouldDeferText(doc)){ blocks=[]; doc._ctx={ lazy:true, pages:1 }; }   // text PDFs open as page images; their text is only extracted when audio (or text view) is asked for
      else {
        const ctx={}; blocks=await parseDoc(doc,(p)=>{ if(token===parseToken) setStatus(`Reading… ${Math.round(p*100)}%`); },ctx); doc._ctx=ctx;
        // structured-cloning a big parse result blocks the UI for a moment: do it later, and skip monster books
        if(blocks.length && !ctx.comic && blocks.length<60000) setTimeout(()=>{ if(UI.activeId===id) DB.putParsed({id, v:PARSE_V, blocks, ctx}).catch(()=>{}); }, 2500);
      }
    }
    if(token!==parseToken) return;
    if(!blocks.length && !(doc._ctx&&(doc._ctx.comic||(isPagedExt(extOf(doc.name))&&doc._ctx.pages>0)))) blocks=["(No readable text was found in this document.)"];
    finishOpen(doc,blocks,fromOcr);
  }catch(err){ if(token!==parseToken) return; console.error(err);
    $("#content").innerHTML='<div class="welcome"><h1>⚠️</h1><p>Could not read this file.</p></div>'; setStatus("Error: "+(err.message||err)); }
}

let currentDoc=null, currentBlocks=null, currentFromOcr=false;
async function finishOpen(doc, blocks, fromOcr){
  currentDoc=doc; currentBlocks=blocks; currentFromOcr=fromOcr;
  const fromLazy=!!(doc._ctx&&doc._ctx.lazy);
  if (typeof Annot!=="undefined") Annot.cancelSelection();
  if (typeof Ink!=="undefined"){ Ink.setActive(false); await Ink.loadForDoc(doc.id); }
  const ext = extOf(doc.name);
  const isPdf = isPagedExt(ext);        // page-image documents: PDF and comics
  const isComic = isComicExt(ext);
  let mode = "text";
  let autoFellBack=false;
  if ((isComic || (isPdf && !blocks.length && doc._ctx && doc._ctx.pages>0)) && !fromOcr){ mode="pdf"; }   // nothing to reflow until OCR has produced text
  else if (isPdf){
    let pref="pdf";
    try{ const s=await DB.getMeta(Theme.SETTINGS_ID); if(s&&s.viewMode) pref=s.viewMode; }catch(e){}
    const hasAnyPosition = blocks.some(b => b && typeof b==="object" && Array.isArray(b.words) && b.words.length>0);
    if (pref==="pdf" && !hasAnyPosition){ mode="text"; autoFellBack=true; }
    else mode = pref;
  }

  Reader.setImageSource(doc); Reader.lazy=fromLazy;
  if (typeof Pager!=="undefined" && Pager.on) Pager.disable(true);   // old book's page layout must not touch the new book (it used to reset the saved position to page 1)
  if (isPdf && mode==="pdf") await Reader.renderPdf(blocks, doc, { totalPages: doc._ctx&&doc._ctx.pages });
  else Reader.render(blocks, { totalPages: doc._ctx&&doc._ctx.pages });
  await Annot.loadForDoc(doc.id);

  lastHi=-1; _lastHlBox=null;
  const seek=$("#seek"); seek.max=Math.max(0,Reader.words.length-1); seek.value=0; seek.disabled=false;
  UI.enableControls(true);
  updatePageNav();
  updateViewModeBtn(isPdf, mode);
  const meta=await DB.getMeta(doc.id); let resumedPct=0;
  Speech.cursor = (meta && meta.audioPos>0 && meta.audioPos<Reader.words.length) ? meta.audioPos : 0;
  resumedPct = Reading.restore(meta) || 0;
  Reading.syncChrome();
  DB.setMeta(doc.id,Reader.words.length?{ wordCount:Reader.words.length, lastOpened:Date.now() }:{ lastOpened:Date.now() });
  const wc=Reader.bodyWordCount; const base=fromLazy?`${(Reader.totalPages||0).toLocaleString()} pages`:`${wc.toLocaleString()} words`;
  const fallbackNote = autoFellBack ? " (switched to text view — this document has no word positions to tap in PDF view)" : "";
  setStatus((resumedPct?`Resumed at ${resumedPct}% · ${base}.`:`Ready · ${base}.`)+` ${fallbackNote}`);
  const pages=doc._ctx&&doc._ctx.pages;
  const lowText=!fromLazy && !fromOcr && ext==="pdf" && (Reader.bodyWordCount<Math.max(25,(pages||1)*10));
  if(isComic && !fromOcr){ showOcrBar(doc, "comic"); setStatus(`${(pages||0).toLocaleString()} pages · run OCR to read this aloud.`); }
  else if(lowText) showOcrBar(doc, "scanned");
  else if(!fromLazy && !fromOcr && ext==="pdf" && looksLikeGarbledDevanagari()) showOcrBar(doc, "garbled");
}

function updateViewModeBtn(isPdf, mode){
  const row=$("#viewModeRow"), btn=$("#viewModeBtn");
  if (!isPdf){ row.hidden=true; if (typeof Ink!=="undefined") Ink.setAvailable(false); return; }
  row.hidden=false;
  btn.textContent = mode==="pdf" ? "\uD83D\uDCC4 PDF view (tap to switch to Text)" : "\uD83D\uDCDD Text view (tap to switch to PDF)";
  if (typeof Ink!=="undefined") Ink.setAvailable(mode==="pdf");
}
/* Reads the document's text the first time it is needed (audio, text view), then switches the page view to its word-aware form. */
let _ensuring=null;
function ensureText(){
  const doc=currentDoc; if(!doc || !Reader.lazy) return Promise.resolve(true);
  if(_ensuring) return _ensuring;
  const token=parseToken;
  _ensuring=(async()=>{
    setStatus("Preparing this book for audio…"); UI.enableControls(false);
    const ctx={}; let blocks;
    try{ blocks=await parseDoc(doc,(p)=>{ if(token===parseToken) setStatus(`Preparing this book for audio… ${Math.round(p*100)}%`); },ctx); }
    catch(e){ setStatus("Couldn't read this document's text: "+(e.message||e)); UI.enableControls(true); return false; }
    if(token!==parseToken || currentDoc!==doc) return false;
    const pg=Reading.pageNow ? Reading.pageNow() : 1; const wasSeek=null;
    doc._ctx=ctx; Reader.lazy=false;
    if(blocks.length && blocks.length<60000) setTimeout(()=>{ if(UI.activeId===doc.id) DB.putParsed({id:doc.id, v:PARSE_V, blocks, ctx}).catch(()=>{}); }, 2500);
    const hasText = blocks.length && blocks.some(b=>b && typeof b==="object" && Array.isArray(b.words) && b.words.length>0);
    if(!hasText){   // scanned pages: nothing to read aloud until OCR
      currentBlocks=[]; Reader.lazy=false; UI.enableControls(true); showOcrBar(doc,"scanned"); setStatus("This PDF has no text layer — run OCR to read it aloud."); return false;
    }
    currentBlocks=blocks;
    await Reader.renderPdf(blocks, doc, { totalPages: ctx.pages });
    Annot.renderAll(); lastHi=-1; _lastHlBox=null;
    $("#seek").max=Math.max(0,Reader.words.length-1);
    updatePageNav(); updateViewModeBtn(true,"pdf"); UI.enableControls(true);
    const w=Reader.wordIndexForPage(pg); const idx=w!=null?w:0;
    Speech.cursor=idx; Reading.pos=idx; Reading.syncChrome();
    await new Promise(r=>setTimeout(r,30)); Reading.goToWord(idx,{noAudio:true}); await new Promise(r=>setTimeout(r,120));
    const wc=Reader.bodyWordCount; setStatus(`Ready · ${wc.toLocaleString()} words.`);
    if(ctx.pages && wc<Math.max(25,ctx.pages*10)) showOcrBar(doc,"scanned"); else if(looksLikeGarbledDevanagari()) showOcrBar(doc,"garbled");
    return true;
  })().finally(()=>{ _ensuring=null; });
  return _ensuring;
}
$("#viewModeBtn").onclick=async()=>{
  if (Reader.lazy){ if(!(await ensureText())) return; }
  if (!currentDoc || !currentBlocks) return;
  const next = Reader.mode==="pdf" ? "text" : "pdf";
  const savedCursor = Reading.measure ? (Reading.measure()||0) : (Speech.cursor||0);
  Speech.stop();
  try{ await DB.setMeta(Theme.SETTINGS_ID,{viewMode:next}); }catch(e){}
  if (next==="pdf") await Reader.renderPdf(currentBlocks, currentDoc, { totalPages: currentDoc._ctx&&currentDoc._ctx.pages });
  else Reader.render(currentBlocks, { totalPages: currentDoc._ctx&&currentDoc._ctx.pages });
  Annot.renderAll();
  lastHi=-1; _lastHlBox=null;
  $("#seek").max=Math.max(0,Reader.words.length-1);
  updatePageNav();
  updateViewModeBtn(true, next);
  const idx=Math.min(savedCursor, Math.max(0,Reader.words.length-1));
  Speech.cursor=idx; Reading.pos=idx; Reading.syncChrome();
  setTimeout(()=>Reading.goToWord(idx,{noAudio:true}),50);
  closeMoreMenu();
};

let ocrDocRef=null;
// Devanagari combining marks (matras, anusvara, visarga, candrabindu, nukta,
// virama, and related vowel-sign variants) that can never legally start a
// word -- they must follow a consonant. A meaningful fraction of words
// starting with one of these is a strong, font-agnostic signal that the
// PDF's text layer comes from a legacy non-Unicode Hindi font (Kruti Dev,
// DevLys, Chanakya, and similar were common in Indian publishing) rather
// than genuine extracted text -- the glyphs render correctly in a normal
// viewer, but the underlying character codes aren't real Unicode.
const DEVANAGARI_BAD_START = /^[\u0900-\u0903\u093A\u093C\u093E-\u094D\u0951-\u0957\u0962\u0963]/;
function looksLikeGarbledDevanagari(){
  let checked=0, bad=0;
  for (const w of Reader.words){
    if (w.skip) continue;
    const t=w.text;
    if (!/[\u0900-\u097F]/.test(t)) continue; // only count words with some Devanagari content
    checked++;
    if (DEVANAGARI_BAD_START.test(t)) bad++;
    if (checked>=2000) break; // sampling this many words is plenty to detect systemic corruption
  }
  return checked>=30 && (bad/checked) > 0.04;
}

function showOcrBar(doc, reason){
  ocrDocRef=doc;
  $("#ocrMsg").textContent = reason==="comic"
    ? "These are page images. Run OCR so the text can be read aloud and highlighted (works offline; may take a while for long comics)."
    : reason==="garbled"
    ? "This page displays fine, but its underlying text looks scrambled — likely a legacy (non-Unicode) font. Run OCR so it can be read aloud correctly (works offline)."
    : "This page displays fine, but little selectable text was found underneath it — likely a scan. Run OCR so it can be read aloud (works offline).";
  if (reason==="garbled") $("#ocrLangOrder").value="hin+eng";
  if (reason==="comic") $("#ocrLangOrder").value="eng+hin";
  $("#ocrProg").hidden=true; $("#ocrCancel").hidden=true; $("#ocrRun").hidden=false; $("#ocrRun").disabled=false; $("#ocrDismiss").hidden=false; $("#ocrLangOrder").hidden=false;
  // the banner no longer pops up on its own: "Run OCR" lives in the ⋮ menu and opens it on demand
}
function revealOcrBar(){ if(ocrDocRef) $("#ocrBar").classList.add("show"); }
function hideOcrBar(clear){ $("#ocrBar").classList.remove("show"); if(clear) ocrDocRef=null; }
$("#ocrDismiss").onclick=hideOcrBar;
$("#ocrMenuBtn").onclick=()=>{ closeMoreMenu(); revealOcrBar(); };
$("#ocrCancel").onclick=()=>{ OCR.cancel=true; $("#ocrCancel").disabled=true; $("#ocrMsg").textContent="Cancelling…"; };
$("#ocrRun").onclick=async()=>{
  if(!ocrDocRef) return; const doc=ocrDocRef; Speech.stop();
  const langOrder=$("#ocrLangOrder").value;
  $("#ocrRun").hidden=true; $("#ocrDismiss").hidden=true; $("#ocrLangOrder").hidden=true; $("#ocrCancel").hidden=false; $("#ocrCancel").disabled=false;
  $("#ocrProg").hidden=false; $("#ocrProg").value=0; $("#ocrMsg").textContent="Starting OCR engine…";
  let curPage=1, totalPages=1;
  try{
    const result=await OCR.run(doc,(p)=>{
      if(p.page){ curPage=p.page; totalPages=p.pages; $("#ocrMsg").textContent=`OCR — page ${p.page} of ${p.pages}…`; }
      if(typeof p.frac==="number"){ $("#ocrProg").value=Math.min(100,Math.round(((curPage-1)+p.frac)/totalPages*100)); }
    }, langOrder);
    const blocks=result.blocks;
    if(OCR.cancel){ hideOcrBar(); setStatus("OCR cancelled."); return; }
    if(!blocks.length){ $("#ocrMsg").textContent="OCR found no readable text on these pages."; $("#ocrCancel").hidden=true; $("#ocrDismiss").hidden=false; return; }
    doc.ocrText=blocks; doc._ctx={pages:result.pages};
    const stored=await DB.getDoc(doc.id); stored.ocrText=blocks; stored._ctx=doc._ctx; await DB.putDoc(stored);
    hideOcrBar(true); finishOpen(stored,blocks,true); UI.refreshLibrary();
  }catch(err){ console.error(err);
    $("#ocrMsg").textContent="OCR failed: "+(err.message||err);
    $("#ocrCancel").hidden=true; $("#ocrDismiss").hidden=false; $("#ocrRun").hidden=false; $("#ocrRun").disabled=false;
  }
};

function updatePageNav(){
  const nav=$("#pageNav"); const tp=Reader.totalPages||0;
  if (false){
    nav.hidden=false;
    $("#pageInput").max=tp; $("#pageInput").value=1;
    $("#pageTotal").textContent=tp;
  } else {
    nav.hidden=true;
  }
}
function goToPage(){
  const n=parseInt($("#pageInput").value,10);
  if(!Number.isFinite(n)) return;
  const idx=Reader.wordIndexForPage(n);
  if(idx==null){ setStatus("No content found for that page."); return; }
  Reading.markBack(); Reading.goToWord(idx,{noAudio:true});
}
$("#pageGoBtn").onclick=goToPage;
async function goToPageDialog(){
  if(UI.activeId!=null && Reading.imageOnly()){
    const total=Reader.totalPages||1, cur=Reading.pageNow();
    const r=await dlg({title:"Go to page",msg:"You are on page "+cur+" of "+total+". Type a page number.",input:{value:"",placeholder:"1 – "+total},ok:"Go"});
    if(!r||!r.ok) return; const k=parseInt(String(r.value||"").trim(),10); if(!Number.isFinite(k)){ toast("Enter a page number"); return; }
    const pg=clamp(k,1,total); if(k>total) toast("Last page is "+total);
    Reading.markBack(); Reading.goToPageNo(pg);
    return;
  }
  const n=Reader.words.length; if(UI.activeId==null || !n) return;
  const pos=Reading.pos||0; let cur, total, approx=false, mode;
  if(Reader.mode==="pdf" || (!Pager.on && Reader.totalPages>1)){
    mode="doc"; total=Reader.totalPages||1;
    cur=(Reader.mode==="pdf"?(Reading.anchor&&Reading.anchor.p):(Reader.words[pos]&&Reader.words[pos].page))||1;
  } else if(Pager.on){ mode="pager"; cur=Pager.idx+1; total=Pager.count; approx=Pager.chunks&&Pager.chunks.some(c=>!c._measured); }
  else { mode="est"; total=Math.max(1,Math.round(n/250)); cur=Math.min(total,Math.floor(pos/n*total)+1); approx=true; }
  const p=dlg({title:"Go to page",msg:"You are on page "+cur+" of "+(approx?"about ":"")+total+". Type a page number, or a percentage such as 40%.",input:{value:"",placeholder:"1 – "+total},ok:"Go"});
  const inp=$("#dlgInput"); inp.setAttribute("inputmode","text"); 
  const r=await p; if(!r||!r.ok) return;
  const txt=String(r.value||"").trim(); if(!txt) return;
  let idx=null;
  if(/%$/.test(txt)){ const pc=parseFloat(txt); if(Number.isFinite(pc)) idx=Math.round(clamp(pc,0,100)/100*(n-1)); }
  else {
    const k=parseInt(txt,10); if(!Number.isFinite(k)){ toast("Enter a page number"); return; }
    const pg=clamp(k,1,Math.max(1,total));
    if(mode==="doc") idx=Reader.wordIndexForPage(pg);
    else if(mode==="pager"){ const t=clamp(pg-1,0,Pager.count-1); idx=t===0?0:Pager.firstWord(t); }
    else idx=Math.floor((pg-1)/total*n);
    if(k>total) toast("Last page is "+total);
  }
  if(idx==null){ toast("No content found for that page"); return; }
  Reading.markBack(); Reading.goToWord(clamp(idx,0,n-1),{noAudio:true});
}
$("#gotoPageBtn").onclick=()=>{ closeMoreMenu(); goToPageDialog(); };
$("#searchMenuBtn").onclick=()=>{ closeMoreMenu(); Nav.open("search"); };
$("#wordHint").onclick=()=>goToPageDialog();

let _resizeSettleT=0, _lastReaderW=0;
let _rzA=null, _rzT=0;
function holdPosition(){   // keeps the reading spot through rotation / panel resizes (scroll mode)
  if(!_rzA){ _rzA=Reading.stableAnchor(); Reading.suspend++; }
  if(_rzA) Reading.restoreAnchor(_rzA);
  clearTimeout(_rzT);
  _rzT=setTimeout(()=>{ if(_rzA) Reading.restoreAnchor(_rzA); requestAnimationFrame(()=>{ if(_rzA) Reading.restoreAnchor(_rzA); Reading.suspend=Math.max(0,Reading.suspend-1); _rzA=null; Reading.update(true); }); }, 320);
}
function handleReaderResize(force){
  if (typeof Pager!=="undefined" && Pager.on){ Pager.onResize(); return; }
  const rw=$("#reader").clientWidth, widthChanged = force===true || Math.abs(rw-_lastReaderW)>1; _lastReaderW=rw;
  const live = UI.activeId!=null && !Shelf.visible && (Reader.words.length>0 || Reading.imageOnly());
  if (Reader.mode!=="pdf"){ if(widthChanged && live) holdPosition(); return; }
  const apply=()=>{
    Object.keys(Reader.pageWrappers).forEach(pStr=>{
      const p=Number(pStr), wrapper=Reader.pageWrappers[p];
      if (wrapper.dataset.rendered==="1"){
        Reader.pageDisplayScale[p] = wrapper.clientWidth/(Reader.pagePtWidth[p]||612);
      }
    });
    // reposition (never scroll to) the audio highlight, then re-render sharp canvases
    if (lastHi>=0 && Speech.playing) highlightPdf(lastHi, true);
  };
  if (widthChanged && live){ apply(); holdPosition(); } else apply();
  clearTimeout(_resizeSettleT);
  _resizeSettleT=setTimeout(()=>{
    const redo=()=>Object.keys(Reader.pageWrappers).forEach(pStr=>{
      const p=Number(pStr), wrapper=Reader.pageWrappers[p];
      if (wrapper.dataset.rendered==="1"){ wrapper.dataset.rendered="0"; renderPageCanvas(wrapper,p); }
    });
    if (live && Reading.withAnchor && !_rzA) Reading.withAnchor(redo); else redo();
  }, 300);
}
/* overlay watchdog: a full-screen scrim/dim layer that outlives its owner shows up as a grey tint. Anything visible without an owner is switched off. */
function healOverlays(){
  try{
    const sc=$("#sheetScrim"); if(sc && !sc.hidden && $("#settingsSheet").hidden && $("#navSheet").hidden) sc.hidden=true;
    const dg=$("#dlg"); if(dg && !dg.hidden && !_dlgResolve) dg.hidden=true;
    const mm=$("#moreMenu"); if(document.body.classList.contains("menuOpen") && mm.hidden) document.body.classList.remove("menuOpen");
    document.querySelectorAll(".scrim.show").forEach(x=>x.classList.remove("show"));
    const root=document.documentElement;
    if(root.classList.contains("hasDim") && !(RS.dim>0)) root.classList.remove("hasDim");
    if(root.classList.contains("hasWarm") && !(RS.warm>0)) root.classList.remove("hasWarm");
    const nm=$("#noteModal"); if(nm && !nm.hidden && !Annot.selecting && !Annot.editing) { /* note editor needs a selection/edit target */ }
  }catch(e){}
}
setInterval(healOverlays,2500);
["resize","orientationchange","visibilitychange","focus","pageshow"].forEach(ev=>window.addEventListener(ev,()=>setTimeout(healOverlays,120)));

new ResizeObserver(()=>handleReaderResize()).observe($("#reader"));

function openMoreMenu(){
  const menu=$("#moreMenu");
  const inDoc=UI.activeId!=null && !Shelf.visible && (Reader.words.length>0 || Reading.imageOnly());
  $("#ocrMenuBtn").hidden = !(UI.activeId!=null && !Shelf.visible && ocrDocRef && ocrDocRef.id===UI.activeId && !$("#ocrBar").classList.contains("show"));
  if(inDoc) DB.getMeta(UI.activeId).then(m=>{ $("#finishBtn span").textContent=(m&&m.finished)?"Mark unfinished":"Mark finished"; }).catch(()=>{});
  menu.querySelectorAll("[data-needdoc]").forEach(b=>{ b.hidden=!inDoc || (Reading.imageOnly() && (b.id==="saveTextBtn"||b.id==="searchMenuBtn")); });
  menu.hidden=false; document.body.classList.add("menuOpen");
}
function closeMoreMenu(){ $("#moreMenu").hidden=true; document.body.classList.remove("menuOpen"); }
$("#moreBtn").onclick=(e)=>{ e.stopPropagation(); $("#moreMenu").hidden ? openMoreMenu() : closeMoreMenu(); };
document.addEventListener("click",(e)=>{
  const menu=$("#moreMenu");
  if (!menu.hidden && !menu.contains(e.target) && e.target!==$("#moreBtn") && !$("#moreBtn").contains(e.target)) closeMoreMenu();
});
// Selecting the theme or view-mode item keeps the menu open (their own
// handlers already run above); only Page-jump's Go button and Fullscreen
// should close it, since those represent a completed action.
$("#pageGoBtn").addEventListener("click", closeMoreMenu);
$("#fullscreenBtn").onclick=()=>toggleFullscreen(true);
$("#exitFullscreenBtn").onclick=()=>toggleFullscreen(false);
$("#pageInput").addEventListener("keydown",(e)=>{ if(e.key==="Enter") goToPage(); });

function handleWordTap(i){ /* superseded by Reading.onTap (tap zones); kept so old callers don't break */ }

/* ---------- highlights & notes ---------- */
// One record covers both: a highlight is just a record with note:"". Presence
// of non-empty note text is what shows the small note-icon marker. This
// avoids a separate "type" field and the branching that would come with it.
function wordIndexAtEvent(e){
  const hit = document.elementFromPoint(e.clientX, e.clientY);
  if (!hit) return null;
  if (Reader.mode==="text"){
    if (HL.ok) return HL.wordAt(e.clientX, e.clientY, false);
    Reader.matAtPoint(e.clientX, e.clientY);
    const span=hit.closest(".w"); if(!span) return null;
    return parseInt(span.dataset.i,10);
  }
  const wrapper=hit.closest(".pdfpage"); if(!wrapper) return null;
  const p=Number(wrapper.dataset.page);
  const canvas=wrapper.querySelector("canvas"); if(!canvas) return null;
  const rect=canvas.getBoundingClientRect();
  const scale=rect.width/(Reader.pagePtWidth[p]||612);
  const px=(e.clientX-rect.left)/scale, py=(e.clientY-rect.top)/scale;
  return Reader.wordIndexNearPoint(p, px, py);
}

/* Highlights and selection are PAINTED over plain text with the CSS Custom Highlight API: no per-word
   elements, no layout, no class toggling across the book. Older WebViews fall back to the span classes. */
const HL = {
  ok: typeof CSS!=="undefined" && !!CSS.highlights && typeof Highlight!=="undefined" && !!document.caretRangeFromPoint,
  sets:{}, byBlock:new Map(),
  set(name){ let h=this.sets[name]; if(!h){ h=this.sets[name]=new Highlight(); h.priority = name==="bux-sel" ? 2 : (name==="hl-note" ? 1 : 0); CSS.highlights.set(name,h); } return h; },
  offs(B){ if(!B.offs){ const o=new Int32Array(B.n); let acc=0; for(let k=0;k<B.n;k++){ o[k]=acc; acc+=Reader.words[B.first+k].text.length+1; } B.offs=o; } return B.offs; },
  point(B, off, isStart){
    const tw=document.createTreeWalker(B.p, NodeFilter.SHOW_TEXT); let n, acc=0, last=null;
    while((n=tw.nextNode())){ const end=acc+n.length; if(isStart ? off<end : off<=end) return [n, off-acc]; acc=end; last=n; }
    return last ? [last,last.length] : [B.p,0];
  },
  blockRange(B, s, e){   // words s..e, both inside block B
    const o=this.offs(B), r=document.createRange();
    const a=this.point(B, o[s-B.first], true), z=this.point(B, o[e-B.first]+Reader.words[e].text.length, false);
    r.setStart(a[0],a[1]); r.setEnd(z[0],z[1]); return r;
  },
  paint(name, a, b){
    const wa=Reader.words[a], wb=Reader.words[b]; if(!wa||!wb) return;
    for(let bi=wa.b; bi<=wb.b; bi++){
      const B=Reader.blocks[bi]; if(!B||!B.n) continue;
      const s=Math.max(a,B.first), e=Math.min(b,B.first+B.n-1); if(e<s) continue;
      const rec={name,s,e,r:this.blockRange(B,s,e)}; this.set(name).add(rec.r);
      let l=this.byBlock.get(bi); if(!l) this.byBlock.set(bi,l=[]); l.push(rec);
    }
  },
  // a paragraph's text nodes were replaced (spans made or dropped, or the paragraph moved): re-anchor its ranges
  refresh(B){
    const l=this.ok && this.byBlock.get(B.bi); if(!l) return;
    for(const rec of l){ const h=this.set(rec.name); h.delete(rec.r); rec.r=this.blockRange(B,rec.s,rec.e); h.add(rec.r); }
  },
  refreshAll(){ if(!this.ok) return; for(const bi of this.byBlock.keys()){ const B=Reader.blocks[bi]; if(B) this.refresh(B); } },
  clear(test){
    if(!this.ok) return;
    for(const [bi,l] of this.byBlock){
      const keep=l.filter(rec=>{ if(!test || test(rec.name)){ this.set(rec.name).delete(rec.r); return false; } return true; });
      if(keep.length) this.byBlock.set(bi,keep); else this.byBlock.delete(bi);
    }
  },
  rect(i){
    const w=Reader.words[i], B=w&&Reader.blocks[w.b]; if(!B) return null;
    const r=this.blockRange(B,i,i); return r.getClientRects()[0] || null;
  },
  // word under a screen point, found from the caret position, so no spans are needed
  wordAt(x, y, strict){
    const h=document.elementFromPoint(x,y); const p=h&&h.closest&&h.closest("#content p"); const B=p&&p._B; if(!B||!B.n) return null;
    const c=document.caretRangeFromPoint(x,y); if(!c||c.startContainer.nodeType!==3||!p.contains(c.startContainer)) return null;
    const tw=document.createTreeWalker(p, NodeFilter.SHOW_TEXT); let n, off=0; while((n=tw.nextNode()) && n!==c.startContainer) off+=n.length; off+=c.startOffset;
    const o=this.offs(B); let lo=0, hi=B.n-1, k=0; while(lo<=hi){ const m=(lo+hi)>>1; if(o[m]<=off){ k=m; lo=m+1; } else hi=m-1; }
    if(!strict) return B.first+k;
    for(const j of [k,k-1,k+1]){
      if(j<0||j>=B.n) continue;
      for(const rc of this.blockRange(B,B.first+j,B.first+j).getClientRects()) if(x>=rc.left-5 && x<=rc.right+5 && y>=rc.top-7 && y<=rc.bottom+7) return B.first+j;
    }
    return null;
  }
};

const Annot = {
  items:[], selecting:false, startIdx:null, endIdx:null, _selPreviewEl:null,

  async loadForDoc(docId){
    try{ this.items = await DB.annotationsForDoc(docId) || []; }catch(e){ this.items=[]; }
    this.renderAll();
  },
  startSelection(idx){
    if (!Reader.words[idx]) return;
    this.selecting=true; this.startIdx=idx; this.endIdx=idx;
    this._showSelectionOverlay(); this._showToolbar();
  },
  extendSelection(idx){
    if (!this.selecting || !Reader.words[idx]) return;
    if (Reader.mode==="pdf" && Reader.words[idx].page !== Reader.words[this.startIdx].page) return; // keep selection within one page in pdf mode
    this.endIdx=idx;
    this._showSelectionOverlay(); this._positionToolbar();
  },
  cancelSelection(){
    this.selecting=false; this.startIdx=null; this.endIdx=null;
    this._clearSelectionOverlay();
    $("#annotToolbar").hidden=true;
  },
  range(){ if(this.startIdx==null||this.endIdx==null) return [0,-1]; return [Math.min(this.startIdx,this.endIdx), Math.max(this.startIdx,this.endIdx)]; },

  _wordSpanBBox(a,b,page){
    let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
    for(let i=a;i<=b;i++){ const w=Reader.words[i]; if(!w||w.x==null||(page!=null&&w.page!==page)) continue;
      minX=Math.min(minX,w.x); maxX=Math.max(maxX,w.x+w.w); minY=Math.min(minY,w.y); maxY=Math.max(maxY,w.y+w.h); }
    return minX===Infinity ? null : {x:minX,y:minY,w:maxX-minX,h:maxY-minY};
  },
  // one box per printed line, from the first selected word on it to the last
  _lineRects(a,b,page){
    const out=[]; let r=null;
    for(let i=a;i<=b;i++){
      const w=Reader.words[i]; if(!w||w.x==null||(page!=null&&w.page!==page)) continue;
      const mid=w.y+w.h/2;
      if(r && mid>r.y && mid<r.y+r.h && w.x>=r.x1-w.h && w.x-r.x1<w.h*4){
        r.x1=Math.max(r.x1,w.x+w.w); const top=Math.min(r.y,w.y), bot=Math.max(r.y+r.h,w.y+w.h); r.y=top; r.h=bot-top;
      } else { r={x:w.x, x1:w.x+w.w, y:w.y, h:w.h}; out.push(r); }
    }
    return out.map(r=>({x:r.x, y:r.y, w:r.x1-r.x, h:r.h*1.1}));   // a little extra below for descenders
  },
  _showSelectionOverlay(){
    this._clearSelectionOverlay();
    const [a,b]=this.range();
    if (Reader.mode==="pdf"){
      const page=Reader.words[a].page; const wrapper=Reader.pageWrappers[page]; if(!wrapper) return;
      const scale=Reader.pageDisplayScale[page]||(wrapper.clientWidth/(Reader.pagePtWidth[page]||612));
      this._lineRects(a,b,page).forEach(bb=>{
        const elx=el("div"); elx.className="pdfannot sel-preview-pdf"; elx.dataset.color="yellow";
        elx.style.left=(bb.x*scale)+"px"; elx.style.top=(bb.y*scale)+"px";
        elx.style.width=(bb.w*scale)+"px"; elx.style.height=(bb.h*scale)+"px";
        wrapper.appendChild(elx); this._selPreviewEl=elx;
      });
    } else if (HL.ok){
      HL.paint("bux-sel",a,b); this._joinParas(a,b,"hlj-sel");
    } else {
      for(let i=a;i<=b;i++){ const w=Reader.words[i]; if(w&&w.span) w.span.classList.add("sel-preview"); }
      this._joinParas(a,b,"hlj-sel");
    }
  },
  // paint the gap between two paragraphs when a highlight runs from one into the next
  _joinParas(a,b,cls){
    if (HL.ok){
      const x=Reader.words[a], y=Reader.words[b]; if(!x||!y) return;
      for(let bi=x.b; bi<y.b; bi++){ const B=Reader.blocks[bi]; if(B) B.p.classList.add("hlj",cls); }
      return;
    }
    let prev=null;
    for(let i=a;i<=b;i++){
      const w=Reader.words[i]; const sp=w && w.span; const p=sp && sp.parentNode && sp.parentNode.closest ? sp.parentNode.closest("p") : null;
      if(prev && p && p!==prev){ prev.classList.add("hlj",cls); }
      if(p) prev=p;
    }
  },
  _clearSelectionOverlay(){
    HL.clear(n=>n==="bux-sel");
    document.getElementById("content").querySelectorAll("p.hlj-sel").forEach(p=>p.classList.remove("hlj-sel", ...(/hlj-(yellow|green|pink|blue)/.test(p.className)?[]:["hlj"])));
    document.querySelectorAll(".sel-preview-pdf").forEach(n=>n.remove()); this._selPreviewEl=null;
    if (!HL.ok) document.querySelectorAll(".w.sel-preview").forEach(s=>s.classList.remove("sel-preview"));
  },
  _showToolbar(){ $("#annotToolbar").hidden=false; this._positionToolbar(); },
  // existing highlights/notes that the current selection touches
  overlapping(){
    const [a,b]=this.range(); if(b<a) return [];
    return this.items.filter(x=>x.startWord<=b && x.endWord>=a);
  },
  _positionToolbar(){
    const bar=$("#annotToolbar"); if(bar.hidden || document.body.classList.contains("selDragging")) return;   // the menu appears when the finger lifts
    $("#annotRemoveBtn").hidden=!this.overlapping().length;
    let rect=null;
    if (Reader.mode==="pdf" && this._selPreviewEl){   // the whole selection: all of its line boxes
      const rs=[...document.querySelectorAll(".sel-preview-pdf")].map(n=>n.getBoundingClientRect());
      const top=Math.min(...rs.map(r=>r.top)), bottom=Math.max(...rs.map(r=>r.bottom)), left=Math.min(...rs.map(r=>r.left)), right=Math.max(...rs.map(r=>r.right));
      rect={top,bottom,left,right,width:right-left,height:bottom-top};
    }
    else { const [x,y]=this.range(), f=wordClientRect(x), l=wordClientRect(y);   // clear the whole selection, not just its last word
      if (f && l) rect={ top:Math.min(f.top,l.top), bottom:Math.max(f.bottom,l.bottom), left:Math.min(f.left,l.left), width:Math.max(f.right,l.right)-Math.min(f.left,l.left) }; }
    if (!rect) return;
    const barW=bar.offsetWidth||220, barH=bar.offsetHeight||48;
    const cs=getComputedStyle(document.documentElement), sat=parseFloat(cs.getPropertyValue("--sat"))||0;
    const topMin=Math.max(8, sat+8) + (document.body.classList.contains("reading") && !document.body.classList.contains("chrome-hidden") ? 56 : 0);
    let left=rect.left+rect.width/2-barW/2;
    left=Math.max(8,Math.min(left, window.innerWidth-barW-8));
    let top=rect.top-barH-10;
    if (top<topMin){ top=rect.bottom+44; }                                   // no room above: go below the selection handles
    top=Math.max(topMin, Math.min(top, window.innerHeight-barH-70));       // always fully on screen
    bar.style.left=left+"px"; bar.style.top=top+"px";
  },

  exact(a,b){ return this.items.find(x=>x.startWord===a && x.endWord===b); },
  // tapping a highlight selects it, which opens its menu (colour, note, copy, remove)
  openAt(idx){
    const x=this.items.find(y=>y.startWord<=idx && y.endWord>=idx); if(!x || !Reader.words[x.startWord] || !Reader.words[x.endWord]) return false;
    this.startSelection(x.startWord); SelDrag.anchor=x.startWord; this.extendSelection(x.endWord); return true;
  },
  async saveHighlight(color){
    const [a,b]=this.range(); if(b<a) return;
    const newId=()=>crypto.randomUUID?crypto.randomUUID():String(Date.now()+Math.random());
    const exact=this.exact(a,b);
    let rec;
    if (exact){ rec=Object.assign(exact,{ color, ut:Date.now() }); }   // recolour in place, note kept
    else {
      // overlapping or touching highlights of the same colour merge into one
      const same=this.items.filter(x=>x.color===color && x.startWord<=b+1 && x.endWord>=a-1 && (Reader.mode!=="pdf" || x.page===Reader.words[a].page));
      const s=Math.min(a, ...same.map(x=>x.startWord)), e=Math.max(b, ...same.map(x=>x.endWord));
      rec={ id:newId(), docId:UI.activeId, page:(Reader.words[s]?Reader.words[s].page:null), startWord:s, endWord:e, color, note:same.map(x=>x.note).filter(Boolean).join("\n"), createdAt:Date.now() };
      for (const x of same){ try{ await DB.delAnnotation(x.id); }catch(err){} }
      this.items=this.items.filter(x=>!same.includes(x));
      this.items.push(rec);
    }
    try{ await DB.putAnnotation(rec); }catch(err){}
    try{ navigator.vibrate && navigator.vibrate(8); }catch(err){}
    this.cancelSelection(); this.renderAll();
  },
  openNoteEditor(existing){
    const [selA,selB]=this.range();
    const a=existing?existing.startWord:selA, b=existing?existing.endWord:selB;
    if (b<a) return;
    $("#noteModalTitle").textContent = existing ? "Edit note" : "Add note";
    $("#noteModalQuote").textContent = Reader.textFrom(a,b).slice(0,180);
    $("#noteText").value = existing ? (existing.note||"") : "";
    $("#noteDeleteBtn").hidden = !existing;
    const modal=$("#noteModal");
    modal.dataset.editingId = existing ? existing.id : "";
    modal.dataset.startWord = a; modal.dataset.endWord = b;
    modal.dataset.color = existing ? existing.color : "blue";
    modal.hidden=false;
    setTimeout(()=>$("#noteText").focus(),50);
  },
  async saveNote(){
    const modal=$("#noteModal");
    const text=$("#noteText").value.trim();
    const a=parseInt(modal.dataset.startWord,10), b=parseInt(modal.dataset.endWord,10);
    const editingId=modal.dataset.editingId; const existing0=editingId?this.items.find(x=>x.id===editingId):null;
    const id=editingId || (crypto.randomUUID?crypto.randomUUID():String(Date.now()+Math.random()));
    const rec={ id, docId:UI.activeId, page:(Reader.words[a]?Reader.words[a].page:null), startWord:a, endWord:b, color:modal.dataset.color||"blue", note:text, createdAt:(existing0&&existing0.createdAt)||Date.now(), ut:Date.now() };
    try{ await DB.putAnnotation(rec); }catch(e){}
    const idx=this.items.findIndex(x=>x.id===id);
    if (idx>=0) this.items[idx]=rec; else this.items.push(rec);
    modal.hidden=true; this.cancelSelection(); this.renderAll();
  },
  async deleteAnnotation(id){
    try{ await DB.delAnnotation(id); }catch(e){}
    this.items=this.items.filter(x=>x.id!==id);
    this.renderAll();
    $("#noteModal").hidden=true;
  },

  renderAll(){
    document.querySelectorAll(".pdfannot:not(.sel-preview-pdf)").forEach(n=>n.remove());
    document.querySelectorAll(".w.hl-yellow,.w.hl-green,.w.hl-pink,.w.hl-blue").forEach(s=>s.classList.remove("hl-yellow","hl-green","hl-pink","hl-blue"));
    document.querySelectorAll("p.hlj:not(.hlj-sel)").forEach(p=>p.classList.remove("hlj","hlj-yellow","hlj-green","hlj-pink","hlj-blue"));
    document.querySelectorAll(".note-icon").forEach(n=>n.remove());
    HL.clear(n=>n!=="bux-sel");
    this.items.forEach(a=>this.renderOne(a));
  },
  renderOne(a){
    if (Reader.mode==="pdf"){
      const wrapper=Reader.pageWrappers[a.page]; if(!wrapper || wrapper.dataset.rendered!=="1") return; // re-drawn when that page's canvas renders, see renderPageCanvas
      const scale=Reader.pageDisplayScale[a.page]||(wrapper.clientWidth/(Reader.pagePtWidth[a.page]||612));
      const rects=this._lineRects(a.startWord,a.endWord,a.page); const bb=rects[0]; if(!bb) return;
      rects.forEach(r=>{
        const rectEl=el("div"); rectEl.className="pdfannot"; rectEl.dataset.color=a.color;
        rectEl.style.left=(r.x*scale)+"px"; rectEl.style.top=(r.y*scale)+"px";
        rectEl.style.width=(r.w*scale)+"px"; rectEl.style.height=(r.h*scale)+"px";
        rectEl.addEventListener("click",(e)=>{ e.stopPropagation(); Annot.openNoteEditor(a); });
        wrapper.appendChild(rectEl);
      });
      if (a.note){
        const marker=el("div"); marker.className="pdfannot note-marker";
        marker.style.left=Math.max(0,bb.x*scale-8)+"px"; marker.style.top=(bb.y*scale-8)+"px";
        marker.style.background = a.color==="yellow"?"#ffe066":a.color==="green"?"#8ce99a":a.color==="pink"?"#ffa8c5":"#8ecdf7";
        marker.innerHTML='<svg viewBox="0 0 24 24"><path d="M4 4h16v12H8l-4 4V4z"/></svg>';
        marker.addEventListener("click",(e)=>{ e.stopPropagation(); Annot.openNoteEditor(a); });
        wrapper.appendChild(marker);
      }
    } else if (HL.ok){
      const end=Math.min(a.endWord, Reader.words.length-1);
      HL.paint("hl-"+a.color, a.startWord, end); if (a.note) HL.paint("hl-note", a.startWord, end);
      this._joinParas(a.startWord, end, "hlj-"+a.color);
    } else {
      for(let i=a.startWord;i<=a.endWord;i++){ const w=Reader.words[i]; if(w&&w.span) w.span.classList.add("hl-"+a.color); }
      this._joinParas(a.startWord,a.endWord,"hlj-"+a.color);
      if (a.note){
        const w=Reader.words[a.startWord];
        if (w&&w.span&&w.span.parentNode){
          const icon=el("span","note-icon");
          icon.innerHTML='<svg viewBox="0 0 24 24"><path d="M4 4h16v12H8l-4 4V4z"/></svg>';
          icon.addEventListener("click",(e)=>{ e.stopPropagation(); Annot.openNoteEditor(a); });
          w.span.parentNode.insertBefore(icon, w.span);
        }
      }
    }
  }
};

let _lpDown=false, _lpTimer=null, _lpStartX=0, _lpStartY=0, _lpFired=false, _suppressNextClick=false, _suppressClickT=null;
const LP_MS=300, LP_MOVE_TOL=18;   // hold time before the highlight toolbar appears; tolerance so finger jitter doesn't cancel the hold
function suppressNextClick(){
  _suppressNextClick=true;
  // Safety net: if for any reason the click event never actually fires
  // (so our own click handler never gets a chance to consume this flag),
  // it self-clears shortly after -- a stale "true" here would otherwise
  // silently break every future tap-to-read.
  clearTimeout(_suppressClickT);
  _suppressClickT=setTimeout(()=>{ _suppressNextClick=false; }, 400);
}
/* ---- press-and-drag selection (long-press a word, drag to extend; handles to adjust) ---- */
// strict hit-test: a press must be ON a word (or within a hair of one), never on blank space
function wordIndexStrict(e){
  if (Reader.mode==="text"){
    if (HL.ok) return HL.wordAt(e.clientX, e.clientY, true);
    Reader.matAtPoint(e.clientX, e.clientY);
    for (const dx of [0,-5,5]){
      const hit=document.elementFromPoint(e.clientX+dx, e.clientY); const sp=hit&&hit.closest&&hit.closest(".w");
      if (sp) return parseInt(sp.dataset.i,10);
    }
    return null;
  }
  const idx=wordIndexAtEvent(e); if (idx==null) return null;
  const w=Reader.words[idx]; const hit=document.elementFromPoint(e.clientX,e.clientY); const wr=hit&&hit.closest&&hit.closest(".pdfpage"); if(!wr||!w) return null;
  const p=Number(wr.dataset.page), cv=wr.querySelector("canvas"); if(!cv) return null;
  const rc=cv.getBoundingClientRect(); const sc=rc.width/(Reader.pagePtWidth[p]||612);
  const px=(e.clientX-rc.left)/sc, py=(e.clientY-rc.top)/sc;
  const pad=Math.max(4,w.h*0.5);
  return (px>=w.x-pad && px<=w.x+w.w+pad && py>=w.y-pad && py<=w.y+w.h+pad) ? idx : null;
}
function wordClientRect(i){
  const w=Reader.words[i]; if(!w) return null;
  if (Reader.mode==="text") return HL.ok ? HL.rect(i) : (w.span ? w.span.getBoundingClientRect() : null);
  const wr=Reader.pageWrappers[w.page]; if(!wr||w.x==null) return null;
  const cv=wr.querySelector("canvas"); const rc=(cv||wr).getBoundingClientRect();
  const sc=rc.width/(Reader.pagePtWidth[w.page]||612);
  return {left:rc.left+w.x*sc, right:rc.left+(w.x+w.w)*sc, top:rc.top+w.y*sc, bottom:rc.top+(w.y+w.h)*sc};
}
const SelDrag = {
  mode:null, anchor:null, timer:0, edge:0, x:0, y:0, startX:0, startY:0, pid:null,
  handles:null,
  ensureHandles(){
    if (this.handles) return;
    this.handles=["a","b"].map(k=>{ const h=el("div"); h.className="selHandle"; h.dataset.k=k; h.hidden=true; document.body.appendChild(h);
      h.addEventListener("pointerdown",(e)=>{ e.preventDefault(); e.stopPropagation();
        const [lo,hi]=Annot.range(); this.anchor = (k==="a") ? hi : lo; this.mode="handle"; this.pid=e.pointerId;
        try{ h.setPointerCapture(e.pointerId); }catch(_){}
        document.body.classList.add("selDragging"); this.x=e.clientX; this.y=e.clientY; });
      h.addEventListener("pointermove",(e)=>{ if(this.mode!=="handle") return; this.x=e.clientX; this.y=e.clientY-26; this.queue(); });
      const up=()=>{ if(this.mode==="handle") this.end(); };
      h.addEventListener("pointerup",up); h.addEventListener("pointercancel",up);
      return h; });
  },
  position(){
    this.ensureHandles();
    const show = Annot.selecting && Annot.startIdx!=null;
    if (!show){ this.handles.forEach(h=>h.hidden=true); return; }
    const [lo,hi]=Annot.range(); const r1=wordClientRect(lo), r2=wordClientRect(hi);
    const rr=$("#reader").getBoundingClientRect();
    const put=(h,r,x)=>{ if(!r || r.bottom<rr.top || r.top>rr.bottom){ h.hidden=true; return; } h.hidden=false; h.style.left=(x-14)+"px"; h.style.top=(r.bottom-2)+"px"; };
    put(this.handles[0],r1,r1?r1.left:0); put(this.handles[1],r2,r2?r2.right:0);
  },
  queue(){ if(this._raf) return; this._raf=requestAnimationFrame(()=>{ this._raf=0; if(this.mode) this.move(); }); },
  move(){
    const e={clientX:this.x, clientY:this.y};
    let idx=wordIndexAtEvent(e);
    if (idx==null && Reader.mode==="text"){ for(const dx of [-8,8,-16,16]){ idx=wordIndexAtEvent({clientX:this.x+dx,clientY:this.y}); if(idx!=null) break; } }
    if (idx!=null && (idx!==Annot.endIdx || this.anchor!==Annot.startIdx)){ Annot.startIdx=this.anchor; Annot.extendSelection(idx); }
    const rr=$("#reader").getBoundingClientRect();
    this.edge = this.y<rr.top+80 ? -1 : (this.y>rr.bottom-80 ? 1 : 0);
    if (this.edge && !this.scrollT && !Pager.on) this.scrollT=setInterval(()=>{ if(!this.edge||!this.mode){ clearInterval(this.scrollT); this.scrollT=0; return; }
      $("#reader").scrollTop += this.edge*14; this.move(); }, 30);
  },
  end(){
    if(this._raf){ cancelAnimationFrame(this._raf); this._raf=0; this.move(); }
    document.body.classList.remove("selDragging");
    this.mode=null; this.edge=0; clearInterval(this.scrollT); this.scrollT=0; suppressNextClick(); this.position();
    if (Annot.selecting) Annot._positionToolbar();
  }
};
Annot.reposition=function(){ SelDrag.position(); };
{ const _cs=Annot.cancelSelection, _ss=Annot.startSelection, _es=Annot.extendSelection;
  Annot.cancelSelection=function(){ _cs.call(this); SelDrag.mode=null; document.body.classList.remove("selDragging"); SelDrag.position(); };
  Annot.startSelection=function(i){ _ss.call(this,i); SelDrag.position(); };
  Annot.extendSelection=function(i){ _es.call(this,i); SelDrag.position(); }; }

$("#content").addEventListener("pointerdown",(e)=>{
  if (typeof Ink!=="undefined" && Ink.active) return; // stylus is drawing, not selecting
  if (e.pointerType==="mouse" && e.button!==0) return;
  if (!e.isPrimary){ clearTimeout(_lpTimer); _lpTimer=null; return; }   // second finger = pinch, not a press
  _lpFired=false; _lpStartX=e.clientX; _lpStartY=e.clientY; SelDrag.x=e.clientX; SelDrag.y=e.clientY;
  clearTimeout(_lpTimer);
  _lpDown=true;
  _lpTimer=setTimeout(async()=>{
    _lpTimer=null;
    if (Reader.lazy){ _lpFired=true; if (!(await ensureText())) return; }   // PDF text is read on first use
    const idx=wordIndexStrict({clientX:_lpStartX, clientY:_lpStartY});
    if (idx==null) return;                          // pressed blank space: do nothing at all
    _lpFired=true;
    if (Annot.selecting) Annot.cancelSelection();
    document.body.classList.add("selDragging"); Annot.startSelection(idx); SelDrag.anchor=idx; SelDrag.mode="new";
    if (!_lpDown) SelDrag.end();   // the finger lifted while the text was being read
    try{ navigator.vibrate && navigator.vibrate(12); }catch(_){}
  }, LP_MS);
});
$("#content").addEventListener("pointermove",(e)=>{
  if (SelDrag.mode==="new"){ SelDrag.x=e.clientX; SelDrag.y=e.clientY; SelDrag.queue(); return; }
  if (!_lpTimer) return;
  if (Math.hypot(e.clientX-_lpStartX, e.clientY-_lpStartY) > LP_MOVE_TOL){ clearTimeout(_lpTimer); _lpTimer=null; }
});
const _lpCancel=()=>{ _lpDown=false; clearTimeout(_lpTimer); _lpTimer=null; if(SelDrag.mode==="new") SelDrag.end(); };
$("#content").addEventListener("pointerup",()=>{ _lpDown=false; clearTimeout(_lpTimer); _lpTimer=null; if (SelDrag.mode==="new") SelDrag.end(); else if (_lpFired) suppressNextClick(); });
$("#content").addEventListener("pointercancel",_lpCancel);
// a mouse can be released over a selection handle, outside the page: still finish the drag
window.addEventListener("pointerup",()=>{ if(SelDrag.mode==="new"){ _lpDown=false; SelDrag.end(); } });
$("#reader").addEventListener("scroll",()=>{ if(Annot.selecting) SelDrag.position(); },{passive:true});
// while dragging a selection the page must not scroll under the finger
document.addEventListener("touchmove",(e)=>{ if(SelDrag.mode && e.cancelable) e.preventDefault(); },{passive:false});
$("#content").addEventListener("contextmenu",(e)=>e.preventDefault());

$("#annotToolbar").querySelectorAll(".swatch").forEach(btn=>{
  btn.addEventListener("click",()=>Annot.saveHighlight(btn.dataset.color));
});
$("#annotNoteBtn").onclick=()=>{ $("#annotToolbar").hidden=true; const [a,b]=Annot.range(); Annot.openNoteEditor(Annot.exact(a,b)||null); };
$("#annotCancelBtn").onclick=()=>Annot.cancelSelection();
$("#annotRemoveBtn").onclick=async()=>{
  const hit=Annot.overlapping(); if(!hit.length) return;
  const withNote=hit.filter(x=>x.note&&x.note.trim()).length;
  if(withNote && !await dlgConfirm("Remove highlight?",withNote===1?"This highlight has a note attached; the note is removed too.":withNote+" of these highlights have notes; the notes are removed too.","Remove")) return;
  for(const x of hit){ try{ await DB.delAnnotation(x.id); }catch(e){} }
  const ids=new Set(hit.map(x=>x.id)); Annot.items=Annot.items.filter(x=>!ids.has(x.id));
  Annot.cancelSelection(); Annot.renderAll(); toast("Highlight removed");
};
$("#noteCancelBtn").onclick=()=>{ $("#noteModal").hidden=true; Annot.cancelSelection(); };
$("#noteSaveBtn").onclick=()=>Annot.saveNote();
$("#noteDeleteBtn").onclick=()=>{ const id=$("#noteModal").dataset.editingId; if(id) Annot.deleteAnnotation(id); };

/* ---------- stylus ink annotation ----------
   Pen-only free-hand marks over a PDF/comic page. Strokes are stored in PDF-point
   space (like Annot's word boxes) so they stay correctly placed across zoom/resize.
   The canvas per page is created lazily the first time that page renders, and is
   pointer-events:none until ink mode is switched on (see .inkcanvas in css.html). */
const Ink = {
  active:false, color:"#ff3b30", width:2.5, items:[], _drawing:null,

  async loadForDoc(docId){
    try{ this.items = await DB.inkForDoc(docId) || []; }catch(e){ this.items=[]; }
  },
  strokesForPage(page){ return this.items.filter(s=>s.page===page); },

  setAvailable(on){
    $("#inkToolsRow").hidden=!on;
    if(!on && this.active) this.setActive(false);
  },
  setActive(on){
    this.active=!!on;
    $("#inkToolsBtn").classList.toggle("active", this.active);
    $("#inkPanel").hidden=!this.active;
    if(this.active){
      $("#inkPanel").querySelectorAll(".swatch[data-ink-color]").forEach(b=>b.classList.toggle("selected", b.dataset.inkColor===this.color));
      $("#inkWidth").value=this.width;
    }
    Object.keys(Reader.pageWrappers||{}).forEach(p=>{
      const w=Reader.pageWrappers[p], c=w.querySelector(".inkcanvas");
      if(c) c.style.pointerEvents = this.active ? "auto" : "none";
      if(w.dataset.rendered==="1") this.redrawPage(w, Number(p));   // allocate (on) or free (off) the drawing layer
    });
    if(!this.active) this._drawing=null;
  },
  currentPage(){
    let best=null, bestTop=Infinity;
    Object.values(Reader.pageWrappers||{}).forEach(w=>{
      const top=Math.abs(w.getBoundingClientRect().top);
      if (top<bestTop){ bestTop=top; best=Number(w.dataset.page); }
    });
    return best;
  },

  // Called from renderPageCanvas every time a page (re)renders, same pattern as Annot.renderOne.
  redrawPage(wrapper, pageNum){
    let canvas=wrapper.querySelector(".inkcanvas");
    // A full-page canvas per page used to be created for every page ever shown (≈4 MB each) and never freed,
    // which is what made long books slow down. Only pages that actually have drawings (or while drawing) get one.
    if(!this.active && !this.strokesForPage(pageNum).length){ if(canvas){ canvas.width=0; canvas.height=0; } return; }
    if(!canvas){
      canvas=el("canvas","inkcanvas");
      wrapper.insertBefore(canvas, wrapper.querySelector(".pdfpagenum"));
      this._wirePointerEvents(canvas, pageNum);
    }
    const cssW=wrapper.clientWidth||1, cssH=wrapper.clientHeight||1;
    const dpr=Math.min(2, window.devicePixelRatio||1);
    canvas.width=Math.round(cssW*dpr); canvas.height=Math.round(cssH*dpr);
    canvas.style.pointerEvents = this.active ? "auto" : "none";
    const ctx=canvas.getContext("2d");
    ctx.clearRect(0,0,canvas.width,canvas.height);
    const scale=(Reader.pageDisplayScale[pageNum]||(cssW/(Reader.pagePtWidth[pageNum]||612)))*dpr;
    this.strokesForPage(pageNum).forEach(s=>this._paintStroke(ctx, s, scale));
  },
  _paintStroke(ctx, s, scale){
    if(!s.pts || s.pts.length<2) return;
    ctx.save(); ctx.lineCap="round"; ctx.lineJoin="round";
    ctx.strokeStyle=s.color; ctx.lineWidth=Math.max(1,(s.width||2.5)*scale);
    ctx.beginPath(); ctx.moveTo(s.pts[0][0]*scale, s.pts[0][1]*scale);
    for(let i=1;i<s.pts.length;i++) ctx.lineTo(s.pts[i][0]*scale, s.pts[i][1]*scale);
    ctx.stroke(); ctx.restore();
  },

  _wirePointerEvents(canvas, pageNum){
    const toDocPt=(e)=>{
      const rect=canvas.getBoundingClientRect();
      const scale=rect.width/(Reader.pagePtWidth[pageNum]||612);   // measured from the live rect, so it stays right while zoomed in flip mode
      return [(e.clientX-rect.left)/scale, (e.clientY-rect.top)/scale];
    };
    canvas.addEventListener("pointerdown",(e)=>{
      if(!this.active || e.pointerType!=="pen") return;
      e.preventDefault(); e.stopPropagation();
      try{ canvas.setPointerCapture(e.pointerId); }catch(err){}
      this._drawing={page:pageNum, pts:[toDocPt(e)], canvas};
      this._liveDraw(canvas, pageNum);
    });
    canvas.addEventListener("pointermove",(e)=>{
      if(!this._drawing || this._drawing.canvas!==canvas) return;
      e.preventDefault(); e.stopPropagation();
      this._drawing.pts.push(toDocPt(e));
      this._liveDraw(canvas, pageNum);
    });
    const finish=(e)=>{
      if(!this._drawing || this._drawing.canvas!==canvas) return;
      e.preventDefault(); e.stopPropagation();
      const d=this._drawing; this._drawing=null;
      this._commitStroke(d);
    };
    canvas.addEventListener("pointerup", finish);
    canvas.addEventListener("pointercancel", finish);
  },
  _liveDraw(canvas, pageNum){
    this.redrawPage(canvas.closest(".pdfpage"), pageNum); // repaint committed strokes
    const dpr=Math.min(2, window.devicePixelRatio||1);
    const cssW=canvas.closest(".pdfpage").clientWidth||1;
    const scale=(Reader.pageDisplayScale[pageNum]||(cssW/(Reader.pagePtWidth[pageNum]||612)))*dpr;
    this._paintStroke(canvas.getContext("2d"), {pts:this._drawing.pts, color:this.color, width:this.width}, scale);
  },
  async _commitStroke(d){
    if(!d.pts || d.pts.length<2 || !UI.activeId) return;
    const rec={ id:uid(), docId:UI.activeId, page:d.page, color:this.color, width:this.width, pts:d.pts, createdAt:Date.now() };
    try{ await DB.putInk(rec); }catch(e){}
    this.items.push(rec);
    const wrapper=Reader.pageWrappers[d.page]; if(wrapper) this.redrawPage(wrapper, d.page);
  },
  async undo(){
    if(!this.items.length) return;
    let latest=this.items[0];
    for(const s of this.items) if(s.createdAt>latest.createdAt) latest=s;
    try{ await DB.delInk(latest.id); }catch(e){}
    this.items=this.items.filter(s=>s.id!==latest.id);
    const wrapper=Reader.pageWrappers[latest.page]; if(wrapper) this.redrawPage(wrapper, latest.page);
  },
  async clearPage(pageNum){
    const onPage=this.strokesForPage(pageNum); if(!onPage.length) return;
    for(const s of onPage){ try{ await DB.delInk(s.id); }catch(e){} }
    const ids=new Set(onPage.map(s=>s.id));
    this.items=this.items.filter(s=>!ids.has(s.id));
    const wrapper=Reader.pageWrappers[pageNum]; if(wrapper) this.redrawPage(wrapper, pageNum);
  }
};
$("#inkToolsBtn").onclick=()=>{ Ink.setActive(!Ink.active); closeMoreMenu(); };
$("#inkDoneBtn").onclick=()=>Ink.setActive(false);
$("#inkPanel").querySelectorAll(".swatch[data-ink-color]").forEach(btn=>{
  btn.addEventListener("click",()=>{
    Ink.color=btn.dataset.inkColor;
    $("#inkPanel").querySelectorAll(".swatch[data-ink-color]").forEach(b=>b.classList.toggle("selected", b===btn));
  });
});
$("#inkWidth").oninput=(e)=>{ Ink.width=parseFloat(e.target.value)||2.5; };
$("#inkUndoBtn").onclick=()=>Ink.undo();
$("#inkClearPageBtn").onclick=async()=>{
  const p=Ink.currentPage(); if(p==null) return;
  if(!Ink.strokesForPage(p).length) return;
  if(!await dlgConfirm("Clear ink?","Remove all pen marks on this page?","Clear")) return;
  Ink.clearPage(p);
};

async function bookInfo(d){
  const m=(await DB.getMeta(d.id))||{}; const ext=extOf(d.name).toUpperCase();
  const fmtT=(sec)=>{ sec=Math.round(sec||0); const h=Math.floor(sec/3600), mi=Math.floor(sec%3600/60); return h?h+" h "+mi+" min":(mi?mi+" min":(sec?sec+" s":"—")); };
  const wc=m.wordCount||0, pct=(m.progress>0&&wc>1)?Math.min(100,Math.round(m.progress/(wc-1)*100)):0;
  const wpm=(m.readSecs>120&&m.readWords>0)?Math.round(m.readWords/(m.readSecs/60)):0;
  const rows=[["Format",ext],["File size",d.size?(d.size/1048576).toFixed(d.size>1048576*10?0:1)+" MB":"—"],["Words",wc?wc.toLocaleString():"—"],
    ["Progress",m.finished?"Finished":pct+"%"],["Time spent reading",fmtT(m.readSecs)],["Reading speed",wpm?wpm+" words/min":"—"],
    ["Estimated time to finish",(wc&&wpm&&!m.finished)?fmtT((wc-(m.progress||0))/wpm*60):"—"],
    ["Bookmarks",String((m.bookmarks||[]).length)],["Added",d.addedAt?new Date(d.addedAt).toLocaleDateString():"—"],["Last opened",m.lastOpened?new Date(m.lastOpened).toLocaleDateString():"—"]];
  await dlg({title:d.name.replace(/\.[^.]+$/,""),msg:rows.map(r=>r[0]+": "+r[1]).join("\n"),cancel:false,ok:"Close"});
}
function flashWords(a,b){   // brief pulse so you can see where the highlight is after jumping to it
  try{ const hit=[]; for(let i=a;i<=Math.min(b,a+60);i++){ const w=Reader.words[i]; if(w&&w.span) hit.push(w.span); } hit.forEach(e=>e.classList.add("flash")); setTimeout(()=>hit.forEach(e=>e.classList.remove("flash")),1600); }catch(e){}
}
function fmtAnnotSnippet(a){
  try{ return Reader.textFrom(a.startWord, Math.min(a.endWord, a.startWord+25)).slice(0,140); }catch(e){ return ""; }
}
function openAnnotList(){
  const body=$("#annotListBody"); body.innerHTML="";
  const items=[...Annot.items].sort((x,y)=>x.startWord-y.startWord);
  if (!items.length){ body.innerHTML='<div class="empty">No highlights or notes yet — long-press a word to start one.</div>'; }
  items.forEach(a=>{
    const row=el("div","annotRow");
    const dot=el("div","swatchDot"); dot.style.background = a.color==="yellow"?"#ffe066":a.color==="green"?"#8ce99a":a.color==="pink"?"#ffa8c5":"#8ecdf7";
    const bodyEl=el("div","annotBody");
    const quote=el("div","annotQuote"); quote.textContent=fmtAnnotSnippet(a);
    bodyEl.appendChild(quote);
    { const w0=Reader.words[a.startWord]; const n=Reader.words.length; const meta=el("div","annotMeta"); meta.textContent=(w0&&w0.page?"Page "+w0.page+" · ":"")+(n>1?Math.round(a.startWord/(n-1)*100):0)+"% · tap to jump"; bodyEl.appendChild(meta); }
    if (a.note){ const noteEl=el("div","annotNote"); noteEl.textContent=a.note; bodyEl.appendChild(noteEl); }
    const del=el("button","annotDel"); del.textContent="✕"; del.title="Delete";
    del.addEventListener("click",(e)=>{ e.stopPropagation(); Annot.deleteAnnotation(a.id); openAnnotList(); });
    row.appendChild(dot); row.appendChild(bodyEl); row.appendChild(del);
    row.addEventListener("click",()=>{
      $("#annotListModal").hidden=true;
      Reading.markBack(); Reading.goToWord(a.startWord,{noAudio:true}); setTimeout(()=>flashWords(a.startWord,a.endWord),350);
    });
    body.appendChild(row);
  });
  $("#annotListModal").hidden=false;
}
$("#annotListBtn").onclick=()=>{ closeMoreMenu(); openAnnotList(); };
$("#bookInfoBtn").onclick=async()=>{ closeMoreMenu(); if(currentDoc) await bookInfo(currentDoc); };
$("#finishBtn").onclick=async()=>{ closeMoreMenu(); if(UI.activeId==null) return; const m=(await DB.getMeta(UI.activeId))||{}; await DB.setMeta(UI.activeId,{finished:!m.finished, finishedAt:m.finished?null:Date.now()}); toast(m.finished?"Marked as unfinished":"Marked as finished"); };
const baseName=(n)=>(n||"book").replace(/\.[^.]+$/,"").replace(/[\\/:*?"<>|]+/g,"_").slice(0,80)||"book";
async function exportAnnotations(){
  const items=[...Annot.items].sort((x,y)=>x.startWord-y.startWord);
  if(!items.length){ await dlgAlert("Nothing to export","This book has no highlights or notes yet."); return; }
  const fmt=await dlgChoose("Export highlights & notes",[{label:"Markdown (.md)",value:"md"},{label:"Plain text (.txt)",value:"txt"}]); if(!fmt) return;
  const title=currentDoc?currentDoc.name:"Book"; let out="";
  if(fmt==="md") out+="# Highlights & notes — "+title+"\n\n";
  else out+="Highlights & notes — "+title+"\n\n";
  items.forEach((a,i)=>{
    const q=Reader.textFrom(a.startWord,a.endWord).trim(); const pg=a.page?" (page "+a.page+")":"";
    if(fmt==="md"){ out+="> "+q+"\n"; out+="\n*"+a.color+" highlight"+pg+"*\n"; if(a.note) out+="\n**Note:** "+a.note.replace(/\n/g,"\n> ")+"\n"; out+="\n---\n\n"; }
    else { out+=(i+1)+". \""+q+"\""+pg+" ["+a.color+"]\n"; if(a.note) out+="   Note: "+a.note.replace(/\n/g,"\n   ")+"\n"; out+="\n"; }
  });
  await saveAndReport(baseName(title)+"-highlights."+fmt, fmt==="md"?"text/markdown":"text/plain", new Blob([out],{type:"text/plain;charset=utf-8"}));
}
$("#annotExportBtn").onclick=()=>{ exportAnnotations(); };
$("#saveTextBtn").onclick=async()=>{
  closeMoreMenu();
  if(!Reader.words.length){ await dlgAlert("No text","Open a book with readable text first."); return; }
  let out="", line=[];
  Reader.words.forEach(w=>{ if(!w.skip) line.push(w.text); if(w.blockEnd){ if(line.length) out+=line.join(" ")+"\n\n"; line=[]; } });
  if(line.length) out+=line.join(" ")+"\n";
  await saveAndReport(baseName(currentDoc&&currentDoc.name)+".txt","text/plain",new Blob([out],{type:"text/plain;charset=utf-8"}));
};

/* ---------- back button (called from MainActivity.onBackPressed) ---------- */
window.__handleBack=function(){
  if(!$("#dictCard").hidden){ Dict.hide(); return true; }
  if(!$("#dlg").hidden){ dlgClose(null); return true; }
  if(Shelf.visible && Shelf.selectMode){ Shelf.exitSelectMode(); return true; }
  if(!$("#noteModal").hidden){ $("#noteCancelBtn").click(); return true; }
  if(!$("#annotListModal").hidden){ $("#annotListModal").hidden=true; return true; }
  if(Annot.selecting){ Annot.cancelSelection(); return true; }
  if(!$("#moreMenu").hidden){ closeMoreMenu(); return true; }
  if(typeof Settings!=="undefined"){
    if(!$("#settingsSheet").hidden){ Settings.close(); return true; }
    if(!$("#navSheet").hidden){ Nav.close(); return true; }
    if(!$("#searchChip").hidden){ Reading.clearSearch(); return true; }
    if(!$("#autoChip").hidden){ Reading.stopAuto(); return true; }
    if(!$("#listenDock").hidden && UI.activeId!=null && !Shelf.visible){ if(Speech.playing) Speech.pause(); showDock(false); return true; }
    if(document.body.classList.contains("reading") && document.body.classList.contains("chrome-hidden")){ Reading.setChrome(true); return true; }
  }
  if(document.body.classList.contains("reading-fullscreen")){ toggleFullscreen(false); return true; }
  if(Shelf.visible){
    if(Shelf.cwd || Shelf.misc){ Shelf.up(); return true; }
    if(Shelf.overReader && UI.activeId!=null){ Shelf.hide(); return true; }
    return false;                      // shelf root: let the app exit
  }
  if(UI.activeId!=null){               // reader -> shelf (in the book's own folder)
    if(Speech.playing) Speech.pause(); else saveProgress(true);
    DB.getMeta(UI.activeId).then(m=>{ Shelf.cwd=(m&&m.folderId)||null; Shelf.misc=!Shelf.cwd; Shelf.show(false); });
    return true;
  }
  return false;
};
$("#annotListCloseBtn").onclick=()=>{ $("#annotListModal").hidden=true; };

function toggleFullscreen(force){
  const on = force!==undefined ? force : !document.body.classList.contains("reading-fullscreen");
  document.body.classList.toggle("reading-fullscreen", on);
  $("#exitFullscreenBtn").hidden=!on;
  if (on){ closeMoreMenu(); }
}
/* scrubber is handled in reading.js (it scrolls the page, not the audio) */
$("#playBtn").onclick=()=>Speech.toggle();
$("#nextBtn").onclick=()=>Speech.next();
$("#prevBtn").onclick=()=>Speech.prev();
$("#rate").oninput=(e)=>{ $("#rateVal").textContent=parseFloat(e.target.value).toFixed(1)+"×"; if(Speech.playing) Speech.speakFrom(Speech.cursor); };
$("#rate").addEventListener("change",()=>{ try{DB.setMeta(Theme.SETTINGS_ID,{ttsRate:$("#rate").value,ttsPitch:$("#pitch").value});}catch(e){} });
$("#pitch").oninput=(e)=>{ $("#pitchVal").textContent=parseFloat(e.target.value).toFixed(1); if(Speech.playing) Speech.speakFrom(Speech.cursor); };
$("#voiceSel").onchange=()=>{ if(Speech.playing) Speech.speakFrom(Speech.cursor); };
$("#menuBtn").onclick=()=>{ if(!Shelf.visible){ try{ Reading.update(true); saveProgress(true); Reading.flush(); }catch(e){} } if(Shelf.visible){ if(UI.activeId!=null) Shelf.hide(); } else Shelf.show(true); };
$("#addBtn").onclick=()=>$("#fileInput").click();
// reader bottom bar: within thumb reach
const needText=(fn)=>async()=>{ if(Reader.lazy && !(await ensureText())) return; fn(); };
$("#rbToc").onclick=needText(()=>Nav.open("toc"));
$("#rbFind").onclick=needText(()=>Nav.open("search"));
$("#rbMore").onclick=(e)=>{ e.stopPropagation(); $("#moreMenu").hidden ? openMoreMenu() : closeMoreMenu(); };
// library filter chips drive the (hidden) filter list
const syncChips=()=>document.querySelectorAll("#filterChips button").forEach(b=>b.classList.toggle("sel", b.dataset.f===$("#filterSel").value));
document.querySelectorAll("#filterChips button").forEach(b=>b.onclick=()=>{ const s=$("#filterSel"); s.value=b.dataset.f; s.dispatchEvent(new Event("change")); syncChips(); });
$("#welcomeAdd").onclick=()=>$("#fileInput").click();
$("#fileInput").onchange=(e)=>{ importFiles(e.target.files); e.target.value=""; };
["dragover","drop"].forEach(ev=>document.addEventListener(ev,(e)=>{ e.preventDefault(); if(ev==="drop"&&e.dataTransfer.files.length) importFiles(e.dataTransfer.files); }));

/* ---------- multi-select move + folder import -- wire up the toolbar ---------- */
$("#selectModeBtn").onclick=()=>Shelf.enterSelectMode();
$("#selectCancelBtn").onclick=()=>Shelf.exitSelectMode();
$("#selectMoveBtn").onclick=()=>Shelf.moveSelected();
$("#selectDelBtn").onclick=()=>Shelf.deleteSelected();
$("#selectAllBtn").onclick=()=>Shelf.selectAll();
$("#importFolderBtn").onclick=async()=>{
  if (Native.has && typeof AndroidBridge.pickFolder==="function"){
    setStatus("Importing folder…");
    let manifest; try{ manifest=await Native.pickFolder(); }catch(e){ manifest=null; }
    if (!manifest){ setStatus("Import cancelled."); return; }
    if (!manifest.length){ await dlgAlert("Empty folder","That folder didn't contain any files."); return; }
    // lightweight stand-ins: the real bytes are pulled one file at a time while importing
    const files=manifest.map(entry=>({ name:entry.name, size:entry.size||0, type:"", _relPath:entry.path||entry.name, _entry:entry }));
    await importFolder(files);
  } else {
    $("#folderInput").click(); // browser fallback: real <input webkitdirectory>
  }
};
$("#folderInput").onchange=(e)=>{ importFolder(e.target.files); e.target.value=""; };
window.addEventListener("beforeunload",()=>saveProgress(true));
if(window.speechSynthesis){ Speech.loadVoices(); speechSynthesis.onvoiceschanged=()=>Speech.loadVoices(); }
else $("#voiceSel").innerHTML="<option>No TTS available</option>";
setInterval(()=>{ if(Speech.playing&&speechSynthesis.speaking&&!speechSynthesis.paused){ speechSynthesis.pause(); speechSynthesis.resume(); } },12000);
/*__READING_JS__*/
Shelf.show(false);
window.addEventListener("pagehide",()=>{ try{ saveProgress(true); }catch(e){} });

if(Native.desktop){   // files opened from Finder ("Open With", double-click) or dropped on the Dock icon
  DesktopBridge.onOpenFile(async(name,bytes)=>{ try{ await importFiles([new File([bytes],name)],{silent:false}); }catch(e){} });
  document.documentElement.classList.add("desktop");
}
window.__LoudReader = { zipOpen, ensureZip, setMaxPart:(n)=>{MAX_PART=n;}, UI, Backup, GSearch, Dict, Theme, Pager, Reading, Settings, Follow, Reader, Speech, DB, UI, OCR, Shelf, Native, Annot, openDoc, importFiles, parseDoc, dlg };
} /* end appInit */
</script>
</body>
</html>

