# Sleep Maxxing

A zero-backend sleep-cycle and caffeine-metabolism calculator, plus a shareable lock-screen wallpaper generator.

**Live site:** GitHub Pages (see the repository's Environments / Pages settings once the first deployment finishes).

## What it does

- Works backward from your wake-up time in **90-minute sleep cycles**, adding **15 minutes** to fall asleep.
- Shows **6-cycle**, **5-cycle**, and **4-cycle** windows, with the 5-cycle window highlighted as the default recommendation.
- Models caffeine with a **5-hour half-life** and calculates how much is still in your system at each bedtime.
- Warns when estimated caffeine at lights-out is above **50 mg**, and calculates the latest caffeine cutoff for a clean night.
- Has a **Sleep now** mode that works forward from the current time.
- Generates a **1170 × 2532 PNG lock-screen wallpaper** with the plan, cycle windows, and caffeine cutoff. Download, share, or copy a ready-made caption.
- Includes a 585-word English FAQ with `FAQPage` structured data for SEO.

No frameworks, no build step, no server, no tracking.

## Run locally

From this folder:

```bash
python -m http.server 4173 --bind 127.0.0.1
```

Open <http://127.0.0.1:4173/>.

Any static file server works. The site is plain HTML, CSS, and JavaScript.

## Files

```text
index.html   Markup, SEO metadata, structured data, FAQ
styles.css   Dark-mode responsive design
app.js       Sleep-cycle math, caffeine model, interactions, Canvas export
```

## Notes on the model

- A full sleep cycle is **~90 minutes** on average; individual cycles vary.
- **15 minutes** is an average sleep latency, not a fixed rule.
- Caffeine half-life is **~5 hours** on average, but ranges roughly 3–7 hours depending on genetics, liver function, pregnancy, medications, and smoking.
- **50 mg** is a practical warning threshold, not a clinical cutoff.

This is an educational wellness tool, not medical advice.

## Deploy

The repository is ready for GitHub Pages, Netlify, Cloudflare Pages, or Vercel. Because all paths are relative, it also works from a repository subpath such as `https://<user>.github.io/sleepmaxxing/`.
