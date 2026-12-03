# HUD FMR pilot, Week 1
1. cp .env.example .env, fill values, load them (node --env-file=.env or export)
2. npm install
3. npm run db:migrate
4. npm run p:seed-geo
5. npm run p:hud-test            (read the MTSP decision line; raw payloads in pipeline/out/)
6. Put FMRHIST at raw/fmrhist.csv, then npm run p:fmrhist-inspect
Nothing past step 6 is built until 5 and 6 are read.
