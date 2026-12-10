<#
.SYNOPSIS
  Gera a distribuição do Outlook Email Archiver: copia a extensão para uma pasta do usuário e gera as instruções de instalação.

.DESCRIPTION
  Copia manifest.json, src, icons, _locales e docs para a pasta de destino (padrão: %LOCALAPPDATA%\OutlookEmailArchiver),
  confere cada arquivo por SHA-256 e grava INSTALAR.txt (ou INSTALL.txt) com o passo a passo para o Chrome e o Edge.
  Rodar de novo atualiza a mesma pasta; depois é só usar "Recarregar extensão e Outlook" no menu do ícone.
  Funciona no Windows PowerShell 5.1 e no PowerShell 7.

.PARAMETER Destination
  Pasta de destino. Padrão: %LOCALAPPDATA%\OutlookEmailArchiver

.PARAMETER Language
  Idioma das instruções e das mensagens: pt ou en. Padrão: o idioma do Windows.

.PARAMETER NoOpen
  Não abre as instruções no final.

.PARAMETER Force
  Permite usar uma pasta que já tem outros arquivos (só os itens da extensão são substituídos).

.EXAMPLE
  powershell -NoProfile -ExecutionPolicy Bypass -File tools\instalar.ps1

.EXAMPLE
  powershell -NoProfile -ExecutionPolicy Bypass -File tools\instalar.ps1 -Destination D:\Extensoes\OutlookEmailArchiver -Language en
