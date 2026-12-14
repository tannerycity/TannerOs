# Tanner LIVE · instalador para la computadora del parque (Windows 10/11).
#
# Doble clic en "Instalar en esta compu.bat". Hace todo en orden:
#   1. Copia el programa a C:\TannerLIVE.
#   2. Instala Node y ffmpeg (con winget, si faltan).
#   3. Pregunta los datos UNA vez y escribe config.json:
#      usuario y clave del DVR, código de la laptop (Tanner LIVE › Ajustes ›
#      Laptop del parque) y el archivo de Google (client_secret_….json).
#   4. Revisa que el DVR entregue las cámaras.
#   5. Conecta YouTube (se abre Google: entrar con la cuenta del canal).
#   6. Hace que arranque sola al prender la compu y que no se duerma.
#   7. La deja prendida.
#
# Nada de esto sale de la computadora: las claves sólo quedan en
# C:\TannerLIVE\config.json y youtube-token.json.
#
# Prueba (sin Windows): $env:TANNER_PRUEBA = '1' salta winget, powercfg y el
# acceso directo, y toma las respuestas de $env:TANNER_RESP_*.

$ErrorActionPreference = 'Stop'
$Prueba = [bool]$env:TANNER_PRUEBA
$Origen = $PSScriptRoot
$Destino = if ($env:TANNER_DESTINO) { $env:TANNER_DESTINO } else { 'C:\TannerLIVE' }

function Titulo($t) { Write-Host ''; Write-Host "== $t ==" -ForegroundColor Yellow }
function Ok($t) { Write-Host "   $t" -ForegroundColor Green }
function Ojo($t) { Write-Host "   $t" -ForegroundColor Red }

function Pregunta($clave, $texto, $omision = '') {
  if ($Prueba) { $v = [Environment]::GetEnvironmentVariable("TANNER_RESP_$clave"); if ($v) { return $v } else { return $omision } }
  $extra = if ($omision) { " [$omision]" } else { '' }
  $v = Read-Host "$texto$extra"
  if ([string]::IsNullOrWhiteSpace($v)) { return $omision } else { return $v.Trim() }
}

function PreguntaSecreta($clave, $texto) {
  if ($Prueba) { return [Environment]::GetEnvironmentVariable("TANNER_RESP_$clave") }
  $s = Read-Host $texto -AsSecureString
  $p = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
  try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($p) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($p) }
}

function RefrescaPath {
  $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
}

function Instala($comando, $idWinget, $nombre) {
  if (Get-Command $comando -ErrorAction SilentlyContinue) { Ok "$nombre ya está instalado."; return }
  if ($Prueba) { Ojo "(prueba) faltaría instalar $nombre"; return }
  if (-not (Get-Command winget -ErrorAction SilentlyContinue)) {
    throw "No encuentro winget. Instala 'Instalador de aplicaciones' (App Installer) desde Microsoft Store y vuelve a abrir este instalador."
  }
  Write-Host "   Instalando $nombre (puede tardar unos minutos)..."
  winget install -e --id $idWinget --accept-source-agreements --accept-package-agreements --silent | Out-Host
  RefrescaPath
  if (-not (Get-Command $comando -ErrorAction SilentlyContinue)) {
    throw "Se instaló $nombre pero Windows todavía no lo ve. Cierra esta ventana y vuelve a abrir el instalador."
  }
  Ok "$nombre instalado."
}

# Busca el archivo que se descarga de Google Cloud (client_secret_....json).
function LeeClienteGoogle {
  $ruta = $null
  if (-not $Prueba) {
    $ruta = Get-ChildItem -Path "$env:USERPROFILE\Downloads" -Filter 'client_secret*.json' -ErrorAction SilentlyContinue |
      Sort-Object LastWriteTime -Descending | Select-Object -First 1 -ExpandProperty FullName
  }
  if ($ruta) {
    $usar = Pregunta 'USAR_CLIENTE' "Encontré el archivo de Google '$([IO.Path]::GetFileName($ruta))'. ¿Lo uso? (S/N)" 'S'
    if ($usar -notmatch '^[sS]') { $ruta = $null }
  }
  if (-not $ruta) { $ruta = (Pregunta 'RUTA_CLIENTE' 'Arrastra aquí el archivo client_secret_....json de Google y presiona Enter').Trim('"') }
  if (-not (Test-Path $ruta)) { throw "No encuentro ese archivo: $ruta" }
  $j = Get-Content -Raw -Path $ruta | ConvertFrom-Json
  $c = if ($j.installed) { $j.installed } else { $j.web }
  if (-not $c.client_id -or -not $c.client_secret) { throw 'Ese archivo no es el de Google (debe ser el de "App de escritorio").' }
  return @{ id = $c.client_id; secreto = $c.client_secret }
}

