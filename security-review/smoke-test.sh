#!/usr/bin/env bash
# Smoke test of all frontend API contracts vs backend routes.
# Acts as a user clicking through every page.
#
# Usage: bash smoke-test.sh > smoke-test-results.txt

set -u
ADMIN=$(cat /tmp/admin-token)
TENANT=$(cat /tmp/tenant-token)
BASE="https://localhost/api"

pass=0
fail=0
results=""

check() {
  local label="$1"
  local expected="$2"
  local actual="$3"
  local body="$4"

  if [[ "$actual" == "$expected" ]]; then
    pass=$((pass + 1))
    results+="PASS  $label → $actual\n"
  else
    fail=$((fail + 1))
    short_body=$(echo "$body" | head -c 200 | tr -d '\n')
    results+="FAIL  $label → got $actual, want $expected | $short_body\n"
  fi
}

api() {
  local method="$1"
  local path="$2"
  local token="$3"
  local body="${4:-}"
  local label="$5"
  local expected="$6"

  if [[ -n "$body" ]]; then
    response=$(curl -sk -X "$method" "$BASE$path" \
      -H "Authorization: Bearer $token" \
      -H "Content-Type: application/json" \
      -d "$body" \
      -w "\n___STATUS___%{http_code}")
  else
    response=$(curl -sk -X "$method" "$BASE$path" \
      -H "Authorization: Bearer $token" \
      -w "\n___STATUS___%{http_code}")
  fi
  status=$(echo "$response" | grep -oE '___STATUS___[0-9]+' | tail -1 | sed 's/___STATUS___//')
  body_resp=$(echo "$response" | sed -E 's/___STATUS___[0-9]+$//')
  check "$label ($method $path)" "$expected" "$status" "$body_resp"
}

echo "===== SUPER_ADMIN smoke test ====="
# Frontend platform calls
api GET    /auth/me                       "$ADMIN" "" "AUTH-1: /auth/me" "200"
api GET    /platform/stats                "$ADMIN" "" "PLATFORM-1: /platform/stats" "200"
api GET    /platform/tenants              "$ADMIN" "" "PLATFORM-2: /platform/tenants list" "200"
api GET    /platform/tenants/lkt-iso-a    "$ADMIN" "" "PLATFORM-3: GET one tenant" "200"
api GET    /platform/tenants/lkt-iso-a/stats "$ADMIN" "" "PLATFORM-4: tenant stats" "200"
api GET    /platform/users                "$ADMIN" "" "PLATFORM-5: list platform users" "200"
api GET    /auth/oidc/config              "$ADMIN" "" "SSO-1: config" "200"
api GET    /auth/oidc/group-mappings      "$ADMIN" "" "SSO-2: mappings list" "200"

# Mutations (PUT vs PATCH on tenants)
api PATCH  /platform/tenants/lkt-iso-a    "$ADMIN" '{"name":"Iso A renamed"}' "PLATFORM-MUT-1: PATCH tenant" "200"
api PUT    /platform/tenants/lkt-iso-a    "$ADMIN" '{"name":"Iso A v2"}'     "PLATFORM-MUT-2: PUT tenant (frontend uses)" "200"
api DELETE /platform/tenants/non-existing-xyz "$ADMIN" "" "PLATFORM-MUT-3: DELETE tenant" "404"

echo ""
echo "===== TENANT_ADMIN smoke test ====="
api GET    /auth/me                                  "$TENANT" "" "T-AUTH: /auth/me" "200"
api GET    /tenants/lkt-iso-a/devices                "$TENANT" "" "T-DEV-1: list devices" "200"
api GET    /tenants/lkt-iso-a/policies               "$TENANT" "" "T-POL-1: list policies" "200"
api GET    /tenants/lkt-iso-a/apps                   "$TENANT" "" "T-APP-1: list apps" "200"
api GET    /tenants/lkt-iso-a/users                  "$TENANT" "" "T-USR-1: list users" "200"
api GET    /tenants/lkt-iso-a/audit                  "$TENANT" "" "T-AUD-1: audit list" "200"
api GET    /tenants/lkt-iso-a/siem/configs           "$TENANT" "" "T-SIEM-1: siem configs" "200"

# Cross-tenant isolation: lkt-iso-a admin → lkt-iso-b → 403
api GET    /tenants/lkt-iso-b/devices                "$TENANT" "" "T-ISO-1: cross-tenant block" "403"

# Policy CRUD (PUT vs PATCH)
POLICY_BODY='{"name":"smoke-test-policy","amapiJson":{"applications":[]},"description":"smoke"}'
POLICY_ID=$(curl -sk -X POST "$BASE/tenants/lkt-iso-a/policies" \
  -H "Authorization: Bearer $TENANT" -H "Content-Type: application/json" \
  -d "$POLICY_BODY" | node -e "
let s='';process.stdin.on('data',d=>s+=d);process.stdin.on('end',()=>{
  try{const r=JSON.parse(s);console.log(r.id||'no-id');}catch(e){console.log('parse-error');}
});")
echo "Created policy: $POLICY_ID"
if [[ "$POLICY_ID" != "no-id" && "$POLICY_ID" != "parse-error" ]]; then
  api PATCH "/tenants/lkt-iso-a/policies/$POLICY_ID" "$TENANT" '{"description":"updated"}' "T-POL-MUT-1: PATCH policy" "200"
  api PUT   "/tenants/lkt-iso-a/policies/$POLICY_ID" "$TENANT" '{"description":"updated-v2"}' "T-POL-MUT-2: PUT policy (frontend uses)" "200"
  api DELETE "/tenants/lkt-iso-a/policies/$POLICY_ID" "$TENANT" "" "T-POL-MUT-3: DELETE policy" "204"
else
  results+="SKIP  Policy CRUD — sukurti politiką nepavyko\n"
fi

# Enrollment
api POST   /tenants/lkt-iso-a/enrollment/tokens "$TENANT" '{"validDays":1}' "T-ENR-1: create token" "201"

echo ""
echo "===== Results ====="
echo -e "$results"
echo ""
echo "PASS: $pass"
echo "FAIL: $fail"
