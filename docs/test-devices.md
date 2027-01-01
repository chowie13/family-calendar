# Test devices

The real devices the app is tested on: currently the wall tablet and one phone (Greg, 2026-12-20). Speed and memory are judged on these, especially the wall tablet (see the memory budget in [decisions/sync.md](decisions/sync.md)).

## Wall tablet (sync device)

| | |
| --- | --- |
| Model | Lenovo Tab M10 FHD Plus (2nd Gen), TB-X606F |
| Screen | 10.3", 1920 x 1200 (about 1280 x 800 dp: gets the tablet layout) |
| Chip | MediaTek Helio P22T |
| Memory | 2 GB of RAM (Greg checked, 2026-12-02) |
| Android | 10, Lenovo's last update September 2023 (no more security updates) |
| Role | Stationary, the sync device, kiosk mode |
| Settings to keep | Battery protection mode on (stops charging at 60%); exempt the app from Battery Manager once installed |
| Status | **Very slow at everything** (2026-12-21), even after a factory reset: over a minute to open a web browser. Not the app. Being checked (post-reset updates, storage, safe mode, battery); may need replacing |

## Phone

| | |
| --- | --- |
| Model | Google Pixel 9a |
| Screen | 6.3", 1080 x 2424 (about 412 dp wide: gets the phone layout) |
| Chip | Google Tensor G4 (published spec) |
| Memory | 8 GB of RAM (published spec) |
| Android | 17, build CP4A.261205.008.B2 (Greg checked, 2026-12-20) |
| Role | Mobile (Greg's phone) |

Serial numbers, IMEI and network addresses are deliberately not recorded here.

## Windows PC

| | |
| --- | --- |
| Computer | Greg's Windows PC (model and specs not recorded yet) |
| Role | Test device for the Windows app; can be the sync device |

## Install log

| Date | Device | Build | How installed | Notes |
| --- | --- | --- | --- | --- |
| 2026-12-27 | Pixel 9a | Test build 3 (1.1.1) | APK | Installed. Greg asked for changes to adding, opening and showing items (made in build 4) |
