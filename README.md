# Starish Apps

One installable menu that opens the existing Starish apps from their own links. It holds no app code or data, except the HR Portal in `hr/`.

- To add an app, add one line to `GROUPS` in `index.html`.
- Keep the manifest `id` as `/Starish-Apps/`. An id of `./` means the site root, and Chrome then confuses this app with other apps on the same site.
- The manifest `scope` is only `index.html`. With the whole folder as scope, Chrome does not offer to install the HR Portal on a device that already has this menu installed.
- There is no service worker on purpose, so this app cannot affect the others.
- `hr/` is the HR Portal. Its data is in Supabase (tables `hr_*`, created by `hr/schema.sql`) and opens only with a PIN.
