"use strict"
const assert=require("node:assert/strict")
const fs=require("node:fs")
const os=require("node:os")
const path=require("node:path")
const {spawnSync}=require("node:child_process")
const [host,manifestPath]=process.argv.slice(2)
const manifest=JSON.parse(fs.readFileSync(manifestPath,"utf8"))
assert.equal(manifest.name,"com.lotek.robotech")
assert.equal(manifest.path,"/Library/Application Support/lOtEk/Robotech/robotech-host")
assert.deepEqual(manifest.allowed_origins,["chrome-extension://lgfkheblgemccgbiljoecfjfpcbajfkf/"])
const temp=fs.mkdtempSync(path.join(os.tmpdir(),"robotech-smoke-"))
const frame=packet=>{const body=Buffer.from(JSON.stringify(packet));const header=Buffer.alloc(4);header.writeUInt32LE(body.length);return Buffer.concat([header,body])}
const invoke=(capability,args={})=>({operation:"invoke",request:{sourceClanker:"chatgpt",capability,arguments:args}})
try{
 const packets=[{operation:"status"},{operation:"list"},invoke("help"),invoke("fs.write",{path:"no.txt",content:"denied"})]
 const result=spawnSync(host,[],{input:Buffer.concat(packets.map(frame)),env:{...process.env,HOME:temp},timeout:15000,maxBuffer:1024*1024})
 assert.equal(result.status,0,String(result.stderr)+String(result.error??""))
 let output=result.stdout; const replies=[]
 while(output.length){assert(output.length>=4);const n=output.readUInt32LE(0);assert(n>0&&output.length>=4+n);replies.push(JSON.parse(output.subarray(4,n+4)));output=output.subarray(n+4)}
 assert.equal(replies.length,packets.length)
 assert.deepEqual(replies[0],{ok:true,mode:"read-only-preview"})
 assert(replies[1].some(t=>t.id==="fs.read"))
 assert(!replies[1].some(t=>t.mutating))
 assert.equal(replies[2].ok,true)
 assert.match(replies[2].result,/Native Companion preview/)
 assert.equal(replies[3].ok,false)
 const workspace=path.join(temp,"Library/Application Support/lOtEk/Robotech/workspace")
 assert(fs.statSync(workspace).isDirectory())
 assert(!fs.existsSync(path.join(workspace,"no.txt")))
 console.log("PASS: Mac launcher, Chrome registration manifest, framed status/help, read-only capability list, write denial, user workspace")
}finally{fs.rmSync(temp,{recursive:true,force:true})}
