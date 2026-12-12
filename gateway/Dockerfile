# Stage 1: build the React app
FROM node:22-alpine AS ui
WORKDIR /ui
COPY frontend/package.json ./
RUN npm install
COPY frontend/ ./
RUN npm run build

# Stage 2: Node gateway that serves the built app
FROM node:22-alpine
WORKDIR /app
COPY gateway/package.json ./
RUN npm install --omit=dev
COPY gateway/src ./src
COPY --from=ui /ui/dist ./public
ENV NODE_ENV=production
EXPOSE 3000
CMD ["node", "src/server.js"]