Every sound is synthesised in `src/audio/soundEngine.ts`, so this folder can stay empty.

To use recordings instead, put the files in `public/sounds/` and list them in `SOUND_FILES` in `src/assets/index.ts`, e.g. `splash: './sounds/splash.mp3'`. Ids: ambience, croak, splash, bubble, coin, bonus, chest, win, bigWin, lose, click, jump.
