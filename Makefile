# ============================================================
# MDM sprendimo Makefile
# Naudojimas:
#   make init        # pirmas paleidimas — secrets, migracijos, super-admin
#   make up          # paleisti viską
#   make down        # sustabdyti
#   make logs        # logai (sekti)
#   make migrate     # paleisti DB migracijas
#   make seed        # paleisti seed (demo tenant)
#   make backup      # rankinis backup
#   make restore F=backup-YYYYmmdd-HHMMSS.sql.gpg
#   make test        # paleisti backend + frontend testus
#   make audit-export TENANT=lkt-test
#   make security-review
# ============================================================

SHELL := /bin/sh
.DEFAULT_GOAL := help

COMPOSE := docker compose
BACKEND := $(COMPOSE) exec -T backend
PG := $(COMPOSE) exec -T postgres

.PHONY: help init env up down restart logs ps build migrate migrate-rollback seed backup restore test test-backend test-frontend lint audit audit-export security-review clean

help: ## Parodyti šią pagalbą
	@awk 'BEGIN {FS = ":.*?## "} /^[a-zA-Z_-]+:.*?## / {printf "  \033[36m%-22s\033[0m %s\n", $$1, $$2}' $(MAKEFILE_LIST)

env: ## Sugeneruoti .env iš .env.example su atsitiktiniais secrets (jei .env neegzistuoja)
	@if [ ! -f .env ]; then \
		cp .env.example .env; \
		JWT_A=$$(openssl rand -base64 32); \
		JWT_R=$$(openssl rand -base64 32); \
		ENC_K=$$(openssl rand -base64 32); \
		PG_PW=$$(openssl rand -base64 24 | tr -d '=+/' | cut -c1-24); \
		sed -i.bak "s|CHANGE_ME_32_BYTES_BASE64|$$JWT_A|" .env && \
		sed -i.bak "0,/CHANGE_ME_32_BYTES_BASE64/{s|CHANGE_ME_32_BYTES_BASE64|$$JWT_R|}" .env && \
		sed -i.bak "0,/CHANGE_ME_32_BYTES_BASE64/{s|CHANGE_ME_32_BYTES_BASE64|$$ENC_K|}" .env && \
		sed -i.bak "s|CHANGE_ME|$$PG_PW|g" .env && \
		rm -f .env.bak; \
		echo "✓ .env sugeneruotas su atsitiktiniais secrets"; \
	else \
		echo "✓ .env jau egzistuoja, praleidžiama"; \
	fi

init: env build ## Pirmas paleidimas: secrets + build + migracijos + super-admin
	@$(COMPOSE) up -d postgres redis
	@echo "⏳ Laukiama DB..."
	@sleep 5
	@$(COMPOSE) run --rm backend node dist/scripts/bootstrap.js || \
		$(COMPOSE) run --rm backend npm run bootstrap

build: ## Passtatyti Docker images
	$(COMPOSE) build

up: ## Paleisti visus servisus
	$(COMPOSE) up -d
	@echo "✓ Servisai paleisti. Patikrinkite: make ps && make logs"

down: ## Sustabdyti visus servisus
	$(COMPOSE) down

restart: down up ## Perkrauti viską

ps: ## Servisų būsena
	$(COMPOSE) ps

logs: ## Sekti logus (Ctrl+C — išeiti)
	$(COMPOSE) logs -f --tail=100

migrate: ## Paleisti TypeORM migracijas
	$(BACKEND) npm run migration:run

migrate-rollback: ## Atšaukti paskutinę migraciją
	$(BACKEND) npm run migration:revert

seed: ## Sukurti demo tenant (LKT-test) + demo vartotojai
	$(BACKEND) npm run seed

backup: ## Rankinis backup
	$(COMPOSE) exec -T backup /usr/local/bin/backup.sh

restore: ## Atstatyti iš backup'o (F=<failas>)
	@if [ -z "$(F)" ]; then echo "Naudojimas: make restore F=backup-YYYYmmdd-HHMMSS.sql.gpg"; exit 1; fi
	$(COMPOSE) exec -T backup /usr/local/bin/restore.sh /backups/$(F)

test: test-backend ## Paleisti visus testus

test-backend: ## Backend unit + e2e testai
	$(COMPOSE) run --rm backend npm test
	$(COMPOSE) run --rm backend npm run test:e2e

test-frontend: ## Frontend Playwright smoke testai
	$(COMPOSE) run --rm frontend npm run test

lint: ## ESLint backend + frontend
	$(COMPOSE) run --rm backend npm run lint
	$(COMPOSE) run --rm frontend npm run lint

audit: ## npm audit
	$(COMPOSE) run --rm backend npm audit --audit-level=high
	$(COMPOSE) run --rm frontend npm audit --audit-level=high

