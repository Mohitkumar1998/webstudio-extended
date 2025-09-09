FROM node:20-bullseye

WORKDIR /app

# Copy entire repo (source, files, pnpm-workspace.yaml, lockfiles, scripts)
COPY . .

# Install npm globals and corepack + pnpm as per postinstall.sh needs
RUN apt-get update && apt-get install -y sudo

# Copy and make the postinstall.sh executable
RUN chmod +x ./postinstall.sh

# Run postinstall.sh (installs dependencies, cleans cache, builds, migrates)
RUN ./postinstall.sh

# Set working directory to builder app
WORKDIR /app/apps/builder

EXPOSE 3000

CMD ["pnpm", "start"]
