import { readFileSync } from "node:fs";
const load = (f, imp) => { const calls=[]; const i = new WebAssembly.Instance(new WebAssembly.Module(readFileSync(f)), { env: { sg_host_entropy: imp ?? ((p,n)=>{ new Uint8Array(i.exports.memory.buffer,p>>>0,n).set(Uint8Array.from({length:n},(_,k)=>0xa0+k)); return 0; }) } }); i.exports.__wasm_call_ctors?.(); return i.exports; };
const t = (f) => { try { const v = f(); return `returned ${v}`; } catch (e) { return `${e.constructor.name}: ${e.message}`; } };
const hex = (e,p,n) => Buffer.from(e.memory.buffer, p, n).toString("hex");
const M = "p-1048576.wasm";
const trap = (e) => { const p = e.__blood_last_trap_ptr() >>> 0; return p ? hex(e,p,16) : "null"; };
{ const e = load(M), a = e.sg_session_new(), b = e.sg_session_new(), out = e.blood_alloc(17,16)>>>0;
  e.sg_marrow_mode(a,0); e.sg_marrow_mode(a,1); console.log("read a", e.sg_probe_read(a,out,17), hex(e,out,17)); console.log("read b", e.sg_probe_read(b,out,17), hex(e,out,17)); }
const cases = { "null, length 0": (e,p)=>e.sg_probe_copy(0,0,p,16), "null, length 4": (e,p)=>e.sg_probe_copy(0,4,p,16), "identical buffers": (e,p)=>e.sg_probe_copy(p,16,p,16), "partial overlap": (e,p)=>e.sg_probe_copy(p,16,p+8,16), "null scalar output": (e)=>e.sg_probe_scalar(0), "distinct buffers": (e,p)=>e.sg_probe_copy(p,16,p+16,16) };
for (const [n,f] of Object.entries(cases)) { const e = load(M), p = e.blood_alloc(64,16)>>>0; console.log(n, "->", t(()=>f(e,p)), "| next sg_abi_version", t(()=>e.sg_abi_version()), "| blood_alloc", t(()=>e.blood_alloc(16,16)), "| trap record", t(()=>trap(e))); }
{ const e = load(M, () => { throw new Error("host") }); const h = e.sg_session_new(); console.log("throwing import ->", t(()=>e.sg_marrow_mode(h,0)), "| same session", t(()=>e.sg_marrow_mode(h,1)), "| new session", t(()=>e.sg_session_new()), "| free", t(()=>e.sg_session_free(h))); }
{ let inner; const e = load(M, () => { inner = [t(()=>e.sg_marrow_mode(h,1)), t(()=>e.sg_abi_version())]; return 0; }); const h = e.sg_session_new(); console.log("re-entry -> outer", t(()=>e.sg_marrow_mode(h,0)), "| inner", inner.join(", "), "| after", t(()=>e.sg_marrow_mode(h,1))); }
for (const s of ["none","65536","1048576","4194304"]) { const f=`p-${s}.wasm`; const ok = (n) => t(()=>load(f).sg_probe_deep(n)).startsWith("returned"); let lo=0, hi=20000; while (hi-lo>1) { const m=(lo+hi)>>1; ok(m)?lo=m:hi=m; } console.log("stack", s, "| initial memory", load(f).memory.buffer.byteLength, "| deepest call of the 1 KiB frame", lo, "| past it", t(()=>load(f).sg_probe_deep(hi))); }
