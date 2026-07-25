FROM node:20-slim

RUN apt-get update && apt-get install -y \
    python3 \
    make \
    g++ \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY gamepulse/package.json gamepulse/package-lock.json ./

RUN npm ci

COPY gamepulse/ ./
COPY gamepulse.db ../gamepulse.db

RUN npx prisma generate

RUN npm run build

EXPOSE 3000

ENV NODE_ENV=production
ENV PORT=3000

CMD ["npm", "run", "start"]
