[CmdletBinding()]
param(
  [Parameter(Mandatory)]
  [ValidateScript({ Test-Path $_ -PathType Leaf })]
  [string]$TaskPath,

  [string]$ResultPath = (Join-Path $PSScriptRoot '..\bridge\hermes\outbox\result.md'),

  [int]$MaxTurns = 150
)

$ErrorActionPreference = 'Stop'
$workspace = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$python = 'C:\Users\gyy18\AppData\Local\hermes\hermes-agent\hermes-agent\venv\Scripts\python.exe'
if (-not (Test-Path $python)) { throw "Hermes CLI not found: $python" }

$task = Get-Content -Raw -Encoding UTF8 $TaskPath
$result = if ([IO.Path]::IsPathRooted($ResultPath)) {
  [IO.Path]::GetFullPath($ResultPath)
} else {
  [IO.Path]::GetFullPath((Join-Path $workspace $ResultPath))
}
$resultDir = Split-Path -Parent $result
New-Item -ItemType Directory -Force -Path $resultDir | Out-Null

# ponytail: the official one-shot CLI already owns sessions, auth, retries and tool approvals.
$prompt = @"
You are the implementation agent for D:\桌游. Work only in that workspace.
Read and obey AGENTS.md and every file named by the task. Do not claim completion without verification.

Task:
$task

When finished, write a UTF-8 Markdown result report to:
$result

The report must list changed files, commands actually run with outcomes, screenshots if requested, and every known remaining issue. Then give a concise final answer.
"@

Push-Location $workspace
try {
  & $python -m hermes_cli.main chat -q $prompt -Q --source tool --max-turns $MaxTurns --yolo
  if (-not (Test-Path $result)) { throw "Hermes returned without creating result report: $result" }
}
finally {
  Pop-Location
}
