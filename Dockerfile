FROM node:22-slim

WORKDIR /app

# Dependencias primero para aprovechar la cache de capas
COPY package*.json ./
RUN npm ci --omit=dev

COPY . .

# El índice se construye durante el build para que el contenedor arranque listo
RUN npm run ingest

ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://localhost:3000/api/salud').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "src/server.js"]
