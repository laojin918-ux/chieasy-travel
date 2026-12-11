# Chieasy Travel

Static website for Chieasy Travel.

## Project

- `index.html` - main page
- `style.css` - site styling
- `script.js` - interactions, route popups, form steps
- `assets/` - images and brand assets

## Local Preview

Open `index.html` directly in a browser, or run a small local server:

```bash
python3 -m http.server 8080
```

Then open:

```text
http://localhost:8080
```

## Tour and transfer pages

Run `node scripts/build-search-pages.mjs` after editing tour or transfer content. The script generates the localized pages, robots.txt and sitemap.xml from the existing home catalog. Netlify runs the same command at build time.

## Deployment

This is a static site and can be deployed to GitHub Pages, Netlify, Vercel, or any static hosting provider.
