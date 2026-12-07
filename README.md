# Atelier Goods — Full-Stack E-Commerce Storefront

A basic full-stack e-commerce web application built with **Express.js** (Node.js), **SQLite** (`node:sqlite`), and **vanilla HTML, CSS, and JavaScript**.

## Features

- **Product Catalog (`/`)**: Category filtering, keyword search, sorting (featured, price ascending/descending, rating), real-time stock indicators, and quick add-to-cart.
- **Product Details (`/product/:slug`)**: Full description, specifications table, quantity selector, stock checks, and related items.
- **Shopping Cart & Checkout (`/cart`)**: Guest session cart that automatically merges into a persistent database cart upon login/registration, quantity updates, free shipping progress bar (\$100+ threshold), and shipping checkout form.
- **Order Processing & History (`/orders`)**: Transactional order creation that atomically validates and decrements product inventory, generates an order number (`ATL-YYYY-XXXXXX`), clears the cart, and displays itemized order receipts.
- **User Authentication (`/account`)**: Registration and login backed by `bcryptjs` password hashing and HTTP-only `express-session` cookies.

## Project Structure

- `server.js` — Express HTTP server entrypoint (`PORT=3000` by default)
- `src/app.js` — Express routes, session/auth middleware, cart logic, and transactional checkout
- `src/db.js` — SQLite schema (`users`, `products`, `cart_items`, `orders`, `order_items`) and initial seed data
- `public/` — Static HTML pages, CSS, SVG product artwork, and client-side JS
- `tests/api.test.js` — End-to-end API and route integration tests

## Running Locally

```bash
npm install
npm start
```

Open `http://localhost:3000` in your browser.

### Demo Customer Credentials

- **Email:** `demo@atelier.shop`
- **Password:** `demo1234`

## Running Tests

```bash
npm test
```
