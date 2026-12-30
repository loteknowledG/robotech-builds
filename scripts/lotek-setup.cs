using System;
using System.IO;
using System.IO.Compression;
using System.Diagnostics;
using System.Reflection;
using System.Windows.Forms;
using Microsoft.Win32;
class Setup {
 const string Key=@"Software\Google\Chrome\NativeMessagingHosts\com.lotek.robotech";
 const string Store="https://chromewebstore.google.com/detail/spark%E2%80%94gap/lgfkheblgemccgbiljoecfjfpcbajfkf";
 static string Root=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"LoTek","Robotech");
 [STAThread] static int Main(string[] args) {
  try {
   if(args.Length==1 && args[0]=="--uninstall") {
    if(MessageBox.Show("Remove Chrome native host registration? Your workspace will be kept.","LoTek",MessageBoxButtons.YesNo)!=DialogResult.Yes)return 0;
    using(var k=Registry.CurrentUser.OpenSubKey(Key)){if(k!=null && String.Equals(k.GetValue("") as string,Path.Combine(Root,"host.json"),StringComparison.OrdinalIgnoreCase))Registry.CurrentUser.DeleteSubKeyTree(Key,false);}
    MessageBox.Show("Registration removed. Workspace and installed files remain at "+Root,"LoTek");return 0;
   }
   if(MessageBox.Show("ROBOTECH // Native companion installation.\n\nInstall the Robotech read-only preview for this Windows user? Local file reads require explicit approval. Spark*—Gap Space Elevator must be installed separately in Chrome.","ROBOTECH // 23401 lOtEk",MessageBoxButtons.OKCancel,MessageBoxIcon.Information)!=DialogResult.OK)return 0;
   Directory.CreateDirectory(Root);
   using(var s=Assembly.GetExecutingAssembly().GetManifestResourceStream("payload.zip"))
   using(var z=new ZipArchive(s,ZipArchiveMode.Read)) {
    foreach(var e in z.Entries){
     if(String.IsNullOrEmpty(e.Name))continue;
     string dest=Path.GetFullPath(Path.Combine(Root,e.FullName));
     if(!dest.StartsWith(Root+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase))throw new Exception("Invalid package path");
     Directory.CreateDirectory(Path.GetDirectoryName(dest));e.ExtractToFile(dest,true);
    }
   }
   Directory.CreateDirectory(Path.Combine(Root,"workspace"));
   string host=Path.Combine(Root,"robotech-host.exe").Replace("\\","\\\\");
   string manifest="{\"name\":\"com.lotek.robotech\",\"description\":\"LoTek Robotech Native Companion\",\"path\":\""+host+"\",\"type\":\"stdio\",\"allowed_origins\":[\"chrome-extension://lgfkheblgemccgbiljoecfjfpcbajfkf/\"]}";
   string manifestPath=Path.Combine(Root,"host.json");File.WriteAllText(manifestPath,manifest,new System.Text.UTF8Encoding(false));
   using(var k=Registry.CurrentUser.CreateSubKey(Key))k.SetValue("",manifestPath,RegistryValueKind.String);
   MessageBox.Show("GROUND STATION READY // Robotech installed.\n\nNext: board Spark*—Gap Space Elevator in the Chrome Web Store, then launch lOtEk. The preview requires an updated extension and cockpit.","ROBOTECH // 23401 lOtEk");
   Process.Start(new ProcessStartInfo(Store){UseShellExecute=true});
   if(MessageBox.Show("After installing Spark*—Gap in Chrome, select OK to launch the orbital command station.","ROBOTECH // SETUP",MessageBoxButtons.OKCancel)==DialogResult.OK)
    Process.Start(new ProcessStartInfo("https://lotek-23401.loteknowledg.workers.dev/"){UseShellExecute=true});
   return 0;
  }catch(Exception e){MessageBox.Show(e.Message,"LoTek setup failed");return 1;}
 }
}