# Lynx & Co. Lead Finder

A static small-business prospecting dashboard using a monthly Philadelphia-area / Pennsylvania / New Jersey snapshot of Overture Maps Places. Search clicks do not call Google Places, Nominatim, or Overpass.

## How search works

- GitHub Actions downloads Pennsylvania and New Jersey Overture Places records monthly.
- A build script normalizes the records and splits them into compressed geographic tiles.
- Cloudflare Pages serves those tiles as static assets. The browser loads only the tiles needed for the selected state and city/ZIP, then searches locally.
- Listings without a recorded website are prioritized. Results and CSV export stay in browser memory for the current session.

## First regional index build

A refresh starts automatically when the workflow or snapshot builder changes. You can also run it manually:

1. Open the repository's **Actions** tab.
2. Select **Refresh Pennsylvania and New Jersey Overture index**.
3. Click **Run workflow** on the `main` branch.
4. Wait for the download, normalization, and commit steps to complete.
5. The new commit triggers a Cloudflare Pages deployment. Once successful, refresh the website.

The workflow also runs monthly. No Google API key, paid API, or public map-search endpoint is required.

## Cloudflare Pages settings

- Project type: **Pages**, connected to this GitHub repository
- Production branch: `main`
- Framework preset: `None`
- Build command: `exit 0`
- Build output directory: `public`
- Root directory: repository root (default)

Do not use `npx wrangler deploy`; that is a Workers deployment command. This is a Git-connected Cloudflare Pages project.

## Coverage

Currently indexed states:
- Pennsylvania
- New Jersey

The regional bounding boxes are approximate and used to select source records. The builder streams the GeoJSON rather than loading all of each state into memory. If an Overture address explicitly identifies the other indexed state, that record is excluded from the current state input. A small number of records without state-level address metadata may still fall near state borders; verify each prospect before outreach.

The code stores records in state-specific, 0.125-degree geographic tiles. Any tile above 20 MiB compressed is subdivided before publishing, keeping each Pages asset below the 25 MiB file-size limit. This layout is designed to extend to additional states without building one huge download.

To add another state, add its bounding box and aliases in `scripts/build_overture_snapshot.py`, add a corresponding `overturemaps download --bbox=...` step in `.github/workflows/refresh-overture.yml`, and add its two-letter code/name in the browser's state resolver in `public/index.html`.

## Data quality and limitations

- This is a monthly snapshot, not a live business directory.
- A missing website or phone means the source snapshot has no value recorded for that field. It does not prove the business lacks a website or phone.
- Overture documents known data-quality issues including duplicates, junk records, and incomplete attributes. The builder removes exact duplicates by name/address/category, but cannot independently verify a business.
- The confidence score is a relative source-quality signal, not a calibrated probability.
- Verify every prospect's identity, location, website, and contact details before outreach.

## Attribution and licensing

The Overture Places theme does not contain OpenStreetMap data. Overture lists source-specific licenses including CDLA-Permissive-2.0, Apache-2.0 (Foursquare), and CC0. This project includes the CDLA-Permissive-2.0 and Apache-2.0 license texts, the Foursquare NOTICE, and a summary of source/modification details:

- `public/OVERTURE-NOTICE.txt`
- `public/data/CDLA-Permissive-2.0.txt`
- `public/data/Apache-2.0.txt`
- `public/data/NOTICE.txt`

Review those notices and Overture's current attribution/licensing documentation before redistributing the snapshot or building a commercial product on it.

## Design brief and website generator

Use **Build demo** on a prospect row to automatically create an editable brief, research the official website when the listing has a website URL, and generate a standalone responsive HTML concept. **Rebuild demo** repeats the process with a different page composition and art direction. The same actions are available from saved CRM records.

- **Research official website** checks the supplied business domain and up to four same-domain pages whose paths or link labels suggest services, pricing, menus, repairs, or bookings. It reads public HTML and JSON-LD structured data; it does not log in, submit forms, or access private pages.
- Research results include source links for service names, published prices, and contact links found in the source markup. Visible price text is identified as information published on the website, not a guarantee that the amount is still current. Review the source and confirm pricing with the business before publishing.
- If the listing has no website URL, a website blocks automated access, or no structured details can be extracted, the app still generates a conservative industry-based concept. It does not invent customer reviews, business history, exact prices, or contact details.
- You can add an official website URL manually in the design brief, then select **Research official website**. Services and source-linked prices are added to the generated site when research finds them.
- The generated site uses separate industry architectures—not just palette swaps. Automotive concepts emphasize vehicle repair, maintenance and vehicle-type pathways; food businesses use menu-led layouts, dining imagery and location/directions pages; beauty businesses use editorial service cards and appointment enquiry pages; home-service businesses use quote-focused service lists and service-area pages; fitness businesses use program and coaching layouts; general businesses use a flexible editorial structure. Four visual compositions can also rotate when you rebuild, within each industry's own design system.
- Each industry uses its own typography, hero treatment, section hierarchy, card style and responsive rules. Researched service details and source-linked pricing are included when available; missing information remains clearly marked for confirmation.
- Use **Preview website** to inspect the generated page and **Download website HTML** to save it as a separate client-facing file. The client-facing HTML contains the business’s branding/content, not the Lead Finder interface.
- Website generation runs in the browser and does not require a paid AI generation API. Website research runs through the Pages Function at `functions/api/research.js`; it fetches public same-domain pages only.
- Generated websites and briefs are stored in the current browser's localStorage under `lynxDesignBriefs_v1`; they are not synced across devices or browsers. Download completed HTML and keep backups.
- Industry imagery uses illustrative remote stock photography. Replace it with the business’s own approved photos before launch. This is an automated first-draft workflow, not a fully autonomous publishing pipeline: it does not connect domains, deploy client sites, or create live booking/payment systems.

## Website Opportunity Scanner and CRM

The dashboard includes an optional website audit action for businesses with a recorded website. The Pages Function at `functions/api/audit.js` requests mobile Lighthouse results from Google PageSpeed Insights and public capture history from the Internet Archive CDX service. Partial results are shown if one provider is unavailable. No website forms are submitted and no login-protected pages are accessed.

The audit displays performance, accessibility, SEO, viewport configuration, and available archive history. Its opportunity signal score is a screening aid only: it is not proof that a business is unhappy with its provider or that the website is commercially unsuccessful. Manually inspect the site and verify each observation before outreach.

A browser-local CRM lets you save prospects, update pipeline status, add notes, set follow-up dates, remove records, and export the saved pipeline to CSV. CRM data is stored in the current browser's localStorage; it is not synchronized across devices or users. Export backups regularly.

### Official website research endpoint

- `GET /api/research?url=https%3A%2F%2Fexample.com`
- Reads the homepage and up to four relevant same-origin pages, with short request timeouts.
- Extracts service/product/menu structured data, visible service headings/list items, price text, and `mailto:` / `tel:` links where available.
- Returns the source URL for extracted items. Research is a source-finding aid, not a guarantee that a price is still active or that a business offers a service today.
- Sites that require JavaScript rendering, block automated requests, or publish details only in images may return incomplete results. Confirm details before publishing.

### Audit endpoint

- `GET /api/audit?url=https%3A%2F%2Fexample.com`
- Uses Google PageSpeed Insights and Internet Archive CDX.
- External services may rate-limit requests; retry later if an audit is partially unavailable.
- Only public HTTP/HTTPS domain names are accepted; direct IP addresses and local hostnames are rejected.
