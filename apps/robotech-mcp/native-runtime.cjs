"use strict"
// Generated from the reviewed lOtEk read-only capability definitions and handlers.
// No desktop MCP server, write paths, networking, remote process execution or connector secrets.
const fs=require("node:fs/promises")
const path=require("node:path")
const {execFile}=require("node:child_process")
const {devNull}=require("node:os")
const { searchWorkspace }=require("./local-search.cjs")
const { capabilitySearch }=require("./capability-search.cjs")
const root=path.resolve(process.env.LOTEK_ROBOTECH_WORKSPACE || path.resolve(__dirname,"../.."))
const catalog=[
  { id: "help", description: "List available 23401 capabilities", input: {}, mutating: false },
  { id: "capability.search", description: "Find matching live Robotech capabilities by intent", input: { query: "string", limit: "number?" }, mutating: false },
  { id: "fs.read", description: "Read a UTF-8 file inside 23401", input: { path: "string" }, mutating: false },
  { id: "fs.list", description: "List entries in a workspace directory", input: { path: "string" }, mutating: false },
  { id: "fs.find", description: "Find workspace files by glob pattern (bounded, protected paths excluded)", input: { path: "string?", pattern: "string", limit: "number?" }, mutating: false },
  { id: "fs.search", description: "Find text in workspace files with line and column positions (bounded)", input: { path: "string?", query: "string", limit: "number?" }, mutating: false },
  { id: "git.status", description: "Inspect workspace Git status", input: {}, mutating: false },
  { id: "git.diff", description: "Inspect workspace Git patch (optionally scoped to one file)", input: { path: "string?", stat: "boolean?" }, mutating: false },
]
const registry={list:()=>catalog,get:id=>catalog.find(x=>x.id===id)}
function availableCapabilities(){return catalog}
const nativeExamples={"help":"/robotech help","capability.search":"/robotech capability.search \"find files\"","fs.read":"/robotech fs.read \"package.json\"","fs.list":"/robotech fs.list \".\"","fs.find":"/robotech fs.find {\"pattern\":\"*.txt\"}","fs.search":"/robotech fs.search {\"query\":\"hello\"}","git.status":"/robotech git.status","git.diff":"/robotech git.diff"}
function safePath(value, root) {
  if (!value || typeof value !== "string") throw new Error("FS_PATH_REQUIRED")
  const target = path.resolve(root, value)
  if (target !== root && !target.startsWith(root + path.sep)) throw new Error("FS_PATH_OUTSIDE_WORKSPACE")
  // A crew member with filesystem.write must not edit its own authority record.
  if (path.basename(target).toLowerCase() === ".local-robotech-clearances.json")
    throw new Error("FS_CLEARANCE_RECORD_PROTECTED")
  return target
}
async function checkedPath(value, { create = false } = {}, root) {
  const target = safePath(value, root)
  if ((await fs.lstat(root)).isSymbolicLink()) throw new Error("FS_SYMLINK_NOT_ALLOWED")
  const relative = path.relative(root, target)
  let current = root
  for (const piece of relative.split(path.sep).filter(Boolean)) {
    current = path.join(current, piece)
    let stat
    try { stat = await fs.lstat(current) }
    catch (error) {
      if (error.code === "ENOENT" && create) continue
      throw error
    }
    if (stat.isSymbolicLink()) throw new Error("FS_SYMLINK_NOT_ALLOWED")
  }
  return target
}

async function run(request,context={}){
 const id=String(request.capability||"").toLowerCase(),args=request.arguments||{}
 if(!registry.get(id)||!context.allowedIds?.includes(id))throw Object.assign(new Error("ROBOTECH_CAPABILITY_DENIED"),{code:"ROBOTECH_CAPABILITY_DENIED"})
 if(args.workspace!==undefined&&args.workspace!=="23401-lOtEk")throw Object.assign(new Error("ROBOTECH_WORKSPACE_NOT_AUTHORIZED"),{code:"ROBOTECH_WORKSPACE_NOT_AUTHORIZED"})
 const check=(value,options)=>checkedPath(value,options,root)
 const commandInWorkspace=async(command,argv)=>{
   await check(".")
   // A developer-preview workspace may be a repository, but never discover a parent repo.
   const metadata=await check(".git")
   if(!(await fs.lstat(metadata)).isDirectory())throw new Error("ROBOTECH_GIT_WORKSPACE_REQUIRED")
   const env=Object.fromEntries(Object.entries(process.env).filter(([key])=>!key.toUpperCase().startsWith("GIT_")))
   Object.assign(env,{GIT_CONFIG_NOSYSTEM:"1",GIT_CONFIG_GLOBAL:devNull,GIT_TERMINAL_PROMPT:"0",GIT_OPTIONAL_LOCKS:"0"})
   return new Promise((resolve,reject)=>execFile("git",["-c","core.fsmonitor=false","-c","core.hooksPath="+devNull,...argv],{cwd:root,env,timeout:10000,maxBuffer:200000,windowsHide:true},(error,stdout,stderr)=>{
     if(error&&typeof error.code!=="number")return reject(error);
     resolve({code:error?.code??0,stdout,stderr})
   }))
 }
 if(id==="help"){
   if(args.skill||args.path)throw Object.assign(new Error("ROBOTECH_SKILL_NOT_AVAILABLE_IN_PREVIEW"),{code:"ROBOTECH_SKILL_NOT_AVAILABLE_IN_PREVIEW"})
   return ["/robotech help — 23401 "+(context.surface||"Native Companion preview"),"Read-only capabilities; file and Git reads require Operator approval.",...catalog.map(x=>"/robotech "+x.id+" // "+x.description)].join("\n")
 }
 if(id==="capability.search")return capabilitySearch(catalog,args,nativeExamples)
  if (id === "fs.read") return await fs.readFile(await check(args.path), "utf8")
  if (id === "fs.list") return await fs.readdir(await check(args.path || "."), { withFileTypes: true }).then(entries => entries.map(entry => ({ name: entry.name, directory: entry.isDirectory() })))
  if (id === "fs.find" || id === "fs.search") return searchWorkspace({
    root, checkedPath: check, mode: id === "fs.find" ? "find" : "search", path: args.path ?? ".",
    ...(id === "fs.find" ? { pattern: args.pattern } : { query: args.query }),
    limit: args.limit ?? 100, caseSensitive: args.caseSensitive ?? true,
  })

  if (id === "git.status") return commandInWorkspace("git", ["status", "--short", "--ignore-submodules=all"])
  if (id === "git.diff") {
    if (args.stat !== undefined && typeof args.stat !== "boolean") throw new Error("GIT_DIFF_STAT_INVALID")
    const paths = args.path === undefined ? [] : [path.relative(root, await check(args.path))]
    return commandInWorkspace("git", ["diff", "--no-ext-diff", "--no-textconv", "--ignore-submodules=all", "--no-color", ...(args.stat ? ["--stat"] : []), ...(paths.length ? ["--", ...paths] : [])])
  }

 throw new Error("ROBOTECH_CAPABILITY_DENIED")
}
function envelope(capability, call_id, value, error) {
  return error ? { ok: false, capability, call_id, code: error.code || "ROBOTECH_ERROR", result: { message: error.message } }
    : { ok: true, capability, call_id, result: value }
}

async function runRobotechAsResult(execute, request, context) {
  try { return envelope(request.capability, context.callId, await execute(request, context)) }
  catch (error) { return envelope(request.capability, context.callId, null, error) }
}

function createRobotechManifold(){return {registry,run}}
module.exports={availableCapabilities,createRobotechManifold,runRobotechAsResult}
