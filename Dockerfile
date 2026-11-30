# ==========================================
# 1. Estágio de Build (Node 20 Alpine)
# ==========================================
FROM node:20-alpine AS build
WORKDIR /app

# Copia manifestos de dependências
COPY package*.json ./
RUN npm ci

# Copia todo o código-fonte e executa a compilação do Vite
COPY . ./
RUN npm run build

# ==========================================
# 2. Estágio de Servidor Web (Nginx Alpine)
# ==========================================
FROM nginx:alpine
WORKDIR /usr/share/nginx/html

# Remove arquivos padrão do Nginx
RUN rm -rf ./*

# Copia build estático gerado pelo Vite
COPY --from=build /app/dist ./

# Copia configuração customizada do Nginx com suporte a SPA e Proxy
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
