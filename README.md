# KKBhati07.github.io

Personal portfolio website built with HTML, CSS, and vanilla JavaScript.  
The site highlights backend-heavy full-stack projects, experience, engineering notes, technical stack, and contact details.

## Live Site

https://KKBhati07.github.io

## Tech Stack

- HTML5
- CSS3
- Vanilla JavaScript
- Three.js (vendored) for the 3D scenes
- GitHub Pages (deployment)

## Structure

```
index.html                 Home: hero, work, experience, notes, about, skills, contact
projects/                  Case studies: MarketMate, Switchboard, Auto Planner, Alphabet Music API
notes/                     Engineering notes
assets/css/style.css       Site styles
assets/css/scenes.css      3D scene styles
assets/js/script.js        Navigation, scroll progress, reveal, image lightbox
assets/js/scenes/          3D scenes (system map, call flow, route planner)
assets/vendor/three/       Vendored Three.js
assets/images/             Project screenshots and social preview image
assets/resume/             Resume PDF
```

## Features

- Dark theme with a scroll progress bar and active-section navigation
- Project cards linking to separate case study pages, with an image lightbox
- 3D MarketMate system map (home and case study), Switchboard call flow and route planner scenes, with static SVG fallbacks
- Keyboard support, reduced-motion support, and content that stays readable without JavaScript

## Projects Overview

### Intelligent Auto Planner

Backend scheduling platform designed for automated resource allocation.

- Version 1: Greedy heuristic-based scheduling engine
- Version 2: Timefold-based Vehicle Routing Problem (VRP) optimization
- Stack: Spring Boot, PostgreSQL, Docker, GitHub Actions

### MarketMate

Production-grade classifieds platform (OLX-style) with distributed architecture, deployed on custom subdomains.

- **Architecture:** Spring Boot REST API (api, separate repository), Angular SSR main app (app), admin panel (admin), NestJS chat service
- **Frontend:** Nx monorepo with the main app, the admin panel, and a shared library
- **Infra:** Custom domains & SSL, CORS/CSP, JWT httpOnly cookies, PostgreSQL, Redis, AWS S3
- **Deployment:** Backend & SSR on Render; Docker Compose; Prometheus & Grafana
- **Stack:** Angular, Spring Boot, NestJS, Nx, PostgreSQL, Redis, Docker, Render, Netlify
- **Live:** https://app.marketmatecloud.in

### Alphabet Music API

Music management backend with Android client integration.

- Node.js + Express backend
- MongoDB
- JWT authentication
- Android app consumes API and persists data

### Switchboard

An AI assistant that answers and screens forwarded phone calls and shows a live transcript. Personal project, live at [app.ivatiai.live](https://app.ivatiai.live/), in a private repository.

- Python LiveKit voice agent, Django REST Framework API, PostgreSQL
- React web app and React Native (Expo) mobile app with shared TypeScript packages
- Runs on AWS (EC2 with Docker Compose, S3 and CloudFront), defined in Terraform

## Run Locally

Open `index.html` directly in a browser, or run a local static server:

```bash
python -m http.server 8000
```

Then visit `http://localhost:8000`. The 3D scenes are ES modules, so they only run over HTTP; opened as a file, the pages show the SVG fallbacks.

## Deployment

This repository is deployed using GitHub Pages.  
Any updates pushed to the published branch are reflected on the live site.
