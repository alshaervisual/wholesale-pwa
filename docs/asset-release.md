# Publishing a Mikyal web release

GitHub Pages serves the repository directly. Edit the normal source files in `js/`, `css/`, `fonts/`, `index.html`, or `sw.js`. Before any release, run these commands from the repository root:

```sh
python3 scripts/package-release.py
python3 scripts/package-release.py --check
node --check sw.js
python3 tests/mikyal-install-upgrade-browser.py
python3 tests/mikyal-release-assets-browser.py
```

The browser tests use Chromium and only local fixture data. The second test needs the historical commit `4caa511` in the local checkout. Commit `index.html`, `sw.js`, and the new `releases/<id>/` directory together with the source changes, then deploy through the existing approved Pages process. Do not edit the generated directory by hand or skip generation. Release files with a different ID must not overwrite one another. Keep previous release directories during normal publishes so open clients can still fetch their earlier modules. Removing old release directories is separate maintenance.

Online navigation stays at the original URL and origin. Its HTML loads JS, CSS, and fonts from a new release directory. Relative imports within that directory stay with the same release, even if a legacy service worker is still controlling the tab and serving its old unversioned files from cache. Existing shortcuts, login, IndexedDB, outbox, and API URLs stay on the same origin and paths. The manifest and browser install scope are unchanged. The app does not auto-refresh while someone is working.

The new worker precaches the matching offline HTML and required files as one package. If a required file is unavailable, it drops only its failed new cache and leaves the current worker active. Once the new worker activates, it drops old known Mikyal response caches. This does not delete IndexedDB. Application settings and backend requests are not precached. Offline clients see the release they last cached until they can connect again. After publishing, confirm the deployed HTML points to the expected release directory, and that the versioned files and service worker are served before asking anyone to verify the update on their own device.
