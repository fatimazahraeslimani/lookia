# syntax=docker/dockerfile:1.7
# Image du frontend LOOKIA (React 19 + Vite), servie par Nginx.
# Cibles :
#   docker build --target test -t lookia-frontend-test .   -> lint (Oxlint) + tests (Vitest)
#   docker build -t lookia-frontend .                      -> image de production (cible par défaut)
# Nginx sert l'application et relaie /api et /storage vers le backend (BACKEND_UPSTREAM).

# ---------- Dépendances ----------
FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
# --ignore-scripts : onnxruntime-node (dépendance Node.js de @huggingface/transformers) n'est pas
# utilisé dans le navigateur ; son script télécharge des binaires inutiles. Le build reste identique.
RUN npm ci --ignore-scripts --no-audit --no-fund

# ---------- Tests ----------
FROM deps AS test
COPY . .
RUN mkdir -p /reports
CMD ["sh", "-c", "npm run lint && npx vitest run --reporter=default --reporter=junit --outputFile.junit=/reports/vitest-junit.xml"]

# ---------- Build ----------
FROM deps AS build
COPY . .
ARG VITE_API_URL=/api
ENV VITE_API_URL=${VITE_API_URL}
RUN npm run build

# ---------- Production : Nginx sans droits root (port 8080) ----------
FROM nginxinc/nginx-unprivileged:1.27-alpine AS production
ENV BACKEND_UPSTREAM=backend:8080
COPY docker/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/nginx-health || exit 1
