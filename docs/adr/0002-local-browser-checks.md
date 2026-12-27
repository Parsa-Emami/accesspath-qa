# ADR 0002 · Local browser checks for R07

**Decision** Keep the Python CLI unchanged. Use two exact, development-only npm packages in `journeys/` to test the checked-in synthetic pages. The browser harness consumes the Playwright API directly and injects a locally installed axe-core bundle into isolated pages.

| Tool | License and review | Scope |
| --- | --- | --- |
| playwright-core 1.66.1 | Apache-2.0. Reviewed LICENSE, NOTICE and ThirdPartyNotices.txt. | Headless Chromium automation without a test framework or automatic browser download. |
| axe-core 4.14.1 | MPL-2.0. Reviewed LICENSE and LICENSE-3RD-PARTY.txt. | Unmodified local accessibility scanner. |

The lock has no additional npm packages. Neither package nor Chromium is vendored or included in the source archive. Retain the installed licenses and notices when distributing tools separately. The draft release SBOM covers the Python runtime. Use the npm lock for this optional test environment.

The guard checks the two allowed manifest paths, versions, origins, licenses and package integrity pins. CI runs npm audit on the development lock and tests both baseline and negative controls. During setup the registry and Playwright browser host may be contacted. No API keys, metering or external scanning service are required to run the checks. An existing local Chromium can replace a browser download. The static CLI remains available without Node or Chromium.
