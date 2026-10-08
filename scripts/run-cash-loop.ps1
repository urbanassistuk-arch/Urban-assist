$ErrorActionPreference = "Stop"

$env:NEXT_PUBLIC_PAYMENT_ELEMENT = "1"
$env:NODE_OPTIONS = "--max-old-space-size=6144"

$stripeSecret = (Get-Content apps/customer/.env | Select-String '^STRIPE_SECRET_KEY=' | ForEach-Object { $_.Line.Substring(18).Trim('"').Trim('''') })
$stripePub = (Get-Content apps/customer/.env | Select-String '^NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=' | ForEach-Object { $_.Line.Substring(35).Trim('"').Trim('''') })
$env:STRIPE_SECRET_KEY = $stripeSecret
$env:NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY = $stripePub

$supabaseStatus = & supabase status -o env
$supabaseStatus | ForEach-Object {
    if ($_ -match '^(API_URL|ANON_KEY|SERVICE_ROLE_KEY)=(.*)$') {
        $key = $matches[1]
        $val = $matches[2].Trim('"')
        if ($key -eq 'API_URL') { $env:NEXT_PUBLIC_SUPABASE_URL = $val }
        if ($key -eq 'ANON_KEY') { $env:NEXT_PUBLIC_SUPABASE_ANON_KEY = $val }
        if ($key -eq 'SERVICE_ROLE_KEY') { $env:SUPABASE_SERVICE_ROLE_KEY = $val }
    }
}

Write-Host "Resetting test customer bookings & rate limits..."
psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -c "update bookings set status = 'completed' where customer_id = 'a0000000-0000-4000-8000-000000000003' and status not in ('completed', 'cancelled');"
node scripts/clear-ratelimits.mjs

Write-Host "Building provider and admin..."
pnpm --filter @urban-assist/provider build
pnpm --filter @urban-assist/admin build

Write-Host "Running customer cash loop E2E test..."
pnpm exec playwright test customer.e2e.spec.ts --config e2e/playwright.config.ts
