# ChatApp — convenience targets for local development
# Usage:  make dev    (installs deps, starts backend + frontend)
#         make server
#         make client

.PHONY: install server client dev

install:
	cd server && npm install
	cd client && npm install

server:
	cd server && npm run dev

client:
	cd client && npm run dev

dev: install
	@echo "🚀 Backend  → http://localhost:5000"
	@echo "🚀 Frontend → http://localhost:5173"
	@trap 'kill 0' INT TERM; \
	(cd server && npm run dev) & \
	(cd client && npm run dev) & \
	wait
