$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
$appPath = Join-Path $root 'src\App.tsx'
if (-not (Test-Path $appPath)) { throw 'Lance ce script depuis le dossier racine SAMA FBO.' }
$app = Get-Content $appPath -Raw
if ($app -match "from './components/ThemeToggle'") { Write-Host 'Le bouton Liquid Glass est déjà intégré.' -ForegroundColor Yellow; exit 0 }
$app = $app.Replace("import { Sun, Moon, RotateCcw } from 'lucide-react'", "import { RotateCcw } from 'lucide-react'")
if ($app -notmatch "import \.\/components\/ThemeToggle") {
  $app = $app -replace "(import Splash from './components/Splash'\r?\n)", "$1import ThemeToggle from './components/ThemeToggle'`r`n"
}
$pattern = '<button className="theme-toggle" onClick=\{\(\) => setTheme\(\(current\) => current === ''dark'' \? ''light'' : ''dark''\)\} aria-label=\{theme === ''dark'' \? ''Activer le mode clair'' : ''Activer le mode sombre''\} title=\{theme === ''dark'' \? ''Mode clair'' : ''Mode sombre''\}>\{theme === ''dark'' \? <Sun size=\{19\} \/> : <Moon size=\{19\} \/>}<span>\{theme === ''dark'' \? ''Mode clair'' : ''Mode sombre''\}<\/span><\/button>'
$replacement = '<ThemeToggle theme={theme} onChange={setTheme} />'
$updated = [regex]::Replace($app, $pattern, $replacement, 1)
if ($updated -eq $app) { throw 'Le bouton actuel n’a pas été reconnu. Aucun fichier App.tsx n’a été modifié.' }
Set-Content -Path $appPath -Value $updated -Encoding utf8
Write-Host 'Installation terminée. Le fichier App.tsx a été mis à jour.' -ForegroundColor Green
Write-Host 'Lance maintenant : npm.cmd run build'
