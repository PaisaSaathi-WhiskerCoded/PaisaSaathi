FROM node:20-slim

WORKDIR /app

# ffmpeg converts WhatsApp voice notes (OGG/Opus) to WAV for speech-to-text, and spoken replies back
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*

# Install dependencies first so Docker can cache this layer
COPY package*.json ./
RUN npm ci --omit=dev

COPY . .

ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000

CMD ["node", "server.js"]
