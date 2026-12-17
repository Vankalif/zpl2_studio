FROM nginx:stable-alpine

COPY index.html style.css app.js engine.js /usr/share/nginx/html/
COPY vendor/editor.bundle.js vendor/bwip-js-min.js vendor/THIRD-PARTY-LICENSES.txt /usr/share/nginx/html/vendor/
