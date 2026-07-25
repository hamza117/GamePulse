FROM node:20-slim

RUN apt-get update && apt-get install -y \
    python3 \
    make \
    g++ \
    git \
    git-lfs \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY gamepulse/package.json gamepulse/package-lock.json ./

RUN npm ci

COPY gamepulse/ ./
COPY gamepulse.db ../gamepulse.db

RUN ls -lh ../gamepulse.db || echo "WARNING: gamepulse.db not found"

RUN npx prisma generate

RUN npm run build

EXPOSE 8080

ENV NODE_ENV=production
ENV PORT=8080

CMD ["npm", "run", "start"]
