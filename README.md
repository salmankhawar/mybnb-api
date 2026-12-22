# MyBnB API

Express and MongoDB back end for [MyBnB](https://github.com/salmankhawar/mybnb-react). Live at https://mybnb-api-pspg.onrender.com

Endpoints: `GET/POST /houses`, `GET/PATCH/DELETE /houses/:id`, `GET/POST /bookings`, `GET/POST /reviews`, `GET/PATCH /profile`, `POST /signup`, `POST /login`, `GET /logout`.

On startup `seed.js` removes early test listings and adds demo stays if the demo host has none. Set `SEED_DEMO=false` to turn this off.

Environment: `MONGODB_URL`, `FE_URL` (front-end origin for CORS), optional `DEMO_EMAIL`, `DEMO_PASSWORD`.
