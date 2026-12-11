# gh-login-tui 首次运行引导（Windows PowerShell 5.1 也能跑）
# 没有 Node 时：下载官方 Node 的 zip 到 %LOCALAPPDATA%，解压后直接启动向导。
# 不装系统级软件、不改 PATH、不需要管理员。

param([switch]$DryRun)

$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$scriptArgs = $args
$root = Split-Path -Parent $PSScriptRoot
$app = Join-Path $root "bin\gh-login-tui.mjs"
$base = Join-Path $env:LOCALAPPDATA "gh-login-tui"
$nodeDir = Join-Path $base "node"
$nodeExe = Join-Path $nodeDir "node.exe"

function Line($text, $color) {
  Write-Host ("  " + $text) -ForegroundColor $color
}

function Run-App($exe) {
  & $exe $app @scriptArgs
  exit $LASTEXITCODE
}

if (Test-Path $nodeExe) {
  Run-App $nodeExe
}

$sys = Get-Command node -ErrorAction SilentlyContinue
if ($sys) {
  Run-App $sys.Source
}

Line "这台机器上没有 Node.js。我会下一份便携版，放在：" "Cyan"
Line $nodeDir "DarkGray"
Line "不装进系统，不需要管理员权限。" "DarkGray"
Write-Host ""

$arch = "x64"
try {
  $osArch = [System.Runtime.InteropServices.RuntimeInformation]::OSArchitecture
  if ($osArch -eq [System.Runtime.InteropServices.Architecture]::Arm64) { $arch = "arm64" }
  elseif ($osArch -eq [System.Runtime.InteropServices.Architecture]::X86) { $arch = "x86" }
} catch {
  if ($env:PROCESSOR_ARCHITECTURE -eq "ARM64") { $arch = "arm64" }
}

$tag = "win-" + $arch + "-zip"
$mirrorBase = "https://registry.npmmirror.com/-/binary/node"
$officialBase = "https://nodejs.org/dist"
$mirrorIndex = $mirrorBase + "/index.json"
$officialIndex = $officialBase + "/index.json"

function Fetch-Text($url) {
  $req = [System.Net.HttpWebRequest]::Create($url)
  $req.Timeout = 20000
  $req.ReadWriteTimeout = 20000
  $req.UserAgent = "gh-login-tui-bootstrap"
  $res = $req.GetResponse()
  $stream = $res.GetResponseStream()
  $reader = New-Object System.IO.StreamReader($stream)
  $text = $reader.ReadToEnd()
  $reader.Close()
  $stream.Close()
  $res.Close()
  return $text
}

function Fetch-Index($url) {
  try {
    return ((Fetch-Text $url) | ConvertFrom-Json)
  } catch {
    return $null
  }
}

function Download-File($url, $out) {
  $req = [System.Net.HttpWebRequest]::Create($url)
  $req.Timeout = 30000
  $req.ReadWriteTimeout = 60000
  $req.UserAgent = "gh-login-tui-bootstrap"
  $res = $req.GetResponse()
  $stream = $res.GetResponseStream()
  $fs = [System.IO.File]::Create($out)
  $stream.CopyTo($fs)
  $fs.Close()
  $stream.Close()
  $res.Close()
}

$index = Fetch-Index $mirrorIndex
if (-not $index) { $index = Fetch-Index $officialIndex }
if (-not $index) {
  Line "索引下载失败：可能连不上 nodejs.org 或国内镜像。" "Red"
  Line "手动装一个 Node.js 18+（https://nodejs.org/zh-cn/download），再双击 启动.cmd。" "Yellow"
  exit 1
}

$version = $null
foreach ($item in $index) {
  if (-not $item.lts) { continue }
  if ($item.files -contains $tag) { $version = $item.version; break }
}
if (-not $version) {
  foreach ($item in $index) {
    if ($item.files -contains $tag) { $version = $item.version; break }
  }
}
if (-not $version) {
  Line ("索引里没有适合 " + $arch + " 的包，请手动安装 Node.js。") "Red"
  exit 1
}

$zipName = "node-" + $version + "-win-" + $arch + ".zip"
$mirrorZip = $mirrorBase + "/" + $version + "/" + $zipName
$officialZip = $officialBase + "/" + $version + "/" + $zipName

if ($DryRun) {
  Line ("版本：" + $version + "  架构：" + $arch) "Green"
  Line ("镜像：" + $mirrorZip) "DarkGray"
  Line ("官方：" + $officialZip) "DarkGray"
  exit 0
}

Line ("下载 Node " + $version + "（" + $arch + "，约 30MB）…") "Cyan"
New-Item -ItemType Directory -Force -Path $base | Out-Null
$zip = Join-Path $base $zipName
$ok = $false
foreach ($url in @($mirrorZip, $officialZip)) {
  try {
    Line ("  " + $url) "DarkGray"
    Download-File $url $zip
    if ((Get-Item $zip).Length -gt 5MB) { $ok = $true; break }
  } catch {
    Line ("  没成：" + $_.Exception.Message) "Yellow"
  }
}
if (-not $ok) {
  Line "下载失败。可以手动装 Node.js 18+，再双击 启动.cmd。" "Red"
  exit 1
}

$verified = $null
foreach ($base in @($mirrorBase, $officialBase)) {
  try {
    $sums = Fetch-Text ($base + "/" + $version + "/SHASUMS256.txt")
    $line = ($sums -split "`n" | Where-Object { $_ -match [regex]::Escape($zipName) } | Select-Object -First 1)
    if ($line) {
      $expected = ($line -split "\s+")[0].ToLower()
      $actual = (Get-FileHash -Path $zip -Algorithm SHA256).Hash.ToLower()
      $verified = ($expected -eq $actual)
      break
    }
  } catch {
    # 换下一个源
  }
}
if ($verified -eq $true) {
  Line "SHA256 校验通过。" "Green"
} elseif ($verified -eq $false) {
  Line "SHA256 对不上，安装包可能损坏或被篡改，已删除。" "Red"
  Remove-Item $zip -Force
  exit 1
} else {
  Line "没取到官方校验文件，跳过校验（请确保网络可信）。" "Yellow"
}

Line "解压…" "Cyan"
$extract = Join-Path $base ("unzip-" + $version)
if (Test-Path $extract) { Remove-Item $extract -Recurse -Force }
if (Test-Path $nodeDir) { Remove-Item $nodeDir -Recurse -Force }
Expand-Archive -Path $zip -DestinationPath $extract -Force
$inner = Join-Path $extract ("node-" + $version + "-win-" + $arch)
if (-not (Test-Path $inner)) {
  $inner = (Get-ChildItem $extract -Directory | Select-Object -First 1).FullName
}
Move-Item $inner $nodeDir
Remove-Item $zip -Force
Remove-Item $extract -Recurse -Force

if (-not (Test-Path $nodeExe)) {
  Line "解压后没找到 node.exe，可能包结构变了。请手动安装 Node.js。" "Red"
  exit 1
}
Line ("好了，Node 在 " + $nodeExe) "Green"
Write-Host ""
Run-App $nodeExe