audit-export: ## Eksportuoti tenant audit log į CSV+JSON (TENANT=slug)
	@if [ -z "$(TENANT)" ]; then echo "Naudojimas: make audit-export TENANT=lkt-test"; exit 1; fi
	$(BACKEND) node dist/scripts/audit-export.js $(TENANT)

security-review: ## Pilnas saugumo įrankių paleidimas (Fazė 3)
	@mkdir -p security-review docs/atestacija
	@echo "==> [1/6] npm audit (backend + frontend)"
	cd backend && npm audit --json > ../security-review/npm-audit-backend.json 2>&1 || true
	cd frontend && npm audit --json > ../security-review/npm-audit-frontend.json 2>&1 || true
	@echo "==> [2/6] Trivy ant docker image'ų"
	MSYS_NO_PATHCONV=1 docker run --rm -v //var/run/docker.sock:/var/run/docker.sock \
	  aquasec/trivy:latest image --severity HIGH,CRITICAL --no-progress --quiet \
	  --format json --scanners vuln mdm-backend:latest > security-review/trivy-backend.json 2>/dev/null || true
	MSYS_NO_PATHCONV=1 docker run --rm -v //var/run/docker.sock:/var/run/docker.sock \
	  aquasec/trivy:latest image --severity HIGH,CRITICAL --no-progress --quiet \
	  --format json --scanners vuln mdm-frontend:latest > security-review/trivy-frontend.json 2>/dev/null || true
	@echo "==> [3/6] Semgrep SAST"
	MSYS_NO_PATHCONV=1 docker run --rm -v "$$PWD:/src" returntocorp/semgrep:latest \
	  semgrep --config=p/owasp-top-ten --config=p/typescript --config=p/nodejs \
	  --config=p/jwt --config=p/secrets --json \
	  --output=/src/security-review/semgrep.json --quiet \
	  /src/backend/src /src/frontend/src || true
	@echo "==> [4/6] Gitleaks secrets"
	MSYS_NO_PATHCONV=1 docker run --rm -v "$$PWD:/repo" zricethezav/gitleaks:latest \
	  detect --source=/repo --report-path=/repo/security-review/gitleaks.json \
	  --report-format=json --no-git --exit-code 0 || true
	@echo "==> [5/6] HTTP saugumo antraštės"
	curl -skI https://localhost > security-review/http-security-headers.txt 2>&1 || true
	openssl s_client -connect localhost:443 -showcerts < /dev/null > security-review/openssl-tls-check.txt 2>&1 || true
	@echo "==> [6/6] SHA-256 evidence hashes"
	@cd security-review && for f in *.json *.txt; do \
	  [ -f "$$f" ] && sha256sum "$$f" >> evidence-hashes.txt; \
	done
	@echo ""
	@echo "==> Saugumo peržiūra baigta. Žr. security-review/ ataskaitas ir findings.md"
	@echo "==> DAST (ZAP, testssl.sh, Nuclei) — atskirai LKT'ėje arba pen-test'e (žr. docs/atestacija/penetration-test-rekomendacijos.md)"

security-test: ## Paleisti security regression test suite (backend/test/security/*)
	$(COMPOSE) run --rm backend npm run test:e2e -- --testPathPattern=security

atestacija: ## Sugeneruoti atestacijos PDF (reikalingas pandoc + xelatex)
	@if ! command -v pandoc >/dev/null; then \
	  echo "ERROR: pandoc nepasiekiamas. Įdiegti: apt install pandoc texlive-xetex"; exit 1; \
	fi
	pandoc docs/atestacija/saugumo-atestacijos-aktas.md \
	       docs/atestacija/test-irodymu-katalogas.md \
	       docs/atestacija/penetration-test-rekomendacijos.md \
	       docs/atestacija/incident-readiness-cek.md \
	       docs/atestacija/diegimo-saugumo-checklist.md \
	  -o security-review/atestacija.pdf \
	  --pdf-engine=xelatex -V mainfont="DejaVu Sans" -V geometry:margin=2cm --toc \
	  --metadata title="MDM Sprendimo Saugumo Atestacijos Aktas" \
	  --metadata author="UAB MASTERNODE" --metadata date="$$(date +%Y-%m-%d)"

sbom: ## Sugeneruoti SBOM (CycloneDX) į docs/sbom.json
	$(COMPOSE) run --rm backend npx -y @cyclonedx/cyclonedx-npm --output-file /app/docs/sbom.json

clean: ## Sustabdyti + pašalinti volumes (DESTRUCTIVE!)
	@read -p "ĮSPĖJIMAS: ištrins visus duomenis. Tęsti? (yes/NO): " ans; \
		[ "$$ans" = "yes" ] || (echo "Atšaukta."; exit 1)
	$(COMPOSE) down -v
