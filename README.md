# Rypil Model

An interactive financial projection tool for modeling Rypil's market penetration, consumer activation, and revenue growth across multiple markets. Built as a single-page React application with real-time parameter adjustments and 12-month forecasting.

## Overview

Rypil Model simulates a platform economy where businesses and non-profits (NFPs) onboard through chamber-of-commerce partnerships and organic growth. Consumers activate via NFP supporter pools, and revenue is generated through a transaction fee on routed local spending.

The model tracks month-over-month:
- **Business & NFP onboarding** — chamber vs. non-chamber acquisition with configurable MoM growth rates
- **Consumer activation** — supporter pool conversion with churn and organic growth
- **Transaction routing** — local SMB spend routed through the platform, adjusted for seasonality
- **Revenue projection** — gross volume, MRR, ARR, and cumulative revenue

## Features

- Multi-market support with preset data for Arlington Heights, Palatine, Rolling Meadows, Schaumburg, and Mount Prospect
- Fully adjustable model parameters (population, capture rates, churn, fees, seasonality, etc.)
- Real-time 12-month financial projections
- Summary metric cards, detailed data tables, and progress bars
- Transaction health monitoring per consumer

## Tech Stack

| Layer       | Technology              |
|-------------|-------------------------|
| Framework   | React 19                |
| Build Tool  | Vite 8                  |
| Styling     | Tailwind CSS 4          |
| Linting     | ESLint 9                |
| Language    | JavaScript (JSX)        |

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) (v18 or higher recommended)
- npm (comes with Node.js)

### Installation

```bash
git clone https://github.com/Dhruvachaitanya13/rypil-model.git
cd rypil-model
npm install
```

### Run Locally

```bash
npm run dev
```

The app will be available at `http://localhost:5173`.

### Build for Production

```bash
npm run build
```

The optimized output will be in the `dist/` directory.

### Preview Production Build

```bash
npm run preview
```

## Project Structure

```
rypil-model/
├── public/             # Static assets (favicon, icons)
├── src/
│   ├── assets/         # Images (hero, logos)
│   ├── App.jsx         # Core application — model logic, UI components, and dashboard
│   ├── App.css         # Component-level styles
│   ├── index.css       # Global styles and Tailwind imports
│   └── main.jsx        # React entry point
├── index.html          # HTML shell
├── vite.config.js      # Vite + Tailwind plugin configuration
├── package.json        # Dependencies and scripts
└── eslint.config.js    # Linting rules
```

## License

This project is proprietary. All rights reserved.
