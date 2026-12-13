# Design System — FastKho WMS

## Visual Theme
Clean light SaaS operations desk. Cool slate canvas, white cards, royal-blue actions. Color is for status, the selected warehouse, and sales channels — never decoration.

## Color Palette & Roles

Strategy: **Restrained**. Primary `#2563EB` for actions, selection, and focus only.

```css
:root {
  --primary: #2563EB;
  --canvas: #F8FAFC;
  --surface: #FFFFFF;
  --ink: #0F172A;
  --body: #334155;
  --muted: #64748B;
  --border: #E2E8F0;
  --success: #10B981;
  --warning: #F59E0B;
  --danger: #EF4444;
}
```

Body text on `--canvas` / `--surface` uses `--ink` (≥7:1). Primary buttons use white text on `--primary`.

Channel colors stay brand-true: Shopee `#EE4D2D`, TikTok `#111827`, Lazada `#0F146D`, Facebook `#1877F2`, Manual `#64748B`.

## Typography
Plus Jakarta Sans for UI, labels, numbers, and codes. Fixed rem scale, ratio ~1.125. `font-variant-numeric: tabular-nums` on KPI, stock qty, order codes, and numeric table columns. No display fonts in labels.

## Layout
App shell: collapsible white sidebar (248px / 72px) + sticky translucent topbar (page title, warehouse switcher, avatar) + canvas content. Dashboard uses a bento grid. Tables first; modals only for create/edit. Density: readable Ant Design tables with `#F8FAFC` headers.

## Elevation
No nested cards. Surfaces separate by 1px `--border`. Modals sit above a dim overlay; dropdowns portal out of overflow containers.

## Components
Ant Design 5 for Table, Form, Modal, Select, Button. Shared: `FastKhoLogo`, `PageHeader`, `FilterBar`, `StatusTag`, `WarehouseSwitcher`, `EmptyState`. Same button shape and form vocabulary on every screen.

## Motion
150–200ms opacity/background on hover, modal, and switcher. Respect `prefers-reduced-motion`. No page-load choreography.
