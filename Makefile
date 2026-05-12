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

security-review: ## Saugumo įrankių paleidimas (žr. SECURITY-REVIEW.md)
	@bash scripts/security-review.sh

sbom: ## Sugeneruoti SBOM (CycloneDX) į docs/sbom.json
	$(COMPOSE) run --rm backend npx -y @cyclonedx/cyclonedx-npm --output-file /app/docs/sbom.json

clean: ## Sustabdyti + pašalinti volumes (DESTRUCTIVE!)
	@read -p "ĮSPĖJIMAS: ištrins visus duomenis. Tęsti? (yes/NO): " ans; \
		[ "$$ans" = "yes" ] || (echo "Atšaukta."; exit 1)
	$(COMPOSE) down -v
