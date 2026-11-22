# Stage 1: Build Frontend Assets
FROM node:20-slim AS builder
WORKDIR /app
COPY package.json ./
RUN npm install
COPY . ./
# Accepts VITE_API_URL during build or runtime
ARG VITE_API_URL=""
ENV VITE_API_URL=$VITE_API_URL
RUN npm run build

# Stage 2: High-Performance Nginx Web Server
FROM nginx:alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
