# bysuhasbangale

My photography, cinematography and travel portfolio.

- Site: https://suhasbangale.github.io/suhas_bangale/
- Admin: https://suhasbangale.github.io/suhas_bangale/admin/

Plain HTML, CSS and JavaScript on GitHub Pages. There is no build step, no database and nothing to pay for.

## Adding photographs, films and journeys

Open the admin page, sign in, make changes and press **Publish**. Each publish is one commit to `main`, and the site updates a minute or two later. Any change can be undone from the commit history.

The first time, the admin page asks for a GitHub access token and links to the page that creates it:

1. Repository access: **Only select repositories**, then `suhas_bangale`.
2. Permissions: **Contents**, set to **Read and write**.

The token works like a password for this repository. It stays in your browser and is sent only to GitHub. Never commit it. If it leaks, delete it at https://github.com/settings/personal-access-tokens.

Photographs are resized in the browser to 2400 px, with a 900 px copy for small screens. That also removes GPS and camera data.

## Structure

| Path | What it is |
| --- | --- |
| `index.html` | The public page |
| `admin/` | The admin page |
| `content/site.json` | All text, photo details, films and journeys |
| `media/` | Images |
| `assets/` | Styles, scripts and fonts |
| `scripts/dev.mjs` | Local preview server |

## Running it locally

```
npm run dev
```

Open http://localhost:4173. The admin page at `/admin/` needs no token here and saves to this folder.

The accent colour is `--neon` (with its glow, `--glow`) at the top of `assets/css/base.css`.

After editing files in `assets/css` or `assets/js`, run `npm run stamp` before committing so visitors get the new version straight away.

## Licence

The code is MIT licensed. The photographs, stills and films are © Suhas Bangale, all rights reserved. The fonts, Archivo, Inter, Geist Mono, Poppins and Whisper, are under the SIL Open Font License.
