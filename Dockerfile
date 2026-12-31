# Build: Node puts the source files into one page (build.mjs).
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY build.mjs ./
COPY src/ src/
RUN node build.mjs

# One small Node server hands out the page and runs the online tables on the same rules engine.
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=8080
COPY --from=build /app/node_modules/ node_modules/
COPY --from=build /app/dist/ dist/
COPY package.json ./
COPY src/engine.js src/bots.js src/
COPY server/ server/
USER node
EXPOSE 8080
CMD ["node", "server/index.mjs"]
