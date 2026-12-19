# Vendor libraries

Third-party code the site uses, served from this folder so nothing is loaded from outside sites.

| File | Library | Version | Used by | Licence |
|---|---|---|---|---|
| `supabase.min.js` | @supabase/supabase-js (UMD build) | 2.120.1 | every page | MIT (`LICENSE-supabase-js.txt`) |
| `read-excel-file.min.js` | read-excel-file (browser bundle) | 5.8.8 | developer.html (ward import), pharmacy.html (mass invite import) | MIT (`LICENSE-read-excel-file.txt`) |
| `ogl.min.mjs` | OGL (WebGL library), ES module bundled with esbuild: Renderer, Program, Mesh, Triangle only | 1.0.11 | index.html sign-in background (`shared/scene.js`) | Unlicense (`LICENSE-ogl.txt`) |

To update one, replace the file with the same build of a newer version, update this table, and test the pages that use it.
