# Findings: Maestro (native Android) + Playwright (Expo web)

Everything here comes from real runs on 29 Nov 2026 on one Debian 13 box (8 vCPU, 15 GB RAM,
KVM available) unless it says otherwise. Nothing ran on GitHub Actions. Times are wall clock on
that box; treat them as rough comparisons between the two runners, not as CI numbers.

## Tested versions

| Piece | Version | Note |
| --- | --- | --- |
| Expo SDK | 58.1.0 | latest on npm at setup |
| react-native | 0.88.1 | New Architecture on (template default) |
| react / react-dom | 19.3.0 | |
| react-native-web | 0.21.4 | |
| @expo/metro-runtime / expo-status-bar / expo-build-properties | 58.0.17 / 58.0.5 / 58.0.12 | |
| react-native-launch-arguments | 4.1.1 | reads Maestro `launchApp.arguments` |
| @react-native-async-storage/async-storage | 2.2.0 | `expo install` picks 2.2.0 for SDK 58; npm latest is 3.1.1 |
| TypeScript | 6.0.3 | template pin; npm latest is 7.0.2 |
| @playwright/test | 1.65.1 (Chromium 159.0.8154.6) | |
| serve | 14.2.8 | static server for the web export |
| Node.js | 22.23.5 | |
| Maestro CLI | 2.13.0 | released 27 Nov 2026 |
| JDK | OpenJDK 21.0.13 (Debian package) | Debian 13 has no JDK 17 package; 21 worked |
| Gradle (wrapper) / NDK | 9.4.1 / 27.1.12297006 | NDK, build-tools 36/37 and platform 37 auto-installed by the first build |
| Android emulator / platform-tools | 37.3.10 / 37.0.3 | |
| System image / AVD | `android-35;google_apis;x86_64`, Pixel 6 profile | Android 15 |
| Expo Go | 58.0.6 | installed by `expo start --android --go` |
| actionlint | 1.7.12 | for `ci/e2e.yml` |
| ffmpeg | 7.1.5 | clip encoding |

## What ran, where, and how long

| What | Where | Result | Time |
| --- | --- | --- | --- |
| `npm run build:web` (builds both web exports: mock and HTTP) | box | ok | 6.6–7.2 s for both (about 7 s) |
| `npx playwright test` (2 projects × 7 tests) | Chromium, static export | **14 passed**, 10 skipped (clip specs), 3 runs | 4.7–5.5 s (5.3–6.2 s wall) |
| `npm run record:web` (5 clip tests) | Chromium, slowMo 150 | 5 passed | 41 s + encoding |
| Emulator cold boot (`-no-window -no-snapshot`, swiftshader) | box, KVM | `sys.boot_completed=1` | 43 s |
| First `./gradlew assembleRelease -PreactNativeArchitectures=x86_64` | box | ok, 326 tasks | 4 min 40 s (includes Gradle, NDK, SDK downloads) |
| Same after adding a native module (async-storage) | box | ok | 96 s |
| Same after a JS-only/env change | box | ok, JS bundle re-created | 13 s |
| `expo prebuild --clean` + `assembleRelease`, warm caches | box | ok | 106–110 s |
| APK size (x86_64 only) / `adb install` | | 21.4 MB / ~1 s | |
| `maestro test .maestro/` (4 flows) | emulator, release APK, mock mode | **4/4 passed**, 3 runs: two on the final build, one on an APK that predates the final cleartext config change (`app.config.ts`); same result | 1 min 29–31 s (96–98 s wall) |
| ↳ per flow | | checkout 28 s, declined 25 s, wrong password 18 s, empty catalog 18 s | |
| `maestro test .maestro/http/` | emulator → host mock server via 10.0.2.2 | **1/1 passed** (after the cleartext fix) | 29 s |
| `maestro test .maestro/expo-go/` | Expo Go + Metro, `openLink` | **1/1 passed** (third try, see traps) | 34 s (first bundle 4.6 s) |
| Checkout flow without `clearState`, twice | emulator | **failed both times**, as expected | 25 s each |

Maestro is the slow half because of how it waits: every `tapOn` took 2–3 s on this emulator
(it waits for the screen to settle) and `inputText` 2–4 s. The web suite is much faster but not
instant: in mock mode each test took 0.3–2.2 s (full journey 2.2 s, declined card 2.0 s), because the
in-app fake backend adds 400 ms of latency per call; in HTTP mode against the local mock server each
test took 0.2–0.6 s (full journey 0.6 s).

## The facts the brief asked to verify