#>
[CmdletBinding()]
param(
  [string]$Destination = (Join-Path $env:LOCALAPPDATA 'OutlookEmailArchiver'),
  [ValidateSet('pt', 'en')][string]$Language,
  [switch]$NoOpen,
  [switch]$Force
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version 2

# O que a extensão precisa (o resto do repositório, como poc/ e tools/, fica de fora).
$Items = @('manifest.json', 'src', 'icons', '_locales', 'docs', 'LICENSE')
$InstructionFiles = @('INSTALAR.txt', 'INSTALL.txt')

if (-not $Language) { if ((Get-UICulture).Name -like 'pt*') { $Language = 'pt' } else { $Language = 'en' } }

$Msg = @{
  pt = @{
    noManifest  = 'manifest.json não encontrado em {0}. Rode o script a partir da pasta tools do repositório.'
    insideRepo  = 'O destino não pode ficar dentro do repositório: {0}'
    notOurs     = 'A pasta {0} já tem outros arquivos e não parece uma instalação anterior da extensão. Use outra pasta (-Destination) ou -Force.'
    missing     = 'Item da extensão não encontrado: {0}'
    copying     = 'Copiando a extensão v{0} para {1}...'
    verifyFail  = 'Conferência falhou: {0}'
    done        = 'Pronto: {0} arquivos copiados e conferidos (SHA-256).'
    instr       = 'Instruções: {0}'
    clipboard   = 'O caminho da pasta foi copiado para a área de transferência.'
    next        = 'Próximo passo: abra chrome://extensions (ou edge://extensions) e siga as instruções.'
  }
  en = @{
    noManifest  = 'manifest.json not found in {0}. Run the script from the repository tools folder.'
    insideRepo  = 'The destination cannot be inside the repository: {0}'
    notOurs     = 'The folder {0} already has other files and does not look like a previous install of the extension. Use another folder (-Destination) or -Force.'
    missing     = 'Extension item not found: {0}'
    copying     = 'Copying extension v{0} to {1}...'
    verifyFail  = 'Verification failed: {0}'
    done        = 'Done: {0} files copied and verified (SHA-256).'
    instr       = 'Instructions: {0}'
    clipboard   = 'The folder path was copied to the clipboard.'
    next        = 'Next step: open chrome://extensions (or edge://extensions) and follow the instructions.'
  }
}[$Language]

# ---- origem ----
$Repo = Split-Path -Parent $PSScriptRoot
$ManifestPath = Join-Path $Repo 'manifest.json'
if (-not (Test-Path -LiteralPath $ManifestPath)) { throw ($Msg.noManifest -f $Repo) }
$Version = (Get-Content -LiteralPath $ManifestPath -Raw -Encoding UTF8 | ConvertFrom-Json).version
foreach ($i in $Items) { if (-not (Test-Path -LiteralPath (Join-Path $Repo $i))) { throw ($Msg.missing -f $i) } }

# ---- destino ----
$Destination = [IO.Path]::GetFullPath($Destination).TrimEnd('\')
$RepoFull = [IO.Path]::GetFullPath($Repo).TrimEnd('\')
if ($Destination -eq $RepoFull -or $Destination.StartsWith($RepoFull + '\', [StringComparison]::OrdinalIgnoreCase)) {
  throw ($Msg.insideRepo -f $Destination)
}

if (Test-Path -LiteralPath $Destination) {
  $isPrevious = (Test-Path -LiteralPath (Join-Path $Destination 'manifest.json')) -and
                (Test-Path -LiteralPath (Join-Path $Destination 'src\auth-hook.js'))
  $hasFiles = @(Get-ChildItem -LiteralPath $Destination -Force).Count -gt 0
  if ($hasFiles -and -not $isPrevious -and -not $Force) { throw ($Msg.notOurs -f $Destination) }
  # remove só os itens da extensão (arquivos antigos que saíram de uma versão não ficam para trás)
  foreach ($n in $Items + $InstructionFiles) {
    $p = Join-Path $Destination $n
    if (Test-Path -LiteralPath $p) { Remove-Item -LiteralPath $p -Recurse -Force }
  }
} else {
  New-Item -ItemType Directory -Path $Destination | Out-Null
}

# ---- cópia e conferência ----
Write-Host ($Msg.copying -f $Version, $Destination)
foreach ($i in $Items) { Copy-Item -LiteralPath (Join-Path $Repo $i) -Destination (Join-Path $Destination $i) -Recurse }

$count = 0
foreach ($i in $Items) {
  $src = Join-Path $Repo $i
  $files = if ((Get-Item -LiteralPath $src).PSIsContainer) { Get-ChildItem -LiteralPath $src -Recurse -File -Force } else { Get-Item -LiteralPath $src }
  foreach ($f in $files) {
    $rel = $f.FullName.Substring($RepoFull.Length + 1)
    $dst = Join-Path $Destination $rel
    if (-not (Test-Path -LiteralPath $dst) -or
        (Get-FileHash -LiteralPath $f.FullName -Algorithm SHA256).Hash -ne (Get-FileHash -LiteralPath $dst -Algorithm SHA256).Hash) {
      throw ($Msg.verifyFail -f $rel)
    }
    $count++
  }
}

# ---- instruções ----
$Guide = if ($Language -eq 'pt') { 'docs\AJUDA.md' } else { 'docs\HELP.md' }
$GuidePath = Join-Path $Destination $Guide
$Date = Get-Date -Format 'yyyy-MM-dd HH:mm'

if ($Language -eq 'pt') {
  $InstrName = 'INSTALAR.txt'
  $Text = @"
Outlook Email Archiver v$Version - instalação
=============================================
Gerado em $Date.

A extensão está nesta pasta:
  $Destination

Não mova nem apague esta pasta: o navegador carrega a extensão direto dela.


INSTALAR NO CHROME OU NO EDGE
-----------------------------
1. Abra a página de extensões:
     Chrome: chrome://extensions
     Edge:   edge://extensions
2. Ligue o "Modo do desenvolvedor"
   (Chrome: no canto superior direito; Edge: no menu da esquerda).
3. Clique em "Carregar sem compactação" e escolha a pasta acima.
   Dica: cole o caminho (Ctrl+V) na barra de endereço da janela de escolha de pasta.
4. Abra ou recarregue (F5) o Outlook Web: https://outlook.cloud.microsoft
   (também funciona em outlook.office.com e outlook.office365.com).
5. Clique no ícone da extensão (uma caixa de arquivo com um envelope) ou no botão GA,
   no canto inferior direito do Outlook. O título do painel deve mostrar v$Version.

Dica: fixe o ícone na barra do navegador (ícone de quebra-cabeça -> alfinete).

Se o "Modo do desenvolvedor" estiver bloqueado, é uma política da empresa:
fale com a equipe de TI.

O navegador pode avisar que há extensões no modo do desenvolvedor.
O aviso é normal para extensões instaladas assim; não desative a extensão.


ATUALIZAR PARA UMA VERSÃO NOVA
------------------------------
1. Rode o instalar.cmd da versão nova (do repositório ou do .zip baixado em Releases).
   Ele substitui os arquivos nesta mesma pasta.
2. Clique com o botão direito no ícone da extensão -> "Recarregar extensão e Outlook".
3. Confira a versão no título do painel.


DESINSTALAR
-----------
1. Na página de extensões, clique em "Remover" no Outlook Email Archiver.
2. Apague esta pasta.


REQUISITOS
----------
* Chrome ou Edge 111 ou mais recente.
* Login no Outlook Web com a conta do Microsoft 365.
* Para arquivar um grupo, ser membro dele.

Guia de uso: $GuidePath
"@
} else {
  $InstrName = 'INSTALL.txt'
  $Text = @"
Outlook Email Archiver v$Version - installation
===============================================
Created on $Date.

The extension is in this folder:
  $Destination

Do not move or delete this folder: the browser loads the extension straight from it.


INSTALL IN CHROME OR EDGE
-------------------------
1. Open the extensions page:
     Chrome: chrome://extensions
     Edge:   edge://extensions
2. Turn on "Developer mode"
   (Chrome: top-right corner; Edge: left-hand menu).
3. Click "Load unpacked" and choose the folder above.
   Tip: paste the path (Ctrl+V) into the address bar of the folder picker.
4. Open or reload (F5) Outlook on the web: https://outlook.cloud.microsoft
   (it also works on outlook.office.com and outlook.office365.com).
5. Click the extension icon (an archive box with an envelope) or the GA button
   in the bottom-right corner of Outlook. The panel title should show v$Version.

Tip: pin the icon to the browser toolbar (puzzle icon -> pin).

If "Developer mode" is blocked, it is a company policy: contact your IT team.

The browser may warn that extensions in developer mode are running.
The warning is normal for extensions installed this way; do not turn the extension off.


UPDATE TO A NEW VERSION
-----------------------
1. Run instalar.cmd from the new version (from the repository or from the .zip downloaded from Releases).
   It replaces the files in this same folder.
2. Right-click the extension icon -> "Reload extension and Outlook".
3. Check the version in the panel title.


UNINSTALL
---------
1. On the extensions page, click "Remove" on Outlook Email Archiver.
2. Delete this folder.


REQUIREMENTS
------------
* Chrome or Edge 111 or later.
* Signed in to Outlook on the web with the Microsoft 365 account.
* To archive a group, being a member of it.

User guide: $GuidePath
"@
}

$InstrPath = Join-Path $Destination $InstrName
# UTF-8 com BOM: o Bloco de Notas e o PowerShell 5.1 leem os acentos corretamente
[IO.File]::WriteAllText($InstrPath, ($Text -replace "`r?`n", "`r`n"), (New-Object System.Text.UTF8Encoding($true)))

Write-Host ($Msg.done -f $count) -ForegroundColor Green
Write-Host ($Msg.instr -f $InstrPath)
try { Set-Clipboard -Value $Destination; Write-Host $Msg.clipboard } catch { }
Write-Host $Msg.next
if (-not $NoOpen) { Start-Process -FilePath $InstrPath }
