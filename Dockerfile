# Build: Node puts the source files into one page (build.mjs).
FROM node:22-alpine AS build
WORKDIR /app
COPY build.mjs ./
COPY src/ src/
RUN node build.mjs

# The game runs entirely in the browser, so nginx only hands out that page.
FROM nginx:stable-alpine
ENV PORT=8080
COPY nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist/ /usr/share/nginx/html/
EXPOSE 8080
