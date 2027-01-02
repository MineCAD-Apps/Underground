# Vendored DXF parser

- Project: https://github.com/gdsestimating/dxf-parser
- Package: `dxf-parser` **1.1.2**, MIT.
- Source tarball: https://registry.npmjs.org/dxf-parser/-/dxf-parser-1.1.2.tgz
- Tarball integrity, verified before use: `sha512-GPTumUvRkounlIazLIyJMmTWt+nlg+ksS0Hdm8jWvejmZKBTz6gvHTam76wRm4PQMma5sgKLThblQyeIJcH79Q==`.
- `vendor/dxf-parser.js` is the unmodified `package/dist/dxf-parser.js` browser bundle.
- Bundle SHA-256: `445dd62529369a4ef32520d8b6232031ea8af01f1029b08b2d876ff6b7807b7b`.
- Parser license: `DXF-PARSER-LICENSE.txt`.
- The bundle includes loglevel, MIT; its notice is preserved in `LOGLEVEL-LICENSE.txt` (upstream: https://github.com/pimterry/loglevel).

MineCAD additions are separate modules: `dxf-geometry.js`, `dxf-worker.js`, and `dxf-imports.js`. They register MESH/HATCH handlers through the parser API, supplement omitted elevation/OCS metadata, and reuse Three.js for triangulation and rendering. The pinned parser version is tested against a DXF written by AutoCAD and synthetic format cases. No CDN or conversion service is used at runtime.
