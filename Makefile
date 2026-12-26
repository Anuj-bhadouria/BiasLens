.PHONY: data test backend frontend build

data:
	cd backend && .venv/bin/python scripts/fetch_data.py

test:
	cd backend && .venv/bin/pytest -v

backend:
	cd backend && PYTHONPATH=src .venv/bin/uvicorn biaslens.api.main:app --reload --port 8000

frontend:
	cd frontend && npm run dev

build:
	cd frontend && npm run build
