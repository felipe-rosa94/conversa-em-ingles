# Registers F1, F2, F3, F4 and F6 as global hotkeys and prints the key name on each press.
# Exits when the parent process ends, which releases the keys.
param([int]$Pai)

Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class Teclas {
  [StructLayout(LayoutKind.Sequential)]
  public struct MSG { public IntPtr hwnd; public uint message; public IntPtr wParam; public IntPtr lParam; public uint time; public int x; public int y; }
  [DllImport("user32.dll")] public static extern bool RegisterHotKey(IntPtr hWnd, int id, uint mod, uint vk);
  [DllImport("user32.dll")] public static extern bool PeekMessage(out MSG msg, IntPtr hWnd, uint min, uint max, uint remove);
}
"@

$teclas = @{ 1 = @('F1', 0x70); 2 = @('F2', 0x71); 3 = @('F3', 0x72); 4 = @('F4', 0x73); 6 = @('F6', 0x75) }
$falhas = @()
foreach ($id in $teclas.Keys) {
  # 0x4000 = MOD_NOREPEAT
  if (-not [Teclas]::RegisterHotKey([IntPtr]::Zero, $id, 0x4000, $teclas[$id][1])) { $falhas += $teclas[$id][0] }
}
[Console]::Out.WriteLine("PRONTO " + ($falhas -join ','))
[Console]::Out.Flush()

$msg = New-Object Teclas+MSG
while (Get-Process -Id $Pai -ErrorAction SilentlyContinue) {
  # 0x0312 = WM_HOTKEY
  while ([Teclas]::PeekMessage([ref]$msg, [IntPtr]::Zero, 0x0312, 0x0312, 1)) {
    $id = [int]$msg.wParam
    if ($teclas.ContainsKey($id)) { [Console]::Out.WriteLine($teclas[$id][0]); [Console]::Out.Flush() }
  }
  Start-Sleep -Milliseconds 40
}
