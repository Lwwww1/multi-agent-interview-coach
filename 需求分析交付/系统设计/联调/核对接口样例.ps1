#requires -Version 7.4
param(
    [string]$ContractPath = (Join-Path $PSScriptRoot '../OpenAPI_v1.json'),
    [string]$SamplePath = (Join-Path $PSScriptRoot '../联调样例.json')
)

$ErrorActionPreference = 'Stop'
$contract = Get-Content -LiteralPath $ContractPath -Raw -Encoding utf8 | ConvertFrom-Json -AsHashtable
$sample = Get-Content -LiteralPath $SamplePath -Raw -Encoding utf8 | ConvertFrom-Json -AsHashtable
$schemaDefs = $contract.components.schemas
$checked = 0

function Resolve-Reference($value) {
    if (!$value.'$ref') { return $value }
    $target = $contract
    foreach ($part in $value.'$ref'.Substring(2).Split('/')) { $target = $target[$part] }
    if (!$target) { throw "内部引用不存在 $($value.'$ref')" }
    return $target
}

function Test-References($value) {
    if ($value -is [System.Collections.IDictionary]) {
        if ($value.'$ref') { $null = Resolve-Reference $value }
        foreach ($child in $value.Values) { Test-References $child }
    } elseif ($value -is [array]) {
        foreach ($child in $value) { Test-References $child }
    }
}

function Confirm-Shape($value, $schema, [string]$caseName) {
    $shape = @{ '$schema' = 'https://json-schema.org/draft/2020-12/schema'; '$defs' = $schemaDefs; allOf = @($schema) }
    $shapeJson = (ConvertTo-Json -InputObject $shape -Depth 90 -Compress).Replace('#/components/schemas/', '#/$defs/')
    $valueJson = ConvertTo-Json -InputObject $value -Depth 90 -Compress
    try {
        if (!(Test-Json -Json $valueJson -Schema $shapeJson)) { throw '样例与模式不符。' }
    } catch {
        throw "$caseName 未通过。$($_.Exception.Message)"
    }
    $script:checked++
}

function Confirm-MediaExamples($entry, $caseName) {
    if ($entry.Contains('example')) { Confirm-Shape $entry.example $entry.schema $caseName }
    if ($entry.examples) {
        foreach ($example in $entry.examples.GetEnumerator()) {
            Confirm-Shape $example.Value.value $entry.schema "$caseName/$($example.Key)"
        }
    }
}

Test-References $contract
$creationOnly = @()
$routes = @{}
foreach ($path in $contract.paths.GetEnumerator()) {
    foreach ($method in $path.Value.GetEnumerator()) {
        $key = $method.Key.ToUpperInvariant() + ' ' + $path.Key
        $operation = $method.Value
        $routes[$key] = $operation
        foreach ($parameter in $operation.parameters) {
            $actual = Resolve-Reference $parameter
            if ($actual.in -eq 'header' -and $actual.name -eq 'Idempotency-Key') {
                if (!$actual.required) { throw "$key 的创建请求号必须必填。" }
                $creationOnly += $key
            }
        }
        foreach ($media in $operation.requestBody.content.Values) { Confirm-MediaExamples $media "$key 请求" }
        foreach ($entry in $operation.responses.GetEnumerator()) {
            $response = Resolve-Reference $entry.Value
            foreach ($media in $response.content.Values) { Confirm-MediaExamples $media "$key $($entry.Key)" }
        }
    }
}
if (($creationOnly | Sort-Object) -join '|' -cne 'POST /interviews/mock|POST /interviews/real') {
    throw '创建请求号要求偏离 D002。'
}

$fixtures = @($sample.if02Cases | ForEach-Object { $_.operations }) + $sample.if03Cases
foreach ($fixture in $fixtures) {
    $operationKey = $routes.Keys | Where-Object {
        $pattern = (($_ -split '/') | ForEach-Object { if ($_ -match '^\{\w+\}$') { '[^/]+' } else { [regex]::Escape($_) } }) -join '/'
        $fixture.request -cmatch ('^' + $pattern + '$')
    }
    if (@($operationKey).Count -ne 1) { throw "无法定位样例操作 $($fixture.request)" }
    $operation = $routes[$operationKey]
    if ($fixture.Contains('body')) {
        Confirm-Shape $fixture.body $operation.requestBody.content.'application/json'.schema "$($fixture.request) 请求"
    }
    $response = Resolve-Reference $operation.responses[[string]$fixture.status]
    if (!$response) { throw "$($fixture.request) 未定义 HTTP $($fixture.status)" }
    if ($fixture.response -is [string]) {
        $problem = $response.content.'application/problem+json'
        $codes = @($problem.example.code) + @($problem.examples.Values | ForEach-Object { $_.value.code })
        if ($fixture.response -cnotin $codes) { throw "$($fixture.request) 缺少错误码 $($fixture.response)" }
    } else {
        $media = if ($fixture.status -ge 400) { 'application/problem+json' } else { 'application/json' }
        Confirm-Shape $fixture.response $response.content[$media].schema "$($fixture.request) $($fixture.status)"
    }
}

foreach ($item in $sample.real.report.items) {
    Confirm-Shape $item $schemaDefs.ReviewItem "内部评价项 $($item.qaId)"
}
$multi = $sample.multiIssueCase
$first = @($multi.items | Where-Object { $_.sessionId -eq $multi.items[0].sessionId })
if (($first.score | Measure-Object -Average).Average -ne $multi.expected.firstSessionAverage) {
    throw '不足明细导致评分分母错误。'
}
$groups = @{}
foreach ($item in $multi.items) {
    foreach ($detail in $item.issues) {
        $key = @($detail.topicId, $item.dimension, $detail.issueCode) -join '/'
        if (!$groups.ContainsKey($key)) { $groups[$key] = @{ sessions = @{}; answers = @{} } }
        $groups[$key].sessions[$item.sessionId] = $true
        $groups[$key].answers[($item.sessionId + '/' + $item.qaId)] = $true
    }
}
$recurring = @($groups.Values | Where-Object { $_.sessions.Count -ge 2 })
if ($recurring.Count -ne $multi.expected.recurringIssues.Count) { throw '反复问题组数不符。' }
foreach ($expected in $multi.expected.recurringIssues) {
    $key = @($multi.topicId, $multi.dimension, $expected.issueCode) -join '/'
    $group = $groups[$key]
    if ($group.sessions.Count -ne $expected.sessionCount -or $group.answers.Count -ne $expected.answerCount) {
        throw "不足统计不符 $key"
    }
}
Write-Output "核对通过 $checked 个契约样例、$($fixtures.Count) 步联调样例，创建请求号及 D004 分组统计符合设计。"
