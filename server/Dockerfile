FROM node:24-alpine
WORKDIR /srv
COPY package*.json ./
RUN npm ci --omit=dev
COPY --chown=node:node server.js store.js ./
RUN chown node:node /srv
USER node
ENV NODE_ENV=production
EXPOSE 8787
CMD ["node","server.js"]
