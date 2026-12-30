"use strict";
const path = require("node:path");
const { execFile } = require("node:child_process");
const core = require("./native-runtime.cjs");
const MAX = 900000;
const readIds = new Set(["help","capability.search","fs.read","fs.list","fs.find","fs.search","git.status","git.diff"]);
const catalog = core.availableCapabilities({readOnly:true}).filter(t => readIds.has(t.id));
const allowedIds = catalog.map(t => t.id);
function approvalError(code) {
  return Object.assign(new Error(code), { code });
}
// macOS uses a native, explicit, deny-by-default dialog. Request data is
// passed as an argument, never interpolated into AppleScript source.
const macApprovalScript = [
  'on run argv',
  'try',
  'set answer to display dialog (item 1 of argv) with title "ROBOTECH // OPERATOR APPROVAL" buttons {"Deny", "Allow"} default button "Deny" cancel button "Deny" with icon caution giving up after 85',
  'if gave up of answer then return "TIMEOUT"',
  'if button returned of answer is "Allow" then return "ALLOW"',
  'return "DENY"',
  'on error number -128',
  'return "DENY"',
  'end try',
  'end run'
].join("\n");
function macInteractive() {
  try { return require("node:fs").statSync("/dev/console").uid === process.getuid() && process.getuid() !== 0; }
  catch { return false; }
}
function approveMac(request, launch = execFile, interactive = macInteractive) {
  if (!interactive()) return Promise.reject(approvalError("ROBOTECH_APPROVAL_UNAVAILABLE"));
  // The packaged Mac preview grants only the user-owned companion workspace.
  if (request.arguments?.workspace !== undefined && request.arguments.workspace !== "23401-lOtEk") return Promise.resolve(false);
  const detail = JSON.stringify({claimedStation:request.sourceClanker,capability:request.capability,arguments:request.arguments});
  if (detail.length > 2000) return Promise.resolve(false);
  const message = "Allow this hosted LoTek read request? Station is claimed, not authenticated.\nWorkspace: " + (process.env.LOTEK_ROBOTECH_WORKSPACE || path.resolve(__dirname,"../..")) + "\n" + detail;
  return new Promise((resolve,reject) => launch("/usr/bin/osascript",["-e",macApprovalScript,message],{timeout:90000},(error,stdout)=>{
    if (error?.killed || error?.code === "ETIMEDOUT") return reject(approvalError("ROBOTECH_APPROVAL_TIMEOUT"));
    if (error) return reject(approvalError("ROBOTECH_APPROVAL_FAILED"));
    const response = String(stdout).trim();
    if (response === "ALLOW") return resolve(true);
    if (response === "DENY") return resolve(false);
    if (response === "TIMEOUT") return reject(approvalError("ROBOTECH_APPROVAL_TIMEOUT"));
    reject(approvalError("ROBOTECH_APPROVAL_FAILED"));
  }));
}
function approve(request, launch = execFile) {
  if (process.platform === "darwin") return approveMac(request, launch);
  if (process.platform !== "win32") return Promise.reject(approvalError("ROBOTECH_APPROVAL_UNAVAILABLE"));
  const detail = JSON.stringify({claimedStation:request.sourceClanker, capability:request.capability, arguments:request.arguments});
  if (detail.length > 2000) return Promise.resolve(false);
  const message = "Allow this hosted LoTek read request? Station is claimed, not authenticated.\nWorkspace: " + (process.env.LOTEK_ROBOTECH_WORKSPACE || path.resolve(__dirname,"../..")) + "\n" + detail;
  const encoded = Buffer.from(message,"utf8").toString("base64");
  // Distinguish an explicit No from a failed launch, inaccessible desktop or timeout.
  // EncodedCommand avoids shell quoting and argument parsing differences on Windows.
  // Own the modal dialog with a visible, topmost window so it is not hidden behind Chrome.
  const script = "$ErrorActionPreference='Stop'; $owner=$null; try { if (-not [Environment]::UserInteractive) {exit 12}; Add-Type -AssemblyName System.Windows.Forms; $m=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('"+encoded+"')); $owner=New-Object System.Windows.Forms.Form; $owner.Text='ROBOTECH // OPERATOR APPROVAL'; $owner.TopMost=$true; $owner.ShowInTaskbar=$true; $owner.StartPosition=[System.Windows.Forms.FormStartPosition]::CenterScreen; $owner.Width=420; $owner.Height=160; $owner.Show(); $owner.Activate(); $r=[System.Windows.Forms.MessageBox]::Show($owner,($m+[Environment]::NewLine+'Host: '+[Environment]::MachineName),'Robotech Native Companion',[System.Windows.Forms.MessageBoxButtons]::YesNo,[System.Windows.Forms.MessageBoxIcon]::Warning,[System.Windows.Forms.MessageBoxDefaultButton]::Button2); if ($r -eq [System.Windows.Forms.DialogResult]::Yes) {exit 0}; exit 10 } catch {exit 13} finally {if ($null -ne $owner) {$owner.Dispose()}}";
  const command = Buffer.from(script,"utf16le").toString("base64");
  return new Promise((resolve,reject) => launch("powershell.exe",["-NoProfile","-STA","-EncodedCommand",command],{timeout:90000,windowsHide:false},err=>{
    if (!err) return resolve(true);
    if (err.killed || err.code === "ETIMEDOUT") return reject(approvalError("ROBOTECH_APPROVAL_TIMEOUT"));
    if (err.code === 10) return resolve(false);
    if (err.code === 12) return reject(approvalError("ROBOTECH_APPROVAL_UNAVAILABLE"));
    reject(approvalError("ROBOTECH_APPROVAL_FAILED"));
  }));
}
async function handle(packet, confirm = approve) {
  if (packet?.operation === "list") return catalog;
  if (packet?.operation === "status") return {ok:true,mode:"read-only-preview"};
  if (packet?.operation !== "invoke") return {ok:false,code:"ROBOTECH_NATIVE_OPERATION_DENIED"};
  const r = packet.request;
  const id = r?.capability;
  const deny = code => ({ok:false,capability:typeof id==="string"?id:"unknown",code,result:{message:code}});
  if (!readIds.has(id) || !["operator","muthur","chatgpt","claude","gemini","deepseek","grok","meta","muse"].includes(r?.sourceClanker) || !r.arguments || typeof r.arguments !== "object" || Array.isArray(r.arguments)) return deny("ROBOTECH_NATIVE_REQUEST_DENIED");
  const requiresApproval = (id !== "help" && id !== "capability.search") || (id === "help" && (r.arguments.skill || r.arguments.path));
  if (requiresApproval) {
    try { if (await confirm(r) !== true) return deny("OPERATOR_APPROVAL_DENIED"); }
    catch (error) {
      const codes = ["ROBOTECH_APPROVAL_TIMEOUT","ROBOTECH_APPROVAL_UNAVAILABLE","ROBOTECH_APPROVAL_FAILED"];
      return deny(codes.includes(error?.code) ? error.code : "ROBOTECH_APPROVAL_FAILED");
    }
  }
  const manifold = core.createRobotechManifold();
  return core.runRobotechAsResult(manifold.run,{capability:id,arguments:r.arguments},{sourceClanker:r.sourceClanker,grants:["filesystem.read","git.read"],allowedIds,surface:"Native Companion preview",transport:"native-messaging"});
}
function frame(value) {
  let body = Buffer.from(JSON.stringify(value),"utf8");
  if (body.length > MAX) body = Buffer.from(JSON.stringify({ok:false,capability:value?.capability,code:"ROBOTECH_NATIVE_RESPONSE_TOO_LARGE",result:{message:"Response exceeds native transport limit; request a smaller scope."}}));
  const header=Buffer.alloc(4); header.writeUInt32LE(body.length); return Buffer.concat([header,body]);
}
async function main() {
  let pending=Buffer.alloc(0);
  for await (const chunk of process.stdin) {
    pending=Buffer.concat([pending,chunk]);
    while(pending.length>=4) {
      const size=pending.readUInt32LE(0);
      if(size>MAX || size===0) throw Error("INVALID_FRAME_SIZE");
      if(pending.length<4+size) break;
      const payload=pending.subarray(4,4+size); pending=pending.subarray(4+size);
      let result;
      try { result=await handle(JSON.parse(payload.toString("utf8"))); } catch { result={ok:false,code:"ROBOTECH_NATIVE_ERROR"}; }
      process.stdout.write(frame(result));
    }
  }
}
if(require.main===module) main().catch(e=>{console.error(e.message);process.exitCode=1});
module.exports={handle,frame,approve,approveMac};
