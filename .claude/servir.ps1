param([string]$Pasta, [int]$Porta = 4600)
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$Porta/")
$listener.Start()
Write-Host "Servindo $Pasta em http://localhost:$Porta/"
$tipos = @{ ".html"="text/html; charset=utf-8"; ".css"="text/css; charset=utf-8"; ".js"="application/javascript; charset=utf-8";
  ".webp"="image/webp"; ".jpeg"="image/jpeg"; ".jpg"="image/jpeg"; ".png"="image/png"; ".svg"="image/svg+xml"; ".md"="text/plain; charset=utf-8" }
while ($listener.IsListening) {
  $ctx = $listener.GetContext()
  try {
    $caminho = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath).TrimStart('/')
    if ($caminho -eq "") { $caminho = "index.html" }
    $arquivo = [System.IO.Path]::GetFullPath((Join-Path $Pasta $caminho))
    if ($arquivo.StartsWith([System.IO.Path]::GetFullPath($Pasta)) -and (Test-Path $arquivo -PathType Leaf)) {
      $bytes = [System.IO.File]::ReadAllBytes($arquivo)
      $ext = [System.IO.Path]::GetExtension($arquivo).ToLower()
      $ctx.Response.ContentType = $(if ($tipos.ContainsKey($ext)) { $tipos[$ext] } else { "application/octet-stream" })
      $ctx.Response.Headers.Add("Cache-Control", "no-store")
      $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
    } else { $ctx.Response.StatusCode = 404 }
  } catch { $ctx.Response.StatusCode = 500 }
  $ctx.Response.Close()
}