function EscribeConfig($ruta) {
  Write-Host '   Te voy a pedir 4 cosas. Nada sale de esta computadora.'
  $ip = Pregunta 'IP' '1/4 · IP del DVR' '192.168.100.200'
  $usuario = Pregunta 'USUARIO' '2/4 · Usuario del DVR (el limitado que dio el instalador)'
  if (-not $usuario) { throw 'Falta el usuario del DVR.' }
  $clave = PreguntaSecreta 'CLAVE' '      Contraseña de ese usuario (no se ve al escribir)'
  if (-not $clave) { throw 'Falta la contraseña del DVR.' }
  $canales = Pregunta 'CANALES' '      Canales del DVR de Cancha 1, 2, 3 y 4, separados por coma' '9,10,11,12'
  $nums = @($canales -split '[,\s]+' | Where-Object { $_ -match '^\d+$' } | ForEach-Object { [int]$_ })
  if ($nums.Count -lt 1 -or $nums.Count -gt 8) { throw 'Escribe de 1 a 8 canales, ej. 9,10,11,12' }
  $codigo = Pregunta 'CODIGO' '3/4 · Código de la laptop (Tanner LIVE › Ajustes › Laptop del parque › Conectar una laptop)'
  $codigo = $codigo.ToLower().Trim()
  if ($codigo -notmatch '^[0-9a-f]{64}$') { throw 'El código debe tener 64 letras y números. Cópialo otra vez de Tanner LIVE.' }
  Write-Host '   4/4 · Archivo de Google Cloud (client_secret_....json)'
  $g = LeeClienteGoogle
  $camaras = @()
  for ($i = 0; $i -lt $nums.Count; $i++) { $camaras += [ordered]@{ nombre = "Cancha $($i + 1)"; canal = $nums[$i] } }
  $cfg = [ordered]@{
    dvr = [ordered]@{ host = $ip; puerto = 554; usuario = $usuario; clave = $clave }
    calidad = 'principal'; recodificar = $false
    camaras = $camaras
    tanner = [ordered]@{ codigo = $codigo }
    youtube = [ordered]@{ client_id = $g.id; client_secret = $g.secreto; hecho_para_ninos = $true; borrar_al_terminar = $true }
  }
  # UTF-8 sin BOM (Node lo lee directo).
  [IO.File]::WriteAllText($ruta, ($cfg | ConvertTo-Json -Depth 6), (New-Object Text.UTF8Encoding $false))
  Ok 'Configuración guardada.'
}

try {
  Write-Host 'Tanner LIVE · instalación de la computadora del parque' -ForegroundColor Cyan

  Titulo '1/7 · Copiar el programa'
  New-Item -ItemType Directory -Force -Path $Destino | Out-Null
  if ((Resolve-Path $Origen).Path -ne (Resolve-Path $Destino).Path) {
    Get-ChildItem -Path $Origen -File | Where-Object { $_.Name -notin @('config.json', 'youtube-token.json', 'youtube-estado.json') } |
      Copy-Item -Destination $Destino -Force
  }
  Ok "Listo en $Destino"

  Titulo '2/7 · Node y ffmpeg'
  Instala 'node' 'OpenJS.NodeJS.LTS' 'Node'
  Instala 'ffmpeg' 'Gyan.FFmpeg' 'ffmpeg'

  Titulo '3/7 · Datos'
  $config = Join-Path $Destino 'config.json'
  $rehacer = 'S'
  if (Test-Path $config) { $rehacer = Pregunta 'REHACER' 'Ya hay una configuración. ¿La vuelvo a hacer? (S/N)' 'N' }
  if ($rehacer -match '^[sS]') { EscribeConfig $config } else { Ok 'Uso la configuración que ya existe.' }

  Set-Location $Destino
  if ($Prueba) { Write-Host '(prueba) termina aquí'; exit 0 }

  Titulo '4/7 · Revisar las cámaras'
  node transmite.mjs --revisar
  if ($LASTEXITCODE -ne 0) {
    $sigue = Pregunta 'SIGUE' 'Alguna cámara tiene problema. ¿Sigo de todos modos? (S/N)' 'N'
    if ($sigue -notmatch '^[sS]') { throw 'Revisa usuario, contraseña y canales del DVR, y que esta compu esté en la red del parque. Luego vuelve a abrir el instalador.' }
  }

  Titulo '5/7 · Conectar YouTube'
  if (Test-Path (Join-Path $Destino 'youtube-token.json')) { Ok 'YouTube ya estaba conectado.' }
  else {
    Write-Host '   Se abre Google: entra con la cuenta DUEÑA del canal del club y acepta.'
    Write-Host '   Si dice que la app no está verificada: Configuración avanzada › Ir a Tanner LIVE.'
    node autoriza.mjs
    if ($LASTEXITCODE -ne 0) { throw 'No se conectó YouTube. Vuelve a abrir el instalador para intentarlo otra vez.' }
  }

  Titulo '6/7 · Que arranque sola y no se duerma'
  $inicio = [Environment]::GetFolderPath('Startup')
  $sh = New-Object -ComObject WScript.Shell
  $acceso = $sh.CreateShortcut((Join-Path $inicio 'Tanner LIVE.lnk'))
  $acceso.TargetPath = Join-Path $Destino 'Tanner LIVE (dejar prendido).bat'
  $acceso.WorkingDirectory = $Destino
  $acceso.WindowStyle = 7
  $acceso.Save()
  Ok 'Arranca sola al prender la compu.'
  try {
    powercfg /change standby-timeout-ac 0 | Out-Null
    powercfg /change hibernate-timeout-ac 0 | Out-Null
    # Con la tapa cerrada y conectada a la corriente: no hacer nada.
    powercfg /setacvalueindex SCHEME_CURRENT SUB_BUTTONS LIDACTION 0 | Out-Null
    powercfg /setactive SCHEME_CURRENT | Out-Null
    Ok 'Conectada a la corriente no se duerme, ni con la tapa cerrada.'
  } catch { Ojo 'No pude cambiar la energía: en Configuración › Energía pon "Suspender: Nunca" (conectada).' }

  Titulo '7/7 · Prender Tanner LIVE'
  Start-Process -FilePath (Join-Path $Destino 'Tanner LIVE (dejar prendido).bat') -WorkingDirectory $Destino -WindowStyle Minimized
  Ok 'Listo. En Tanner LIVE › Ajustes › Laptop del parque debe decir "En línea".'
  Write-Host ''
  Write-Host 'Déjala conectada por cable al router del parque y a la corriente.' -ForegroundColor Cyan
}
catch {
  Ojo ''
  Ojo $_.Exception.Message
}
if (-not $Prueba) { Read-Host 'Presiona Enter para cerrar' | Out-Null }
