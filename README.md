# React + TypeScript + Vite

What you need:
Node.js recent LTS version
Python 3.13 or newer
Riot API Key from https://developer.riotgames.com

First Time setup after cloning repo:

1.Install the websites packages from repo root: 

  npm install

2.Create python environment. Create it inside backend since its shared by both backends:

  cd backend
  py -m venv venv
  venv\Scripts\activate
  pip install -r requirements.txt httpx riotwatcher
  cd ..

3.Add your Riot API key in two places, .env in the repo root and backend/.env

  It should look something like this -> RIOT_API_KEY=RGAPI-your-key-here

4.Load the pro players data, from the backend folder with venv active:

  cd backend
  python seed.py
  python link_images.py
  cd ..

5.Fetch the leaderboard 

  cd backend
  python refresh_leaderboard.py --region NA
  cd ..


Running the site (You need four terminals):

Terminal 1:

  backend\venv\Scripts\activate
  uvicorn main:app --host 127.0.0.1 --port 8000

Terminal 2: 

  cd backend
  venv\Scripts\activate
  uvicorn main:app --reload --port 8001

Terminal 3: (match cards)

  cd backend
  venv\Scripts\activate
  uvicorn App:app --reload --port 5000

Terminal 4:

  npm run dev

First time using the site:
Click Sign In, then Sign up to create an account. Accounts are stored in backend/app.db on your own computer
After logging in you land on your profile page, which asks you to link your Riot account. Enter a North America Riot ID like Name#NA1.
From then on, logging in opens your profile directly.

## Champion top players

The root `main.py` API collects NA solo-queue Challenger, Grandmaster, and Master players, not the separate
authentication API in `backend/main.py`. Configure `RIOT_API_KEY` in a root
`.env` file as well as in the backend/ `.env` file  and install the backend dependencies in a Python environment:

```sh
python -m pip install fastapi "uvicorn[standard]" sqlalchemy httpx python-dotenv riotwatcher
uvicorn main:app --host 127.0.0.1 --port 8000
```

Run the API from the repository root so it uses the intended `lol_data.db`.
Run a **single API worker**: each worker runs its own collector and would
otherwise duplicate Riot requests. The collector starts with the API and runs
every six hours while it stays running. It retries unsuccessful refreshes after
15 minutes, respects Riot's 429 `Retry-After`, and retains the last complete
snapshot if a refresh fails. Restarting the API retries a failed or interrupted
refresh immediately. On upgrade, an existing Challenger-only snapshot triggers
an immediate refresh and remains available until the new snapshot succeeds.
An initial refresh may take a long time because Riot requests are rate limited.
Development keys expire and must be renewed; restart the API after changing one.

The ranking samples up to the 20 highest-LP players from each of the NA
Challenger, Grandmaster, and Master solo-queue tiers (up to 60 distinct players),
and each player's latest 20 matches across all queues, not all players on the
server. Players who appear in multiple leaderboards are counted once. This
sample does not guarantee three players for every champion.
For each champion, it ranks the sample by `games * (win rate + capped KDA / 6) / 2`;
win rate is a fraction and KDA is capped at 6 for scoring. There is no minimum
champion game count, so results with small samples can be misleading. The page
shows the last successful update and a warning if the latest refresh fails.
Existing profile-search match caches are not included in this ranking.

On startup, the API adds the match-cache columns needed by the analytics
router to existing SQLite databases without removing cached rows. Older cached
matches are enriched when they are fetched again by batch caching or harvesting.

Profile pages automatically request solo/flex rank, frequent recent teammates,
and item/skill timelines for recent matches. These additional Riot API calls can
take time or hit rate limits; unavailable sections report errors separately.
Teammates are players on the same team in at least two sampled matches, not
necessarily a premade group. Match CS, vision, role, and rune details depend on
the available cached match data.

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...

      // Remove tseslint.configs.recommended and replace with this
      tseslint.configs.recommendedTypeChecked,
      // Alternatively, use this for stricter rules
      tseslint.configs.strictTypeChecked,
      // Optionally, add this for stylistic rules
      tseslint.configs.stylisticTypeChecked,

      // Other configs...
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])

```

You can also install [eslint-plugin-react-x](https://npmx.dev/package/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://npmx.dev/package/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from 'eslint-plugin-react-x'
import reactDom from 'eslint-plugin-react-dom'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...
      // Enable lint rules for React
      reactX.configs['recommended-typescript'],
      // Enable lint rules for React DOM
      reactDom.configs.recommended,
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])

```
