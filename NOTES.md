# Judge self-assessment — Peta Bintang

## What it is
A complete top-down space exploration game: a survey skiff on a map of a 6-planet sector, planets worth reaching (each with a named find and a credit value), a fuel gauge, a credits figure, a survey counter, and a discovery log of what was found. The mission: chart all 6 planets before the dust storm sweeps the sector from the left. Fuel burns while thrusting; refuel at the home station or by scooping the gas giant Bara. Scanning a planet takes 2.6 s held in range and pays credits; scanning both anomaly beacons reveals a slip lane (3x speed); charting Purnama's ancient ruin cuts fuel burn 30%. Win by charting 6/6 (time bonus under 360 s); lose on empty fuel or when the storm catches the ship.

## Criteria
1. Complete space exploration game: ship + planets + resource figure + log, all readable at a glance in the cover (Bara mid-scan at 55%, 530 credits, survey 3/6, log of 5 finds, storm wall at the left edge, minimap).
2. Fun/depth: fuel and the 25 s storm grace make a route a decision (which planet first, when to detour for fuel); discoveries change the next move (ruin = cheaper flying, slip lane = 3x travel); the map rewards going further (Embun pays 180, the most).
3. Feel/polish: Newtonian thrust and drift you can see (engine trail, flame), a scan ring that fills as you hold Space, a discovery that lands (chime + log line + credits ticking up), a wavy glowing storm front with a distance readout.
4. Look/originality: Indonesian planets with their own colours and finds (ringed amber Senja, teal ocean Kala, gas giant Bara, pale ruin-moon Purnama, violet ringed Embun, green Rimba), a small skiff silhouette you know, an interface that fits the fiction (Indonesian UI text throughout).
5. Structure: one job per file, named for what they do (config, random, sector, ship, world, input, audio, render, shots, main).

## Verification (judge-tested)
- Headless Chrome (CDP): 0 console errors, 0 page exceptions, 0 failed requests across ?test=1, all four ?shot= scenes, and live play; Enter starts the game; holding W visibly moves the ship (frame changes, camera follows).
- In-page self-test (?test=1): TEST PASS — 9/9 checks (thrust moves + burns fuel, scan charts + pays, station refuels, storm catches an idle ship, chart-all wins, staged shots deterministic + clean).
- No local grade exists for this bounty ("the server grades every entry"), so the kit CLI grade-local was not run; the dossier is produced by the kit's own buildDossier via main.ts and inspected below instead.
- Grader-like run (CWD=/, read-only copy, separate output): two runs byte-identical; output files 0644, dirs 0755; dossier present and within the 1.5 MiB cap (see main.ts verify output).
- Screenshots are real renders of the game's own code via game/shots.js (?shot=cover|launch|scan|storm&seed=1); first by name is the cover. Staged scenes play the real rules forward with an autopilot (fuel topped up between legs — posed renders, as noted in shots.js).
