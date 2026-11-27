FROM node:22-slim
WORKDIR /app
COPY backend/package*.json ./
RUN npm install --omit=dev
COPY backend/src ./src
# tsx is required by start; installed as a runtime dependency below
ENV NODE_ENV=production PORT=8080
EXPOSE 8080
CMD ["npm", "start"]
