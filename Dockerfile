FROM node:20-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y unzip && rm -rf /var/lib/apt/lists/*
COPY mayar-app.jpg z.zip
RUN unzip -q z.zip && rm z.zip
RUN D=$(find . -name package.json | head -1 | xargs dirname) && cp -a "$D/." ./
RUN npm install --include=dev && npm run build
ENV NODE_ENV=production
EXPOSE 3000
CMD npx drizzle-kit migrate && npx tsx db/seed.ts && npm start
