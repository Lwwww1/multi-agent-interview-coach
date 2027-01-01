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

function Test-IssueEvidenceBinding($item) {
    $byId = [hashtable]::new([StringComparer]::Ordinal)
    foreach ($ev in $item.evidence) {
        if (!$ev.id -or $byId.ContainsKey($ev.id) -or $ev.qaId -cne $item.qaId) { return $false }
        $byId[$ev.id] = $ev
    }
    $keys = [System.Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
    foreach ($issue in $item.issues) {
        $key = ConvertTo-Json -InputObject @($issue.topicId, $issue.issueCode) -Compress
        if (!$keys.Add($key) -or $issue.evidenceIds -isnot [array] -or !$issue.evidenceIds.Count) { return $false }
        $seen = [System.Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
        foreach ($id in $issue.evidenceIds) {
            if ($id -isnot [string] -or !$id.Trim() -or !$seen.Add($id) -or !$byId.ContainsKey($id) -or
                $byId[$id].verified -isnot [bool] -or !$byId[$id].verified) { return $false }
        }
    }
    return $true
}

# D006 选定问题后仅按该项编号取证。交换证据顺序并检查选错另一问题的情形。
$binding = $sample.issueEvidenceCases
$targets = @($sample.real.report.items | Where-Object {
    $_.qaId -ceq $binding.qaId -and $_.dimension -ceq $binding.dimension
})
if ($targets.Count -ne 1 -or $binding.expected.Count -ne 2 -or $binding.invalid.Count -lt 7) {
    throw '缺少 D006 选证样例'
}
$target = $targets[0]
foreach ($expected in $binding.expected) {
    $chosen = @($target.issues | Where-Object {
        $_.issueCode -ceq $expected.issueCode -and $_.topicId -ceq $binding.topicId
    })
    if ($chosen.Count -ne 1) { throw "无法确定不足 $($expected.issueCode)" }
    $ids = $chosen[0].evidenceIds
    foreach ($reverse in $false, $true) {
        $pool = $target.evidence.Clone()
        if ($reverse) { [array]::Reverse($pool) }
        $picked = @($pool | Where-Object { $_.id -cin $ids })
        if ($picked.Count -ne 1 -or $picked[0].id -cne $expected.id -or
            $picked[0].quote -cne $expected.quote -or $picked[0].segmentId -cne $expected.segmentId) {
            throw "所选不足与引文不符 $($expected.issueCode)"
        }
    }
}
# 本组只检查 Q01 对计划的贡献。跨场资格由 multiIssueCase 单独验证。
if ($binding.trainingSelections.Count -ne 4) { throw '缺少训练建议选证样例' }
foreach ($plan in $binding.trainingSelections) {
    $matches = @($target.issues | Where-Object {
        $_.issueCode -ceq $plan.issueCode -and $_.topicId -ceq $binding.topicId
    })
    $accepted = $matches.Count -eq 1 -and $plan.evidenceIds.Count -gt 0
    foreach ($id in $plan.evidenceIds) {
        if ($id -cnotin $matches[0].evidenceIds) { $accepted = $false }
    }
    if ($accepted -ne $plan.accepted) { throw "训练依据与所选不足不符 $($plan.issueCode)" }
}
$issueSchema = ConvertTo-Json -InputObject $schemaDefs.ReviewIssue -Depth 15 -Compress
foreach ($case in $binding.invalid) {
    $trial = ConvertTo-Json -InputObject $target -Depth 12 | ConvertFrom-Json -AsHashtable
    if ($case.Contains('evidenceIds')) { $trial.issues[0].evidenceIds = $case.evidenceIds }
    else { $trial.issues[0].Remove('evidenceIds') }
    foreach ($ev in $trial.evidence) {
        if ($ev.id -ceq $case.unverifiedId) { $ev.verified = $false }
    }
    if (Test-IssueEvidenceBinding $trial) { throw "未拦截无效绑定 $($case.name)" }
    # 归属与核验由服务检查。字段本身的约束还必须由 OpenAPI 拒绝。
    if ($case.name -cin '缺少字段','没有依据','空白编号','重复引用') {
        $detailJson = ConvertTo-Json -InputObject $trial.issues[0] -Depth 10 -Compress
        if (Test-Json -Json $detailJson -Schema $issueSchema -ErrorAction SilentlyContinue) {
            throw "OpenAPI 未拒绝 $($case.name)"
        }
    }
}

foreach ($item in $sample.real.report.items) {
    if (!(Test-IssueEvidenceBinding $item)) { throw "不足与引文不匹配 $($item.qaId)" }
    Confirm-Shape $item $schemaDefs.ReviewItem "内部评价项 $($item.qaId)"
}
$multi = $sample.multiIssueCase
$first = @($multi.items | Where-Object { $_.sessionId -eq $multi.items[0].sessionId })
if (($first.score | Measure-Object -Average).Average -ne $multi.expected.firstSessionAverage) {
    throw '不足明细导致评分分母错误。'
}
$groups = @{}
foreach ($item in $multi.items) {
    if (!(Test-IssueEvidenceBinding $item)) { throw "统计摘要证据错误 $($item.qaId)" }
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
# CR-003 两个入口均不能由客户端指定轮数，即使传入的是正式值。
$mockSchema = (@{ '$schema' = 'https://json-schema.org/draft/2020-12/schema'; '$defs' = $schemaDefs; allOf = @($schemaDefs.MockCreate) } |
    ConvertTo-Json -Depth 90 -Compress).Replace('#/components/schemas/', '#/$defs/')
foreach ($payload in @(@{resumeId='CV01'}, @{problemId='P-CACHE-01'})) {
    if (!(Test-Json -Json ($payload | ConvertTo-Json -Compress) -Schema $mockSchema)) { throw '合法的模拟创建请求未通过' }
    foreach ($count in 2,5,10) {
        $payload.plannedRounds = $count
        if (Test-Json -Json ($payload | ConvertTo-Json -Compress) -Schema $mockSchema -ErrorAction SilentlyContinue) {
            throw "创建模拟时不应接受 $count 轮"
        }
    }
}
Write-Output '两种创建请求均可省略轮数，已拒绝 6 个自定义轮数样例。'
Write-Output "核对通过 $checked 个契约样例、$($fixtures.Count) 步联调样例，创建请求号、D004 分组统计及 D006 逐项选证通过。已拦截 $($binding.invalid.Count) 种无效关联，核对 $($binding.trainingSelections.Count) 个训练选证样例。"
