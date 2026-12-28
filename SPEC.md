# Thief Rabbit / Заяц-вор: specification

Third-person cartoon 3D browser game. The rabbit (a boy) steals carrots from the fox's (a girl's) garden and escapes into a hidden hole.

## Decided with the game designer
| Topic | Decision |
|---|---|
| Win A | Carry 2 of the garden's 5 carrots into the rabbit hole |
| Win B | Knock out the fox with jump attacks (very high HP, tiny damage) |
| Lose | 3 hearts. A catch costs 1 heart, drops 1 carrot, gives a few seconds of safety. 0 hearts ends the round |
| Boost | 5 per round, no refills. Each is a ~2 s dash, faster than the fox |
| Fox | Patrols with a visible sight area, hears carrots being pulled, chases, gives up when line of sight is broken |
| Hole | One per round, random hidden spot. Subtle clues when fairly near (paw prints, butterflies). No map marker |
| Start | Random spot, never near the hole or the fox |
| Difficulty | Normal (ages 6-9, default) and Hard (10+) |
| Records | Top 10 best times, on this device, player name, carrot or star badge for the win type |
| Devices | Computer (keyboard + mouse) and touch |
| Language | English and Russian, with a switch |
| Art | Gemini turns the sketches into character sheets; 3D models are built and animated in code to match |
| Hosting | GitHub Pages: https://scizor666.github.io/thief-rabbit/ |

## Defaults chosen by Claude (easy to change)
- Each difficulty has its own top 10, since Normal and Hard times are not comparable.
- The timer starts on the first movement and stops while paused. Only wins are recorded.
- The rabbit carries at most 2 carrots. A dropped carrot can be picked up again.
- Pulling a carrot takes a short hold, longer on Hard.
- The hole only works with 2 carrots; otherwise the rabbit says he needs more.
- The fox cannot catch the rabbit while he is in the air above her or just after a bonk.
- Slapstick only: stars and dizzy eyes, no blood, weapons or death. A beaten fox sits down dizzy.
- Every random layout is checked so that all carrots and the hole can be reached.
- The game pauses when the tab loses focus. Sound has a mute button.
- Installable app (PWA). The whole game is stored on first visit and plays offline; a new version is used at the next start.
- Slow devices automatically get lower sharpness, then no shadows and less grass.
- On touch devices: full-screen button, light vibration, and the screen stays awake during play.
- An unsaved record is kept automatically when leaving the win screen.
- The rabbit hides by standing in a bush; bushes slow the fox a little.
- After a bonk the fox is briefly on guard and cannot be hurt.
- Target 60 fps on a laptop and 30+ on a mid-range tablet.

## Tech
Vite, TypeScript, Three.js. Records in localStorage.
