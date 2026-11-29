# React Native E2E: Maestro on Android + Playwright on Expo web

A small Expo app (sign in → catalog → cart → order) with **one journey tested twice**:

- **Maestro** flows in [`.maestro/`](./.maestro) drive a native Android release APK on an emulator.
- **Playwright** specs in [`e2e/`](./e2e) drive the same app's web build (`expo export --platform web`, served as static files).

Both use the same `testID`s ([`src/testIDs.ts`](./src/testIDs.ts)) and the same mock backend.
What was run, how long it took and what broke on the way is in [FINDINGS.md](./FINDINGS.md).

| | Playwright (web) | Maestro (Android) |
| --- | --- | --- |
| Runs against | `dist-web/` in Chromium | `app-release.apk` on an Android 15 emulator |
| Selectors | `page.getByTestId('cart-total')` | `id: cart-total` |
| Picks the mock scenario | `/?mockScenario=payment-declined` | `launchApp: { arguments: { mockScenario: payment-declined } }` |
| Fresh state per test | new browser context | `launchApp: { clearState: true }` |
| Local run (this box) | 14 tests in ~5 s (0.3–2.2 s each in mock mode, 0.2–0.6 s in HTTP mode) | 4 flows in ~1 min 30 s (2–3 s per tap) |

## Requirements

- Node.js 22 (tested with 22.23.5) and npm
- For the native half: JDK 17+ (tested with 21), the Android SDK, an x86_64 emulator with KVM
  (or a device), and the [Maestro CLI](https://docs.maestro.dev/) (tested with 2.13.0)

## Web: Playwright against the Expo web build

```bash
npm ci
npx playwright install chromium
npm run build:web     # builds both web exports, dist-web (mock) and dist-web-http (HTTP), in about 7 s
npm run test:web      # starts `serve` on :8081/:8082 and the mock server on :4010
```

Expected: `14 passed` (the 5 `clips.spec.ts` tests per project are skipped unless you record).

## Android: Maestro against a release APK

```bash
npx expo prebuild --platform android                  # generates android/ (gitignored)
(cd android && ./gradlew assembleRelease -PreactNativeArchitectures=x86_64)
adb install -r android/app/build/outputs/apk/release/app-release.apk
maestro test .maestro/
```

Expected: `4/4 Flows Passed`. `.maestro/config.yaml` lists the four flows; `sign-in.yaml` is a
sub-flow, and the `http/` and `expo-go/` folders are run separately (below).

A release APK embeds the JS bundle, so no Metro server is needed. `-PreactNativeArchitectures=x86_64`
builds only the emulator ABI, which cuts the native build time.

### The same APK over HTTP (emulator → host via 10.0.2.2)

```bash
npm run mock-server &                                   # listens on 0.0.0.0:4010
EXPO_PUBLIC_API_MODE=http npx expo prebuild --platform android --clean
(cd android && EXPO_PUBLIC_API_MODE=http ./gradlew assembleRelease -PreactNativeArchitectures=x86_64)
adb install -r android/app/build/outputs/apk/release/app-release.apk
maestro test .maestro/http/
```

`--clean` matters: `app.config.ts` allows cleartext HTTP only for this build, and that ends up in
`AndroidManifest.xml`. Rebuild without `EXPO_PUBLIC_API_MODE` (and with `--clean`) to go back.

### Expo Go (no APK of your own)

```bash
npx expo start --go          # Metro on :8081
maestro test .maestro/expo-go/
```

The flow launches Expo Go (`host.exp.exponent`) and uses `openLink: exp://10.0.2.2:8081?...`.
Launch arguments don't reach your JS in Expo Go, so this path always runs the default scenario.

## The mock seam

There is one API interface ([`src/api/client.ts`](./src/api/client.ts)) with two implementations,
picked at bundle time by `EXPO_PUBLIC_API_MODE`:

- `mock` (default): [`src/api/mock.ts`](./src/api/mock.ts) answers in-process from
  [`src/api/backend.ts`](./src/api/backend.ts), a plain fake backend with three scenarios
  (`default`, `empty-catalog`, `payment-declined`) and 400 ms of latency.
- `http`: [`src/api/http.ts`](./src/api/http.ts) calls a real HTTP server. `npm run mock-server`
  serves the same `backend.ts` over `node:http`, and the scenario travels as an `X-Scenario` header.
  On Android the default base URL is `http://10.0.2.2:4010` (the emulator's alias for the host);
  elsewhere it's `127.0.0.1:4010`. `EXPO_PUBLIC_API_URL` overrides it.

Why this shape and not MSW: it needs no polyfills or native setup, it behaves the same in
Chromium and on Android, and the HTTP mode still goes through the real native network stack
(the part a web run can't cover). Swap `mock-server/` for Mockoon, Prism, WireMock or your
staging API without touching the app. `EXPO_PUBLIC_*` values are inlined into the bundle,
so switching modes means rebuilding (web export or APK).

How a test picks the scenario ([`src/scenario.ts`](./src/scenario.ts)):

- **Web:** the `mockScenario` URL parameter.
- **Native:** the `mockScenario` launch argument, read with
  [`react-native-launch-arguments`](https://github.com/iamolegga/react-native-launch-arguments)
  (a native module, so it needs a dev or release build, not Expo Go).
- Otherwise `EXPO_PUBLIC_SCENARIO`, else `default`.

The login screen prints `API: <mode> · scenario: <name>` (testID `scenario-label`) so a test can
assert that the scenario actually arrived.

## Shared testIDs

[`src/testIDs.ts`](./src/testIDs.ts) is the single list. React Native Web renders `testID` as
`data-testid`, which is Playwright's default `testIdAttribute`, so `getByTestId()` works unchanged
(`playwright.config.ts` spells it out anyway). On Android, `testID` becomes the view's resource id,
which Maestro matches with `id:`. YAML can't import TypeScript, so the flows repeat the strings.

## Recording the tutorial clips

```bash
npm run record:web                 # Playwright video → ../clips-rn/rn-e2e-step-N-*.{mp4,webm,webp}
npm run record:android             # adb screenrecord + Maestro → ../clips-rn/rn-e2e-android-step-N-*
```

Clips are 1280x720 and go to `../clips-rn/` (gitignored at the repo root).

## CI

[`ci/e2e.yml`](./ci/e2e.yml) is an example GitHub Actions workflow (Playwright job on every PR, Maestro
job on manual dispatch with KVM and `reactivecircus/android-emulator-runner@v2`). It passes
`actionlint`, and its commands were run locally, but it has **not** run on GitHub. See FINDINGS.md.

## Layout

```
App.tsx                 route state machine (login → catalog → cart → confirmation)
src/api/                the seam: client.ts, mock.ts, http.ts, backend.ts, types.ts
src/scenario.ts         mockScenario from URL / launch argument / env
src/session.ts          session persisted with AsyncStorage (what clearState wipes)
src/testIDs.ts          shared selectors
mock-server/server.ts   HTTP mock server (node:http, no dependencies)
e2e/                    Playwright specs (+ clips.spec.ts for recordings)
.maestro/               Maestro flows (+ http/, expo-go/)
app.config.ts           cleartext HTTP only for EXPO_PUBLIC_API_MODE=http builds
ci/e2e.yml              example workflow (not active)
scripts/                clip encoding and Android recording
```
