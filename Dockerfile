FROM node:20-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y unzip && rm -rf /var/lib/apt/lists/*
COPY mayar-app.jpg z.zip
RUN unzip -o -q z.zip || true
RUN rm -f z.zip
RUN D=$(find . -name package.json -exec dirname {} \; | head -1) && if [ "$D" != "." ]; then cp -a "$D/." ./; fi
RUN npm install --include=dev --legacy-peer-deps && npm run build
ENV NODE_ENV=production
EXPOSE 3000
CMD npx drizzle-kit migrate; npx -y tsx db/seed.ts; npm start
