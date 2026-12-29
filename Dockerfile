FROM node:20-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y unzip && rm -rf /var/lib/apt/lists/*
COPY mayar-app.jpg /app/z.zip
RUN echo "=== ZIP CONTENT TOP ===" && unzip -l /app/z.zip | head -25
RUN mkdir -p /tmp/x && unzip -q /app/z.zip -d /tmp/x
RUN echo "=== package.json locations ===" && find /tmp/x -maxdepth 6 -name package.json -not -path '*/node_modules/*'
RUN echo "=== index.html locations ===" && find /tmp/x -maxdepth 6 -name index.html -not -path '*/node_modules/*'
RUN D=$(find /tmp/x -maxdepth 6 -name package.json -not -path '*/node_modules/*' | head -1 | xargs -r dirname) && \
    echo "APP DIR: $D" && ls -la "$D" | head -30 && \
    cp -a "$D/." /app/ && \
    rm -rf /tmp/x /app/z.zip
RUN echo "=== FINAL /app ===" && ls -la /app
RUN test -f /app/index.html && echo "OK index.html EXISTS" || echo "!!! index.html MISSING"
RUN npm install --include=dev --legacy-peer-deps
RUN npm run build
ENV NODE_ENV=production
EXPOSE 3000
CMD npx drizzle-kit migrate || true; npx -y tsx db/seed.ts || true; npm start
