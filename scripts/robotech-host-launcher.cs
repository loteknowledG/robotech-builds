using System;
using System.IO;
using System.Diagnostics;
using System.Threading.Tasks;
class RobotechHost {
 static int Main(string[] args) {
  try {
   string root=AppDomain.CurrentDomain.BaseDirectory;
   var p=new Process();
   p.StartInfo=new ProcessStartInfo(Path.Combine(root,"node.exe"),"\""+Path.Combine(root,"apps","robotech-mcp","native-messaging.cjs")+"\"") {UseShellExecute=false,CreateNoWindow=true,RedirectStandardInput=true,RedirectStandardOutput=true,RedirectStandardError=true};
   p.StartInfo.EnvironmentVariables["LOTEK_ROBOTECH_WORKSPACE"]=Path.Combine(root,"workspace");
   p.Start();
   var input=Console.OpenStandardInput(); var output=Console.OpenStandardOutput();
   var incoming=Task.Run(async ()=> {try {await input.CopyToAsync(p.StandardInput.BaseStream);} finally {p.StandardInput.Close();}});
   var outgoing=Task.Run(async ()=> {await p.StandardOutput.BaseStream.CopyToAsync(output); await output.FlushAsync();});
   var errors=Task.Run(async ()=> {await p.StandardError.BaseStream.CopyToAsync(Console.OpenStandardError());});
   p.WaitForExit(); Task.WaitAll(outgoing,errors); return p.ExitCode;
  } catch(Exception e) {Console.Error.WriteLine(e.Message); return 1;}
 }
}