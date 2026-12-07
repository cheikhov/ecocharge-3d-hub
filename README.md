# ECOCHARGE — Smart Solar Mobility Hub (3D Digital Twin)

Interactive 3D architectural product showcase and functional digital twin for **ECOCHARGE**, a solar-powered urban mobility and multi-device charging hub.

## Features
- **3D Architectural Digital Twin**: Sloped monocrystalline solar canopy, central OLED kiosk with QR/NFC & 220V/USB hardware, secured E-Bike & E-Scooter bays with automated locking jaws, openable 6-slot Power Bank locker + internal teardown inspector, and Eco Totem.
- **Interactive Simulations**:
  - Live solar irradiance & dynamic studio/urban plaza lighting (`0% Night` to `100% Peak Sun`)
  - 4-step vehicle workflow (`Détection → Verrouillage → Recharge → Accès Autorisé via NFC/QR`)
  - **Fail-Secure** power outage test & anti-tamper alarm simulation
  - Power Bank rental/return timer & internal 21700 Li-Ion + USB-C PD PCB inspection
  - 4 live 3D human commuter scenarios (`Vélo`, `Trottinette`, `Téléphone USB-C`, `Ordinateur 220V`)
  - Interactive Business Model & ROI Calculator (FR / EN)
- **Apple visionOS Glassmorphic UI**: Bilingual **FR / EN** interface with Exploded View, X-Ray internal electronics view, Guided Tour, and macOS-style camera presets.

## Tech Stack
- Vite + React 18 + TypeScript
- Three.js (`@react-three/fiber`, `@react-three/drei`, `@react-three/postprocessing` with N8AO, Bloom & Vignette)
- GSAP camera arc choreography & mechanical door/eject timelines
- Custom GLSL shaders & Sobel multi-channel PBR textures
- Tailwind CSS

## Local Development
```bash
npm install
npm run dev
```
