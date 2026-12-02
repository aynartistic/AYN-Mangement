# AYN Studios — Firebase Setup & Deployment Guide

## 1. Provisioned Firebase Project
This application is connected to your provisioned Firebase project via `/firebase-applet-config.json` (project ID `charismatic-access-vg33w`, Firestore database `ai-studio-1c38d3eb-74d7-43ac-9a0e-17c8e328d22d`).

## 2. Authentication Providers
- **Google Sign-In** is enabled and configured by default. Signing in with your administrator Google account (`ayaanzakir12345@gmail.com`) automatically registers your verified `/admins/{uid}` record.
- **Username / Email & Password Login**: To sign in with username `admin` (or your admin email) and a password:
  1. Open the [Firebase Console](https://console.firebase.google.com/project/charismatic-access-vg33w/authentication/providers) for project `charismatic-access-vg33w`.
  2. Navigate to **Authentication → Sign-in method** and enable **Email/Password**.
  3. Sign in once with **Continue with Google Admin** (`ayaanzakir12345@gmail.com`), open **Settings → Set Admin Password**, and choose your password (or create a verified user under **Authentication → Users**).
  4. Once set, you can sign in on the login screen using username `admin` (or `ayaanzakir12345@gmail.com`) + your password + 2FA.
  5. If using an email other than `ayaanzakir12345@gmail.com`, add that user's UID in **Settings → Authorized Administrators** (or in Firestore under `/admins/{uid}`).

## 3. Security Rules Deployment
Firestore security rules (`firestore.rules`) are already deployed and linted with `@firebase/eslint-plugin-security-rules`.
If you deploy manually via Firebase CLI:
```bash
npm install -g firebase-tools
firebase login
firebase deploy --only firestore:rules,storage
```

## 4. Building & Hosting
```bash
npm install
npm run build
firebase deploy --only hosting
```
