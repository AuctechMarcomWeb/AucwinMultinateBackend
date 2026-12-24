# PowerShell Script to Seed Platform Admin
# Usage: .\seed-admin.ps1

$apiUrl = "https://api.aucwin.ca/api/platform-auth/seed-admin"
$email = "owner123@gmail.com"
$password = "owner123@"
$fullName = "Platform Owner"
$secret = "a419e7742014a1ef0e27f0746d8993b74fd217d7e63b114b64d835048a087de1970662003d2dee560cb1627995c30c6c"

Write-Host "🚀 Seeding Platform Admin..." -ForegroundColor Cyan
Write-Host "📍 API: $apiUrl" -ForegroundColor Gray
Write-Host "📧 Email: $email" -ForegroundColor Gray
Write-Host ""

$body = @{
    email = $email
    password = $password
    full_name = $fullName
    secret = $secret
} | ConvertTo-Json

try {
    $response = Invoke-RestMethod -Uri $apiUrl -Method Post -Body $body -ContentType "application/json"
    
    Write-Host "✅ SUCCESS!" -ForegroundColor Green
    Write-Host ""
    Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor Green
    Write-Host "🎉 Platform Admin Credentials Updated!" -ForegroundColor Green
    Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor Green
    Write-Host ""
    Write-Host "📋 Login at: https://admin.aucwin.ca/login" -ForegroundColor Cyan
    Write-Host "   Email:    $email" -ForegroundColor White
    Write-Host "   Password: $password" -ForegroundColor White
    Write-Host ""
    Write-Host "Response:" -ForegroundColor Gray
    Write-Host ($response | ConvertTo-Json -Depth 5)
    
} catch {
    Write-Host "❌ FAILED!" -ForegroundColor Red
    Write-Host ""
    Write-Host "Error: $($_.Exception.Message)" -ForegroundColor Red
    
    if ($_.Exception.Response) {
        $result = $_.Exception.Response.GetResponseStream()
        $reader = New-Object System.IO.StreamReader($result)
        $responseBody = $reader.ReadToEnd()
        Write-Host "Response: $responseBody" -ForegroundColor Yellow
    }
}
