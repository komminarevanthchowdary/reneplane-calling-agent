FROM node:20-alpine
WORKDIR /app
COPY package.json ./
COPY server ./server
COPY public ./public
COPY prompts ./prompts
ENV NODE_ENV=production PORT=8787 CALL_PROVIDER=simulation
EXPOSE 8787
USER node
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:${PORT}/health || exit 1
CMD ["node", "server/src/index.js"]
