# Website Update Notes — December 2026

What changed on **drpcps.in** on 2 December 2026, how each part works, and what still needs attention.

The site is a React (Vite) front end and an Express API in `server/`, deployed on Vercel from the `main` branch on GitHub, with data in MongoDB Atlas. Every push to `main` redeploys the live site automatically.

---

## 1. Admissions moved to session 2027-28

**What changed:** every "Admissions open" message now says **2027-28**:

- the home page banner and call-to-action box
- the red "Admissions Open" pill in the top bar
- the Admissions page heading and register button
- the About page
- the enquiry popup in the side dock
- the chatbot's admission answers and quick-reply buttons
- the default notice in the scrolling ticker

**Left on 2026-27 on purpose:** items describing the *current* school year. These are the academic calendar and planner, the exam calendar link, and the syllabus and parent handbook downloads. Change them when the 2027-28 calendar is ready.

**Where:** `Home.jsx`, `Navigation.jsx`, `Admissions.jsx`, `About.jsx`, `FloatingSideDock.jsx`, `Chatbot.jsx`, `NoticeBoard.jsx` (all in `src/components/`).

## 2. Pre-Nursery removed

**What changed:** the school now admits from **Nursery**:

- "Pre-Nursery to Class X" became "Nursery to Class X" everywhere, including the browser tab title and Google description in `index.html`.
- The Pre-Nursery row (2.5+ to 3 years) was removed from the age criteria table on the Admissions page.
- Pre-Nursery was removed from both enquiry forms' class dropdowns.
- The home page "Foundational Stage" badge reads "NURSERY TO KG".
- The chatbot's class list starts at Nursery.

**Not changed:** the "Pre-Primary Wing" heading and "Pre-Primary Syllabus" download. "Pre-primary" means Nursery and K.G., not Pre-Nursery.

## 3. Notices now keep their formatting

**The problem:** a notice typed in the admin panel was stored correctly with all its line breaks. The notice page printed it as one long paragraph, because web pages ignore plain line breaks unless told otherwise.

**The fix:** `src/components/Notices.jsx` now reads the notice text line by line and builds proper formatting from it. Styles were added in `style.css` under `.ios-content`.

| What you type in the admin panel | How it shows on the website |
|---|---|
| A blank line | Starts a new paragraph |
| A single line break | Kept as a line break |
| A short line starting with an emoji, e.g. `⚠️ LIMITED SEATS AVAILABLE!` | Bold sub-heading |
| A short line in ALL CAPITALS | Bold sub-heading |
| Lines starting with `1.` `2.` `3.` | Numbered list |
| Lines starting with `-` or `•` | Bullet list |

Old notices benefit too; nothing needs re-uploading.

## 4. Admin can add and delete gallery photos

**How to use it:**

1. Log in at drpcps.in/login and open the **Gallery Photos** tab.
2. Pick an album, or choose **Create a new album…** and type a name.
3. Type a caption and select one or more photos. With several photos, each gets the caption plus a number: (1), (2), …
4. Press **Upload to Gallery**. The photos appear on the Gallery page straight away, newest first.
5. Uploaded photos are listed below the form, each with a **Delete** button.

**How it works:**

- **Storage is MongoDB, not files.** Vercel wipes any file saved on its servers, so saved photos would vanish within minutes. Each photo is stored in a new `galleryphotos` collection (`server/models/GalleryPhoto.js`). No extra service or account is needed.
- **Photos are shrunk before upload.** Phone photos are often 5–10 MB, and Vercel refuses uploads over 4.5 MB. The admin page resizes each photo in the browser to at most 1600px on its longest side, saved as JPEG (a few hundred KB) and still sharp on screen.
- **Server endpoints (`server/index.js`):**
  - `GET /api/gallery` lists the uploaded photos.
  - `GET /api/gallery/:id/image` serves one image. Browsers are told to cache it permanently, so repeat visits are fast.
  - `POST /api/gallery` uploads a photo. Admin only.
  - `DELETE /api/gallery/:id` deletes a photo. Admin only.
- **The Gallery page** (`Gallery.jsx`) loads uploaded photos and shows them with the built-in ones. New albums appear automatically.

**Limits:**

- **Built-in photos:** the 140 original photos are part of the website's code (`src/data/galleryData.js` and `public/assets/gallery/`). They cannot be deleted from the admin panel.
- **Space:** MongoDB's free plan has 512 MB in total. That is roughly 1,000–1,500 uploaded photos, shared with notices and results.
- **iPhone HEIC photos:** export them as JPG before uploading. The page shows a message if one is chosen.

## 5. Admin can delete notices

**How to use it:** open the **Post Notice** tab and scroll to **Posted Notices**. Press **Delete** on a notice and confirm. It disappears from the notice page and the ticker immediately.

**How it works:** a new `DELETE /api/notices/:id` endpoint, admin only. **Posting** a notice now also requires the admin login. Before this, anyone who knew the address could post a notice without logging in.

---

## How "admin only" works

1. Logging in at `/login` sends the username and password to `POST /api/login`.
2. When they match, the server returns a **token**, which the browser saves.
3. The admin panel sends that token with every upload, post and delete.
4. The server rejects any request without the right token.

The token comes from the `ADMIN_TOKEN` environment variable. If that is not set, it falls back to a fixed default that is visible in the code on GitHub.

## How the changes were tested

- Every change was checked with a production build (`npm run build`).
- Gallery and notice features were tested against a **throwaway local database**, so no test data touched the live site:
  - A headless browser logged in to the admin panel.
  - It uploaded photos into a new album, posted notices, and checked they appeared on the public pages.
  - It deleted them again and checked they disappeared.
  - Requests without the login token were confirmed to be refused.
- After each deploy, the live site was checked to confirm the new version was running.

## Commits

| Commit | What |
|---|---|
| `97b7043` | Admissions 2027-28 and Pre-Nursery removal |
| `df64c43` | Notice formatting |
| `e5295d3` | Gallery photo upload and delete |
| `4fea893` | Notice delete; login required to post notices |

---

## ⚠️ Still to do

1. **Set `ADMIN_TOKEN` in Vercel (important).**
   - Go to Vercel → project → Settings → Environment Variables and add `ADMIN_TOKEN` with a long random value (30+ characters).
   - Redeploy.
   - Until this is done, anyone who reads the code on GitHub could upload or delete photos and notices.
   - Admins will need to log in again once it is set.
2. **Move passwords out of the code.**
   - The admin password (`server/index.js`) and the MongoDB connection string (`server/db.js`) are written in the code.
   - If the GitHub repo is public, change both passwords and keep the new ones only in Vercel environment variables (`MONGODB_URI`, plus a new one for the admin password).
3. **Notice PDF attachments will not last on the live site.**
   - PDFs attached to notices are saved to Vercel's temporary disk, which is wiped, so the "View PDF" link will break.
   - Fix: store PDFs in MongoDB the same way gallery photos are stored.
4. **Update the remaining 2026-27 items** (calendar, syllabus, handbook) when the new academic year's documents are ready.
5. **Node version:** `package.json` was set to Node `26.x` in a separate commit. The site deploys fine with it today. If Vercel ever reports an unsupported Node version, set it back to `20.x` or `22.x`.
