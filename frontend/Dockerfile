# ============================================
# STAGE 1: Dependencies
# ============================================
FROM node:20-alpine as dependencies

WORKDIR /app

# Copy package files
COPY package.json package-lock.json* ./

# Install dependencies
RUN npm ci

# ============================================
# STAGE 2: Development
# ============================================
FROM node:20-alpine as development

WORKDIR /app

# Copy dependencies
COPY --from=dependencies /app/node_modules ./node_modules
COPY . .

# Expose port
EXPOSE 3000

# Run development server
CMD ["npm", "run", "dev"]

# ============================================
# STAGE 3: Builder
# ============================================
FROM dependencies as builder

WORKDIR /app

# Copy application code
COPY . .

# Build application
RUN npm run build

# ============================================
# STAGE 4: Production
# ============================================
FROM node:20-alpine as production

WORKDIR /app

# Set to production
ENV NODE_ENV=production

# Copy built assets
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nextjs -u 1001 && \
    chown -R nextjs:nodejs /app

USER nextjs

# Expose port
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
    CMD node -e "require('http').get('http://localhost:3000/api/health', (r) => {process.exit(r.statusCode === 200 ? 0 : 1)})"

# Run production server
CMD ["node", "server.js"]
