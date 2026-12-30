# 在 Windows 上按分句重新合成普通话旁白。无须网络或外部语音密钥。
param([string]$Voice = "Microsoft Yaoyao")
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$base = Join-Path $PSScriptRoot "../public/shaoxing/tour"
$folder = Join-Path $base "voice"
[void][System.IO.Directory]::CreateDirectory($folder)
$scriptData = Get-Content -Raw -Encoding UTF8 -LiteralPath (Join-Path $base 'script.json') | ConvertFrom-Json
$city = Get-Content -Raw -Encoding UTF8 -LiteralPath (Join-Path $base 'city.json') | ConvertFrom-Json
$dataClips = & node.exe (Join-Path $PSScriptRoot 'shaoxing-facts.mjs')
if ($LASTEXITCODE -ne 0) { throw '无法读取统计口径' }
$facts = [System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($dataClips)) | ConvertFrom-Json
$manifest = [ordered]@{}
$speaker = [System.Speech.Synthesis.SpeechSynthesizer]::new()
$format = [System.Speech.AudioFormat.SpeechAudioFormatInfo]::new(22050, 16, 1)

function Write-ShaoxingClip([string]$Id, [string]$Text, [double]$Limit = 100) {
    if ($Id -notmatch '^[a-zA-Z0-9_-]+$') { throw "Invalid clip id $Id" }
    $file = "$Id.wav"
    $path = Join-Path $folder $file
    for ($rate = -1; $rate -le 4; $rate++) {
        $speaker.Rate = $rate
        $speaker.SetOutputToWaveFile($path, $format)
        try { $speaker.Speak($Text) } finally { $speaker.SetOutputToNull() }
        $length = [Math]::Round(((Get-Item -LiteralPath $path).Length - 44) / 44100, 3)
        if ($length -le 0.1) { throw "No speech for $Id" }
        if ($length -lt $Limit - 0.08) { break }
    }
    if ($length -gt $Limit) { throw "Increase duration for $Id ($length seconds)" }
    $manifest[$Id] = [ordered]@{ file = $file; text = $Text; duration = $length }
    Write-Output "$Id   $length s    rate $rate"
}

try {
    if (-not ($speaker.GetInstalledVoices().VoiceInfo.Name -contains $Voice)) {
        $Voice = ($speaker.GetInstalledVoices().VoiceInfo | Where-Object { $_.Culture.Name -eq 'zh-CN' } | Select-Object -First 1).Name
    }
    $speaker.SelectVoice($Voice)
    foreach ($scene in $scriptData.playlist) {
        for ($i = 0; $i -lt $scene.narration.Count; $i++) {
            $cue = $scene.narration[$i]
            $next = if ($i+1 -lt $scene.narration.Count) { $scene.narration[$i+1].at } else { $scene.duration + $scene.hold }
            Write-ShaoxingClip "$($scene.id)-$i" $cue.text ($next - $cue.at)
        }
    }
    for ($i = 0; $i -lt $city.guide.Count; $i++) {
        Write-ShaoxingClip "guide-$i" $city.guide[$i].answer
    }
    foreach ($stop in $city.stops) {
        Write-ShaoxingClip "site-$($stop.id)" $stop.description
        foreach ($item in $stop.features) {
            Write-ShaoxingClip "$($stop.id)-$($item.id)" $item.description
        }
    }
    foreach ($item in $facts) {
        $limit = if ($item.limit) { $item.limit } else { 100 }
        Write-ShaoxingClip $item.clip $item.answer $limit
    }
    [System.IO.File]::WriteAllText((Join-Path $folder "index.json"), ($manifest | ConvertTo-Json -Depth 4), [System.Text.UTF8Encoding]::new($false))
} finally { $speaker.Dispose() }
