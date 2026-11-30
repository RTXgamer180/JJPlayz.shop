# Primal Rush VR

A colorful Gorilla-Tag-inspired WebXR locomotion prototype built with Three.js. It is designed to be hosted as a static site on GitHub Pages.

## What's included
- WebXR immersive VR entry for compatible Meta Quest browsers.
- Hand-contact locomotion: moving a hand against a nearby surface pushes the player in the opposite direction.
- Momentum, gravity, friction and a speed readout.
- A visual gorilla avatar with torso, head, eyes, arms, hands and animated legs.
- Hand-only world collision checks. The avatar body and camera do not collide with the environment.
- Forest clearing, climbable trunks, parkour ledges, boulders, cave tunnel and waterfall landmark.
- Floating crystals to collect and throwable toys to pick up and release.
- Desktop fallback, pause, reset and sound toggle.

## Publish on GitHub Pages
1. Extract the ZIP.
2. Upload `index.html`, `style.css`, `game.js` and `README.md` to the root of a GitHub repository.
3. Open **Settings → Pages**.
4. Under **Build and deployment**, choose **Deploy from a branch**, select `main` and `/ (root)`, then Save.
5. Open the HTTPS Pages URL in the Meta Quest browser.
6. Press **ENTER VR** and accept the headset prompt.

## Controls
### Meta Quest VR
- Move your hands into a floor, tree trunk, rock or platform and push away to move.
- Trigger/select near a toy to pick it up; trigger/select again or squeeze-release to drop/throw it.
- Touch a floating crystal with a hand to collect it.

### Desktop
- WASD / arrow keys: move.
- Mouse: look (click the game view to lock the mouse).
- Space: jump.
- E: grab a nearby toy or collect a nearby crystal.
- Q: release a held toy.
- Escape: pause/resume.

## Technical notes
- This is still a prototype, not a finished production game. Hand collision uses simplified static shape tests rather than a full continuous physics solver. The gorilla model is locally animated and visual-only; it does not block the camera or movement.
- The current build is single-player. Online multiplayer, cosmetics, save data, advanced hand tracking, polished character rigging and optimized authored map assets are not included yet.
- Three.js is loaded from jsDelivr, so the first load needs an internet connection.
- WebXR immersive sessions require HTTPS and a supported browser/headset.
