# Run on Windows with Microsoft Zira Desktop installed. Existing Unit 1–2 recordings are reused.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$examVoiceDir = Join-Path $PSScriptRoot '../public/images/exam/english/grade-1/voices'
New-Item -ItemType Directory -Force -Path $examVoiceDir | Out-Null
$examWords = @('apple','hat','bag','can','dog','duck','desk','door','fish','chips','chicken','milk','bell','pencil','pen','girl','gate','garden','goat','head','horse','hair','hand')
$examSynth = New-Object System.Speech.Synthesis.SpeechSynthesizer
try {
  $examSynth.SelectVoice('Microsoft Zira Desktop')
  $examSynth.Rate = -2
  foreach ($examWord in $examWords) {
    $examSynth.SetOutputToWaveFile((Join-Path $examVoiceDir ($examWord + '.wav')))
    $examSynth.Speak($examWord)
    $examSynth.SetOutputToNull()
  }
} finally { $examSynth.Dispose() }
Write-Output ('Generated ' + $examWords.Count + ' English vocabulary recordings.')
