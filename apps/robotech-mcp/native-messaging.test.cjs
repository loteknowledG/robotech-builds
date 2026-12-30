const {test}=require("node:test");
const assert=require("node:assert/strict");
const {handle,frame,approve,approveMac}=require("./native-messaging.cjs");
const request=(capability, args={})=>({operation:"invoke",request:{capability,arguments:args,sourceClanker:"gemini"}});
test("discovery is read-only and help uses shared core",async()=>{
 const list=await handle({operation:"list"});assert(list.some(x=>x.id==="fs.read"));assert(!list.some(x=>x.mutating));
 const result=await handle(request("help"));assert.equal(result.ok,true);assert.match(result.result,/Native Companion preview/);
});
test("denies writes, clearance operations, unknown identity and unapproved reads",async()=>{
 assert.equal((await handle(request("fs.write"),()=>true)).ok,false);
 assert.equal((await handle({operation:"clearance"})).ok,false);
 assert.equal((await handle({...request("help"),request:{...request("help").request,sourceClanker:"unknown"}})).ok,false);
 assert.equal((await handle(request("fs.list",{path:"."}),()=>false)).code,"OPERATOR_APPROVAL_DENIED");
});
test("approved scoped read and traversal denial",async()=>{
 assert.equal((await handle(request("fs.read",{path:"package.json"}),()=>true)).ok,true);
 assert.equal((await handle(request("fs.read",{path:"../package.json"}),()=>true)).ok,false);
});
test("framing caps oversized response",()=>{
 const buf=frame({ok:true,result:"x".repeat(1000000)});
 assert.equal(buf.readUInt32LE(0),buf.length-4);
 assert.equal(JSON.parse(buf.subarray(4)).code,"ROBOTECH_NATIVE_RESPONSE_TOO_LARGE");
});
test("approval launch uses encoded command; explicit denial differs from operational errors", {skip:process.platform!=="win32"},async()=>{
 const req=request("fs.read",{path:"package.json"}).request;
 const simulate=(error)=>(exe,args,opts,cb)=>{
   assert.equal(exe,"powershell.exe");
   assert.equal(args[2],"-EncodedCommand");
   const script=Buffer.from(args[3],"base64").toString("utf16le");
   assert.match(script,/MessageBoxDefaultButton\]::Button2/);
   assert.match(script,/UserInteractive/);
   assert.match(script,/\$owner\.TopMost=\$true/);
   assert.match(script,/MessageBox\]::Show\(\$owner,/);
   assert.match(script,/MachineName/);
   assert.equal(opts.timeout,90000);
   cb(error);
 };
 assert.equal(await approve(req,simulate(null)),true);
 assert.equal(await approve(req,simulate({code:10})),false);
 for(const [error,code] of [[{code:12},"ROBOTECH_APPROVAL_UNAVAILABLE"],[{code:13},"ROBOTECH_APPROVAL_FAILED"],[{code:"ENOENT"},"ROBOTECH_APPROVAL_FAILED"],[{killed:true},"ROBOTECH_APPROVAL_TIMEOUT"]]){
   const result=await handle(request("fs.read",{path:"package.json"}),r=>approve(r,simulate(error)));
   assert.equal(result.ok,false);assert.equal(result.code,code);
 }
});
test("Mac approval is explicit, non-interpolating and fail-closed",async()=>{
 const req=request("fs.read",{path:'quote" & return "ALLOW"'}).request;
 const simulate=(error,stdout)=>(exe,args,opts,cb)=>{
   assert.equal(exe,"/usr/bin/osascript");
   assert.equal(args[0],"-e");
   assert.match(args[1],/default button "Deny"/);
   assert.match(args[1],/giving up after 85/);
   assert(!args[1].includes(req.arguments.path));
   assert(args[2].includes(JSON.stringify(req.arguments.path)));
   assert.equal(opts.timeout,90000);
   cb(error,stdout);
 };
 const active=()=>true;
 assert.equal(await approveMac(req,simulate(null,"ALLOW\n"),active),true);
 assert.equal(await approveMac(req,simulate(null,"DENY\n"),active),false);
 await assert.rejects(approveMac(req,simulate(null,"TIMEOUT"),active),{code:"ROBOTECH_APPROVAL_TIMEOUT"});
 await assert.rejects(approveMac(req,simulate(null,"unexpected"),active),{code:"ROBOTECH_APPROVAL_FAILED"});
 await assert.rejects(approveMac(req,simulate({code:"ENOENT"}),active),{code:"ROBOTECH_APPROVAL_FAILED"});
 await assert.rejects(approveMac(req,()=>assert.fail("unavailable desktop must not launch"),()=>false),{code:"ROBOTECH_APPROVAL_UNAVAILABLE"});
 assert.equal(await approveMac({...req,arguments:{workspace:"m4trix",path:"."}},()=>assert.fail("alternate workspace must not launch"),active),false);
});
test("approval errors and non-boolean responses fail closed",async()=>{
 const req=request("fs.read",{path:"package.json"});
 assert.equal((await handle(req,()=>({ok:true}))).code,"OPERATOR_APPROVAL_DENIED");
 assert.equal((await handle(req,()=>{throw Error("private details")})).code,"ROBOTECH_APPROVAL_FAILED");
});
