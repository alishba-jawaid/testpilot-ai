SHELL := /bin/bash
PY := backend/.venv/bin/python
PIP := backend/.venv/bin/pip

.PHONY: bootstrap backend-install web-install api web dev test test-backend test-frontend lint demo clean

bootstrap: backend-install web-install

backend-install:
	python3 -m venv backend/.venv
	$(PIP) install -q --upgrade pip
	$(PIP) install -q -e "backend[dev]"
	$(PY) -m playwright install chromium

web-install:
	cd frontend && npm install

api:
	cd backend && .venv/bin/uvicorn app.main:app --reload --port 8000

web:
	cd frontend && npm run dev

dev:
	$(MAKE) -j2 api web

test: test-backend test-frontend

test-backend:
	cd backend && .venv/bin/pytest

test-frontend:
	cd frontend && npm test -- --run

lint:
	cd backend && .venv/bin/ruff check app tests

demo:
	cd backend && .venv/bin/python -m app.demo

clean:
	rm -rf backend/.venv frontend/node_modules backend/var
