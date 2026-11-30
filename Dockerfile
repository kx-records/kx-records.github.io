FROM node:22-alpine

WORKDIR /app

COPY package*.json ./
RUN npm install --omit=dev

COPY server.js ./
COPY bot ./bot
COPY index.html dashboard.html admin.html portal.css dashboard.css admin.css kx-theme.css kx-home.css portal.js dashboard.js admin.js kx-boot.js kx-fx.js demo-form.js config.js ./

RUN mkdir -p /app/data/uploads

ENV NODE_ENV=production
ENV PORT=3000

EXPOSE 3000

CMD ["node", "server.js"]
