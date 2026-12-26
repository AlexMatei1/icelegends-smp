<div align="center">

# ❄️ IceLegends SMP RPG (v3)

**Server Minecraft SMP RPG · Unified Backend API (TypeScript) · Web Panel (React) · iPhone App (Flutter iOS)**

[![PaperMC](https://img.shields.io/badge/PaperMC-26.1.2-62b447?style=for-the-badge&logo=minecraft&logoColor=white)](https://papermc.io)
[![iPhone](https://img.shields.io/badge/iPhone-iOS_15+_Flutter-000000?style=for-the-badge&logo=apple&logoColor=white)](https://flutter.dev)
[![React](https://img.shields.io/badge/Web_Panel-React_+_Tailwind-38BDF8?style=for-the-badge&logo=react&logoColor=white)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/API-Node.js_TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://typescriptlang.org)

</div>

---

## 📁 Structura Proiectului (v3 — Reconstruit de la Zero)

```
icelegends SMP/
├── api/             Backend modular TypeScript + Express + WebSocket Hub + SQLite WAL
├── web/             Web Panel React + Vite + Tailwind (Ice Aurora UI)
├── app/             Aplicație iPhone (Flutter iOS-first, Xcode 27.3)
├── skripts/rpg/     Motor RPG original (5 Elemente, Seif /claim, Vânători/Bosses, Arhonte)
├── skripts/smp/     Scripturi SMP clasice (economie, claims, hub, parkour, warps)
├── docker-compose.yml  Stack complet Docker (PaperMC, MariaDB, API+Web v3, playit.gg, Cloudflare)
└── .env.example     Template variabile de mediu
```

## 🚀 Pornire Rapidă Locală (Dezvoltare)

### 1. Backend API (`http://localhost:3000`)
```bash
cd api
npm install
npm run dev      # pornește API + WS pe :3000
npm test         # rulează testele automate
```

### 2. Web Panel (`http://localhost:5173`)
```bash
cd web
npm install
npm run dev      # proxy automat către :3000
```

### 3. Aplicația iPhone (Xcode / Simulator)
```bash
cd app
flutter pub get
flutter test
flutter run -d ios --dart-define=API_BASE_URL=http://localhost:3000
# sau deschide direct în Xcode:
open ios/Runner.xcworkspace
```

### 4. Server Minecraft + Stack Complet (Docker)
```bash
cp .env.example .env && chmod 600 .env
docker compose up -d --build
cp skripts/rpg/*.sk data/plugins/Skript/scripts/
```
