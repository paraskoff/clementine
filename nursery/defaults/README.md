# Data Grid

A reusable, responsive data-grid component for Clementine applications.

## Features
- Sortable columns
- Row selection
- Row deletion with confirmation
- Responsive horizontal scrolling

## Component API

`renderComponent(props)` accepts:
- `columns`: array of `{ key, label }` column definitions
- `rows`: array of records
- `sortCol`: currently sorted column key
- `sortDir`: `asc` or `desc`
- `selectedId`: selected row identifier

## Actions

The consuming app provides handlers for:
- `grid.sort` — sorts by the selected column
- `grid.select` — selects a row
- `grid.remove` — removes a row after confirmation

## Integration

Load the component script and stylesheet through the app manifest. Keep application data and action handlers in the app; the component only renders the props it receives.

Dynamic values are escaped with the built-in `escapeHTML(value)` helper provided by Clementine Nursery. Define your own `escapeHTML(value)` function in the component JavaScript to override the default implementation.
