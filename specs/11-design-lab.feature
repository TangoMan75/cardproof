@design-lab
@developer
Feature: Design Lab developer tool
  The Design Lab keeps target previews aligned with the latest known target designs.
  It checks design sources, retrieves versioned design packs, captures reference cards, and runs pixel-perfect regression tests.
  Design packs contain declarative tokens and assets only. Renderer code ships with the extension.

  Background:
    Given developer mode is enabled
    And the user opens the Design Lab tab

  Scenario: Target status matrix
    Then the Design Lab lists Google, Facebook, X, LinkedIn, WhatsApp, Discord, and Slack
    And each row shows the installed version, latest known version, renderer compatibility, baseline status, visual test status, and last checked time

  Scenario: Up-to-date status requires every check
    Given the installed pack version equals the latest registry version
    And the pack is compatible with the installed renderer
    And the approved baseline matches the installed pack
    And the last visual test passed in the canonical environment
    And no watched target source has changed
    And every watched target source was reachable at the last check
    Then the target status is "Up to date"

  Scenario: Outdated pack is detected
    Given the registry lists a higher version than the installed pack
    Then the target status is "Outdated"
    And the Design Lab offers the newer version

  Scenario: Renderer incompatibility is detected
    Given the latest pack requires a newer renderer schema
    Then the target status is "Extension update required"
    And the pack cannot be installed
    And the Design Lab names the extension release that adds support

  Scenario: Watched source change is detected
    Given an official source for a target has a new normalized content hash
    Then the target status is "Source changed"
    And the Design Lab prompts the developer to capture a new reference
    And the target is not marked up to date

  Scenario: Checking the registry
    When the developer chooses "Check for updates"
    Then the Design Lab fetches the registry index over HTTPS
    And it shows newer versions without installing them
    And it records the check time
    And a network failure shows the cached index and its age

  Scenario: Checking official target sources
    When the developer chooses "Check sources"
    Then the Design Lab fetches each target's official watch URLs
    And it compares normalized content hashes with the last known hashes
    And it marks changed targets "Source changed"
    And it marks failed fetches "Source unavailable"
    And a failed fetch is not treated as up to date

  Scenario: Retrieving a design pack
    Given a newer compatible pack is available
    When the developer chooses "Retrieve"
    Then the Design Lab downloads the pack
    And verifies its schema, checksum, target, version, and renderer range
    And verifies that it contains only JSON, PNG, WebP, and WOFF2 data
    And installs it atomically
    And keeps the previous pack for rollback
    And records the source URL, checksum, and install time

  Scenario: Retrieving updates for every target
    Given several targets have newer compatible packs
    When the developer chooses "Retrieve all"
    Then each pack is validated and installed independently
    And one rejected pack does not block the other installs
    And the summary lists installed and rejected targets

  Scenario: Updates are never installed automatically
    Given a newer pack is available
    When the user opens the Design Lab
    Then the pack is listed without being installed
    And installation still requires an explicit developer action

  Scenario: Unsafe or corrupt pack is rejected
    Given a downloaded pack fails checksum validation or contains executable content
    When the developer chooses "Retrieve"
    Then the pack is rejected with a reason
    And the installed pack is unchanged
    And no downloaded file is executed

  Scenario: Published versions are immutable
    Given a pack version is already published
    And the registry serves different bytes for that version
    When the developer retrieves it
    Then the checksum verification fails
    And the installed pack is unchanged

  Scenario: Rolling back a pack
    Given a previous pack version is retained
    When the developer chooses rollback
    Then the previous pack is restored
    And the target status is recalculated

  Scenario: Target capture descriptor
    Then each target declares its official source URLs and one or more capture profiles
    And each capture profile names a capture URL and a card selector
    And the source URLs appear with the pack provenance
    And a pack without provenance is rejected

  Scenario: Capturing a reference from a target
    Given the developer chooses "Capture reference" for a target
    Then the Design Lab opens the target's capture URL in a dedicated capture window
    When the target card and its fonts and images have loaded
    Then it captures the card region at the canonical viewport, DPR, locale, theme, and font set
    And it records the capture URL, target version, and capture time
    And the capture becomes a candidate baseline, not an approved baseline

  Scenario: Capture requires an authenticated session
    Given the target capture URL requires a signed-in session
    Then the Design Lab asks the developer for a browser profile or storage state
    And it uses the session only for the capture
    And it never writes the session into a design pack or report
    And the capture remains unavailable if the developer declines

  Scenario: Importing a reference screenshot
    Given the developer has a reference screenshot from a target
    When the developer imports it with its source URL and target version
    Then the screenshot becomes a candidate baseline
    And the Design Lab verifies its dimensions against the canonical environment

  Scenario: Approving a baseline
    Given a candidate baseline was captured in the canonical environment
    And its target version matches the installed pack
    And its checksum is recorded
    When the developer approves it with a reviewer note
    Then it becomes the approved baseline
    And the target status becomes "Untested" until a visual test passes

  Scenario: Baseline from another environment cannot be approved
    Given a candidate baseline uses a different viewport, DPR, locale, font set, or theme
    Then the Design Lab refuses approval
    And it lists the mismatched environment fields

  Scenario: Running a visual test for one target
    Given an approved baseline exists
    When the developer runs the visual test for the target
    Then every canonical fixture for the target is rendered
    And each render is compared with its baseline pixel by pixel
    And the target passes only when every fixture has zero differing pixels
    And the report records the pack version, renderer version, environment, and timestamp

  Scenario: Visual drift is reported
    Given a rendered fixture differs from its baseline
    When the visual test finishes
    Then the target status is "Drifted"
    And the report shows the expected, actual, and diff images
    And the report shows the number and percentage of differing pixels
    And the test exits with a failure code

  Scenario: Missing fonts or assets make a result unverified
    Given a bundled font or asset fails to load during the visual test
    Then the result is "Unverified"
    And the result is not reported as a pass or a drift

  Scenario: Running all visual tests
    When the developer chooses "Test all"
    Then every target is tested even if one target fails
    And the summary shows pass, drift, unverified, and untested counts

  Scenario: Canonical fixture suite
    Then each target has fixtures for a complete card, a minimal card, long text, a missing image, a broken image, and non-Latin text
    And X also has fixtures for every supported card type
    And every fixture uses bundled images and the canonical font stack

  Scenario: Full-size inspection
    When the developer opens a target at full size
    Then the card is rendered at 100% at the canonical width
    And the developer can inspect computed styles, box metrics, and field provenance
    And the values can be copied as JSON

  Scenario: CI uses the same checks
    Given the repository CI runs the design checks
    Then it uses the same fixtures, renderer, environment, and zero-pixel threshold as the Design Lab
    And a drift fails the build
    And a missing baseline fails the build

  Scenario: Reports contain no secrets
    Then Design Lab reports contain no cookies, session data, or scanned page content
    And diff artifacts contain only bundled fixture renders
