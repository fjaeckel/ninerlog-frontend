# NinerLog Frontend

Mobile-first Progressive Web App for [NinerLog](https://ninerlog.com) — a free, open-source, EASA/FAA compliant digital pilot logbook.

## Tech Stack

- **React** / **TypeScript** / **Vite**
- **Tailwind CSS** (mobile-first, dark mode)
- **React Router** (lazy-loaded routes)
- **TanStack React Query** (server state) / **Zustand** (client state)
- **React Hook Form** + **Zod** (form validation)
- **Recharts** (charts & statistics)
- **Leaflet** + **react-leaflet** (route maps)
- **openapi-fetch** (type-safe API client, auto-generated)
- **VitePWA** (installable, offline-capable)

### Dev & Testing

- **Vitest** + **React Testing Library** (unit tests)
- **Playwright** (E2E tests)
- **MSW** (API mocking)
- **ESLint** / **Prettier** / **Husky** + **lint-staged**

## Prerequisites

- Node.js
- npm

## Quick Start

```bash
npm install
npm run generate:api      # Generate typed API client from OpenAPI spec
npm run dev               # Start dev server at http://localhost:5173
```

## Scripts

| Script | Description |
|---|---|
| `npm run dev` | Vite dev server (port 5173, proxies `/api` → `localhost:3000`) |
| `npm run build` | Type-check + production build |
| `npm run preview` | Preview production build locally |
| `npm test` | Run unit tests (Vitest) |
| `npm run test:e2e` | Run E2E tests (Playwright) |
| `npm run lint` / `lint:fix` | ESLint |
| `npm run format` | Prettier |
| `npm run type-check` | TypeScript `--noEmit` |
| `npm run generate:api` | Generate API client from OpenAPI spec |

## Project Structure

```
src/
├── api/                  # Generated API client & types (do not edit)
├── components/
│   ├── layout/           # App shell (sidebar, header, bottom nav)
│   ├── ui/               # Reusable primitives (PageWrapper, EmptyState, etc.)
│   ├── aircraft/         # Aircraft forms
│   ├── credentials/      # Credential forms
│   ├── currency/         # Currency cards
│   ├── flights/          # Flight cards & forms
│   └── licenses/         # License cards, forms, switcher
├── hooks/                # Custom hooks (useFlights, useCurrency, etc.)
├── lib/                  # Utilities (config, classnames, API helpers)
├── pages/                # Route page components
│   ├── auth/             # Login, Register, Reset Password
│   ├── flights/          # Flights list, Flight detail
│   ├── aircraft/         # Aircraft management
│   ├── credentials/      # Credentials management
│   ├── currency/         # Currency/recency status
│   ├── export/           # PDF logbook export
│   ├── import/           # CSV flight import
│   ├── licenses/         # License management
│   ├── maps/             # Route map
│   └── reports/          # Statistics & charts
├── stores/               # Zustand stores (auth, license, theme)
├── test/                 # Test setup
├── types/                # Shared TypeScript types
└── __tests__/            # Unit & E2E tests
```

## Pages & Routes

| Route | Page | Auth |
|---|---|---|
| `/login` | Login | Public |
| `/register` | Register | Public |
| `/reset-password` | Password Reset | Public |
| `/dashboard` | Dashboard | Protected |
| `/flights` | Flight Log | Protected |
| `/flights/:flightId` | Flight Detail | Protected |
| `/aircraft` | Aircraft | Protected |
| `/currency` | Currency Status | Protected |
| `/licenses` | Licenses | Protected |
| `/credentials` | Credentials | Protected |
| `/reports` | Reports & Charts | Protected |
| `/map` | Route Map | Protected |
| `/import` | CSV Import | Protected |
| `/your-data` | What is stored, where, how long, and how to keep a copy | Protected |
| `/legal/:documentType` | The operator's terms or privacy policy, with versions and changes | Public |

## Docker

```bash
# Development (hot-reload)
docker compose -f docker-compose.dev.yml up frontend

# Production build
docker build -t ninerlog-frontend .
```

## Documentation

- [Developer Guide](docs/DEVELOPER_GUIDE.md) — In-depth architecture, styling system, and how to add new pages, hooks, forms, and components
- [Testing Guide](docs/TESTING.md) — Unit (Vitest) and E2E (Playwright) testing
- [Internationalization Guide](docs/I18N_DEVELOPER_GUIDE.md) — Adding translatable strings
- [Translation Guide](docs/TRANSLATION_GUIDE.md) — Contributing translations (currently EN + DE)
- [Implementation Notes](IMPLEMENTATION.md) — Feature summary and architecture decisions
- [API Specification](https://github.com/fjaeckel/ninerlog-api/blob/main/api-spec/openapi.yaml) — OpenAPI 3.1 spec (source of truth)

## Running NinerLog

To run your own NinerLog instance, see [ninerlog](https://github.com/fjaeckel/ninerlog) for a ready-to-use Docker Compose setup with pre-built images.

## Related Repositories

| Repository | Description |
|---|---|
| [ninerlog-api](https://github.com/fjaeckel/ninerlog-api) | Go backend REST API (includes OpenAPI spec) |
| [ninerlog](https://github.com/fjaeckel/ninerlog) | Self-hosted deployment (Docker Compose) |
| [ninerlog-website](https://github.com/fjaeckel/ninerlog-website) | Marketing website |

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for development guidelines.

## Security

To report a vulnerability, see [SECURITY.md](SECURITY.md).

## Flight time sources: Block, Hobbs and Entered

With a backend that supports [feature #483](https://github.com/fjaeckel/ninerlog-frontend/issues/483),
choose **Default Flight Time Tracking Method** in Profile & Settings beside Time Display:
Block Time, Hobbs Time or Entered flight time. New flights use the default, and the flight
form can change the method for one flight. Changing the default leaves existing flights unchanged.

- **Block Time** calculates the total from off-block and on-block clock times, as before.
- **Hobbs Time** takes Hobbs Start and End in meter hours with at most one decimal place, using
  a dot or comma. For example, 1523.4 to 1524.7 records 1.3 hours (78 minutes). Optional clock
  times do not replace that total.
- **Entered flight time** records a total without clock or meter readings, for paper-logbook entry.
  A Block or Hobbs flight can also override its calculated total with an entered one.

A Hobbs difference or entered total is at most 24 hours.

The entered total and the PIC and dual received credits follow the Time Display preference.
With **Entered flight time**, night and cross-country time also follow this preference.
Decimal display accepts hours with a dot or comma, so 1.5 is saved as 90 minutes and .4 as
24 minutes. Hours-and-minutes display takes whole minutes. Other durations such as IFR,
simulated instrument and PICUS time stay in whole minutes.

PIC and dual received are independent credits. A blank field is calculated from the crew, an
explicit zero stays zero, and Reset to auto restores calculation. Each credit fits within the
total, and the two together fit within it unless the flight is declared PIC while receiving
instruction ("I was PIC", offered to FAA licence holders with an instructor on board or an
entered dual received credit, and on flights already logged that way). For example, 1.5 flight with 1.1 PIC and .4 dual
received is accepted; 1.1 PIC with 1.5 dual received needs that declaration. Simulator sessions
remain separate from flight totals.

Standard CSV and JSON backups retain the method, the original readings and the entered values.
EASA/FAA CSV and PDF layouts continue to use the recorded total. Live Quick Log remains based on
its block events. The frontend and companion API change must be deployed together; regenerate
the client from the companion API specification during development.

The entry pattern follows LogTen's documented [manual totals](https://support.logten.com/en/articles/11641691-calculating-total-time-with-logten)
and [per-field auto-fill](https://support.logten.com/en/articles/11604664-save-time-with-auto-fill-times-ios).
Independent credit is bounded by flight duration; existing strict logbook policies still apply.

Pilot credits appear under **Pilot time** beside the crew details for every flight-time method.
Actual and simulated instrument durations stay together under **Instrument / IFR**, which opens
automatically when editing a record with instrument data.
