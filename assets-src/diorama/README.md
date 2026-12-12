# 3D cabin diorama

`diorama.js` is the source of the 3D scene (three.js, procedural, no external models).
`static/js/diorama.js` is the bundled build that the site actually loads (the CSP allows no inline scripts or CDNs).

Rebuild:

    npm init -y && npm i three esbuild
    npx esbuild assets-src/diorama/diorama.js --bundle --minify --format=iife --target=es2019 --outfile=static/js/diorama.js
