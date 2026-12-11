FROM node:24-bookworm-slim AS frontend
WORKDIR /build
COPY client/package*.json ./
RUN npm ci
COPY client/ ./
ARG VITE_GOOGLE_CLIENT_ID=""
ENV VITE_BASE_URL=/api
ENV VITE_GOOGLE_CLIENT_ID=${VITE_GOOGLE_CLIENT_ID}
RUN npm run build

FROM maven:3.9-eclipse-temurin-25 AS backend
WORKDIR /build
COPY server/pom.xml ./
RUN mvn -B dependency:go-offline
COPY server/src ./src
RUN mvn -B -DskipTests package

FROM eclipse-temurin:25-jre-noble
RUN apt-get update && apt-get install -y --no-install-recommends nginx supervisor && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=backend /build/target/server-1.0-SNAPSHOT.jar /app/app.jar
COPY --from=frontend /build/dist /usr/share/nginx/html
COPY server/docker/nginx.conf /etc/nginx/nginx.conf
COPY server/docker/supervisord.conf /etc/supervisor/supervisord.conf
ENV SERVER_PORT=8080
EXPOSE 80
CMD ["supervisord", "-c", "/etc/supervisor/supervisord.conf"]
