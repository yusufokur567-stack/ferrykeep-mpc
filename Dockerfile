FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY mcp ./mcp
COPY extension/memory.mjs ./extension/memory.mjs
EXPOSE 8787
CMD ["node", "mcp/http.mjs", "/data/project.json", "8787"]
