# One-neuron bicycle

The [post](../../pages/one_neuron_bicycle.html) uses the site stylesheet and [bike.css](../../assets/css/bike.css). Open the HTML directly or serve the repository as a static site. All simulation assets are local. The embedded tweet requires a connection to X.

From the repository root, run `npm ci` to install the development tools, then `npm run test:bike` and `npm run build:bike`. Include the rebuilt [browser bundle](../../assets/js/bike.js) with source changes. GitHub Pages serves it directly.

[ride.js](ride.js) integrates steering and roll in 2 ms steps. The single neuron controls handlebar torque. An independent drive sets the forward speed. [routes.js](routes.js) defines the four preset routes. The 3D scenery has no effect on the dynamics.

Positive steering turns left. Positive lean tips right. The simulation uses radians, meters and seconds. At a lean of 1.15 radians the ride stops. The model assumes a flat surface and rolling without slip.

Click the bike to focus it. Drag to orbit, scroll to zoom, double-click to reset the camera, press Space to pause, R to restart or the left and right arrow keys to nudge it. The route map also works without WebGL.
