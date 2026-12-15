FROM node:24-bookworm-slim
WORKDIR /app
RUN mkdir /app/data && chown node:node /app/data
COPY --chown=node:node server/ ./server/
COPY --chown=node:node web/ ./web/
USER node
CMD ["node", "server/media.mjs"]