1. **`launchApp` with `clearState` + `arguments` on a prebuilt APK: verified.** The flows pass
   `mockScenario`, and the app reads it with `react-native-launch-arguments`
   (`LaunchArguments.value().mockScenario`). Proof that it reaches JS: the login screen prints
   `scenario: payment-declined` / `empty-catalog`, the flows assert that text, and the
   empty-catalog and declined-card flows only pass if the scenario arrived. Without the native
   module there is no way to read launch arguments from JS; it needs a dev or release build
   (it's linked by autolinking at prebuild, no config plugin needed). It worked with the New
   Architecture on (RN 0.88.1), even though the library is an old-style NativeModule.
2. **Same journey, same testIDs, both runners: verified.** `e2e/checkout.spec.ts` and
   `.maestro/checkout.yaml` use the same ids from `src/testIDs.ts` and the same expected texts.
3. **Expo Go + `openLink`: verified, with two catches** (see traps 5 and 6). Launch arguments
   do not reach the JS app in Expo Go: we passed `mockScenario: empty-catalog` to
   `launchApp` on `host.exp.exponent` and the app still showed `scenario: default`.
4. **Emulator reaches the host at 10.0.2.2: verified** twice: `nc 10.0.2.2 4010` from
   `adb shell` returned `HTTP/1.1 200 OK`, and the HTTP-mode APK completed the checkout against the
   host mock server (server log: `POST /login [default] -> 200`, `POST /orders [default] -> 200`;
   with `mockScenario: empty-catalog` the header arrived as `[empty-catalog]`).
5. **testID → data-testid: verified** on Expo SDK 58.1.0 / RNW 0.21.4. Rendered DOM:
   `<div dir="auto" class="css-146c3p1 …" data-testid="scenario-label">API: mock · scenario: payment-declined</div>`;
   a `Pressable` with `accessibilityRole="button"` becomes `<button … data-testid="sign-in-button">`.
   No `testID` attribute is left in the DOM. `getByTestId` works with Playwright's default
   `testIdAttribute` (`data-testid`); the config sets it explicitly for readability only.
6. **KVM + `reactivecircus/android-emulator-runner@v2` on ubuntu-latest: NOT verified.** The
   example workflow passes actionlint, and its commands ran locally, but it never ran on GitHub,
   so there is **no measured CI job time**. Locally, KVM needed `sudo setfacl -m u:$USER:rw /dev/kvm`
   (the device was `root:pulse-access`, not world-writable); the workflow uses the action's
   documented udev rule instead, which was not run here.

## Traps hit (with the exact errors)

1. **`id:` + `text:` on a View fails on Android, passes on web.** `checkout-error` is a `<View>`
   wrapping a `<Text>`. Maestro: `Assertion is false: ".*Your card was declined…", id: checkout-error is visible`.
   The hierarchy shows the id on one node (`text: null`) and the text on a separate node. Playwright's
   `toHaveText` uses the DOM text content, so the web spec passed. Fix: assert the id and the text
   separately in Maestro (or put the `testID` on the `<Text>`).
2. **Release APKs block plain HTTP.** HTTP mode on Android showed `Could not reach http://10.0.2.2:4010.`
   while `nc` from `adb shell` got a 200: debug manifests set `usesCleartextTraffic="true"`, release
   doesn't. Fix: `app.config.ts` adds `expo-build-properties` `android.usesCleartextTraffic` only when
   `EXPO_PUBLIC_API_MODE=http`, then `expo prebuild --clean`. A mock-mode build keeps `false` (checked
   in the generated manifest).
3. **`EXPO_PUBLIC_*` is baked in at build time.** Switching mock ↔ http means a new web export or
   APK. One more variant of this: an `export EXPO_PUBLIC_API_MODE=http` left in a shell leaked into
   a later `expo start` (the app showed `API: http`). The login screen label made it obvious.
4. **No `clearState`, no clean slate — but only for persisted state.** See "Try breaking it" below.
5. **Expo Go + `clearState` brings back the dev-menu intro sheet** ("This is the developer menu…
   Continue"), which covers the app, so `login-screen` was never visible.
6. **…and then the dev menu itself opens on launch.** Adding `__expo_disable_onboarding=1` removed
   the sheet but the dev menu (Reload / Go home / Tools) still opened. Fix: the same query flags
   `expo start --android` uses: `exp://10.0.2.2:8081?__expo_disable_fab=1&__expo_disable_auto_launch=1&__expo_disable_onboarding=1`.
7. **`expo install` doesn't pick npm latest.** async-storage: 2.2.0 (SDK 58 compatible), not 3.1.1.
   TypeScript stays on 6.0.3 from the template.
8. **Node runs `mock-server/server.ts` directly (type stripping), but warns**
   `MODULE_TYPELESS_PACKAGE_JSON` for `src/api/backend.ts`. A nested `package.json` only fixed it for
   the server folder; the script uses `node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON` instead of
   making the Expo app `"type": "module"`.
9. **`adb screenrecord` writes variable-frame-rate video** (frames only on change), so `-t` cuts came out
   short and seeking for posters landed on the wrong frame. Fix in `scripts/record-android.sh`:
   `fps=25` + `tpad` before cutting, the same `-frames:v` count for mp4 and webm (so both report
   the same duration; before that the webm files claimed 0.4–0.9 s more), and posters taken from
   the encoded clip. The last pixel column of the screenrecord output is black (`(0,0,2)` at x=719),
   which showed as a thin dark line at the phone's right edge; the script now crops 2 px per side.
   Raw recordings live in `recordings/android/` (gitignored), not `test-results/`, because
   Playwright empties `test-results/` on every run and took the first raw recordings with it.
   Maestro 2.13.0 also wrote no `commands.json` to `--debug-output` without `--flatten-debug-output`.
10. **Box-only:** `/dev/kvm` permission (above), and the emulator dies with the shell that started it
    unless it's detached (`setsid nohup …`).

## Try breaking it: remove `clearState`

Ran `.maestro/checkout.yaml` with the `clearState: true` line deleted, twice, right after a normal
run. **Both runs failed at the first assertion** (`Assertion is false: ".*scenario: default", id: scenario-label is visible`).
The screen hierarchy shows why: the app opened straight on `catalog-screen` / "Welcome back, Maya." because
the session from the previous run is saved in AsyncStorage (`src/session.ts`). The cart did **not**
leak (all products showed "Add"): `launchApp` still stops the app by default, so in-memory state
is gone; only what the app persists survives. In other words, a flow without `clearState` passes
only if your app keeps nothing on disk, and fails in a confusing place if it does. (Before
`src/session.ts` existed, this app persisted nothing, and removing `clearState` would have changed
nothing — worth saying in a guide.)

On the web side, a fresh Playwright browser context per test is the equivalent: `checkout.spec.ts`
checks that the session survives a reload but every test still starts signed out.

## CI cost notes (free GitHub-hosted runners)

From GitHub's docs (fetched 29 Nov 2026), not from a run:

- Standard runners are **free and unlimited for public repositories**; `ubuntu-latest` there is
  4 vCPU / 16 GB / 14 GB SSD. For private repos `ubuntu-latest` is 2 vCPU / 8 GB and draws from the
  account's included usage, then per-minute rates (the docs' example uses $0.006/min for baseline Linux).
- GitHub says its Linux runners support Android hardware acceleration (KVM), which is why the
  emulator job targets `ubuntu-latest`, not macOS.

What the local numbers suggest (an estimate, **not** a CI measurement): the Android job is the
expensive one — a cold native build (4–5 min with downloads here, ~2 min with warm Gradle caches),
an emulator boot (~45 s with KVM), then ~1.5 min of Maestro for four short flows, on a box with
twice the vCPUs of a public `ubuntu-latest` runner. The web job is `npm ci` + about 7 s to build both web exports + a 5 s
suite. Hence the split in `ci/e2e.yml`: Playwright on every PR, Maestro on manual dispatch (or
nightly) until you've measured what it costs you. Building only `x86_64` (`-PreactNativeArchitectures`)
and caching Gradle (`gradle/actions/setup-gradle`) are the two cheap wins.

## Verified vs not verified

Verified by running:

- Playwright: 14/14 on the Expo web export, mock and HTTP modes; `getByTestId` against RNW's `data-testid`.
- Maestro on a release APK: 4/4 flows (three runs, two on the final build), `clearState` + `arguments` (`mockScenario`) reaching JS via
  `react-native-launch-arguments` on RN 0.88.1 / New Architecture.
- HTTP mode on the emulator through `10.0.2.2:4010`, including the `X-Scenario` header.
- Expo Go 58.0.6 with `openLink` (and that launch arguments don't reach JS there).
- Removing `clearState`: the persisted session leaks, in-memory state doesn't.
- `ci/e2e.yml` syntax (actionlint 1.7.12); its npm/Expo/Gradle/adb/Maestro commands, locally.
- Clips: web via Playwright video, Android via `adb screenrecord` during Maestro runs.

Not verified:

- Anything on GitHub-hosted runners: the udev KVM step, `android-emulator-runner@v2`, job times, cost.
- EAS Build (we built the release APK locally with Gradle; same kind of artifact, not the same pipeline).
- iOS (no simulator here). Maestro's iOS behaviour, `launchApp` arguments on iOS.
- A debug/dev-client build with Metro (only release APKs and Expo Go were run).
- Whether `hideKeyboard` before tapping "Sign in" is required (the flows use it; we didn't test without).
- Physical devices, other API levels, ARM images.
