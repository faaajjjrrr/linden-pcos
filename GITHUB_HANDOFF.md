# Uploading Linden to GitHub (Preserving Author Credit)

This package includes the full `.git` history so the original author's commits and attribution stay intact when pushed to your GitHub account.

## Step 1 — Create an empty repository on GitHub

1. Sign in to GitHub and click **New repository**.
2. Name it `linden-pcos` (choose **Private** first if you are still reviewing before public launch).
3. **Do NOT** check *"Add a README file"*, *".gitignore"*, or *"Choose a license"* (the repository already includes them).

## Step 2 — Push the existing history (keeps author commits intact)

Unzip the folder, open a terminal inside `linden-pcos`, and run:

```bash
git remote add origin https://github.com/<YOUR-USERNAME>/linden-pcos.git
git branch -M main
git push -u origin main
```

> **Tip (if you received `linden-pcos.bundle` instead of the zip):**
> ```bash
> git clone linden-pcos.bundle linden-pcos
> cd linden-pcos
> git remote set-url origin https://github.com/<YOUR-USERNAME>/linden-pcos.git
> git branch -M main
> git push -u origin main
> ```

**Important:** Do **not** drag-and-drop files in the GitHub web UI or run `git commit --amend` — that overwrites the original commit author! Pushing directly preserves the commit author email and name.

## Step 3 — Make contributions show on both profiles

- Commit authorship and the **Contributors** sidebar automatically credit the commit author's email once it matches a verified email on their GitHub account.
- To also show green contribution squares on their GitHub profile, add them as a **Collaborator** under **Repo Settings → Collaborators**.
- For future pair-programmed commits, add a trailer at the end of the commit message:
  ```text
  Co-authored-by: Name <verified-email@example.com>
  ```

## Step 4 — Install & run locally

```bash
npm install
npx expo start
```

## Step 5 — Optional: link your own Expo account for mobile builds

`app.json` currently references the original author's Expo project ID (`owner` and `extra.eas.projectId`). If you want to build Android `.apk` / iOS builds under **your** Expo account:

1. Remove `"owner"` and `"extra"` from `app.json`.
2. Run:
   ```bash
   npx eas-cli login
   npx eas-cli init
   npx eas-cli build --platform android --profile preview
   ```

## Never commit

`.gitignore` already excludes `.env`, `.env*.local`, `node_modules/`, `dist-web/`, `dist-android/`, and `datasets/raw/`. Never commit API keys, keystores (`*.jks`), or real user health logs.
