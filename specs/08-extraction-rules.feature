@extraction
Feature: Rules shared by every metadata standard
  These rules keep extraction predictable across standards and define the extension's privacy and network boundaries.

  Scenario: Installation requests access to all websites
    Given the user installs the extension
    Then the permission prompt includes access to all HTTP and HTTPS sites
    And the extension explains that access is used only for the active page when the popup is open
    And the permission request does not include browser internal pages

  Scenario: Access is limited to the active tab
    Given the extension has access to all HTTP and HTTPS sites
    When the user opens the extension popup
    Then the extension inspects only the active tab
    And it does not read other tabs or browsing history
    And it does not inspect the browser cookie store

  Scenario: No background collection
    Given the popup is closed
    Then the extension does not scan pages
    And it does not track the active tab

  Scenario: Every section reports a status
    When the user opens the extension popup
    Then each standard section reports one of the statuses "ok", "partial", "empty", or "error"
    And a "partial" or "error" status includes a human-readable reason

  Scenario: Document order is preserved
    Given the page declares metadata in a known document order
    When the extension extracts metadata
    Then every list of values follows the document order of the source tags

  Scenario: Document base URL is used for relative URLs
    Given the page URL is "https://example.com/articles/1"
    And the page declares a base element with href "https://cdn.example.com/assets/"
    And the page declares og:image as "cover.jpg"
    When the extension extracts metadata
    Then the Open Graph image URL is "https://cdn.example.com/assets/cover.jpg"

  Scenario: Values are trimmed and HTML entities are decoded
    Given the page head contains <meta name="description" content="  A &amp; B  ">
    When the extension extracts metadata
    Then the description is "A & B"
    And the description has no leading or trailing whitespace

  Scenario: Empty attributes are treated as missing
    Given the page declares og:title with an empty content attribute
    When the extension extracts metadata
    Then the Open Graph title is reported as missing
    And the empty value is not shown as a declared value

  Scenario: Current DOM is scanned
    Given a page script adds a meta description after the page has loaded
    When the user opens the extension popup
    Then the extraction includes the added meta description

  Scenario: Only the top-level document is scanned
    Given the active page embeds an iframe that declares Open Graph metadata
    When the extension extracts metadata
    Then only Open Graph metadata from the top-level document is reported

  Scenario: Page-provided code is never evaluated
    Given the page contains a JSON-LD value that looks like executable code
    When the extension extracts metadata
    Then the value is treated as text
    And the extension does not execute it

  Scenario: Network access is limited and explicit
    Given the page links a web app manifest, an oEmbed endpoint, and preview images
    When the user opens the extension popup
    Then the extension fetches the web app manifest
    And the extension fetches the page-declared preview images
    And the extension does not contact the oEmbed endpoint
    And the extension does not contact Google, Facebook, X, LinkedIn, WhatsApp, Discord, or Slack
    And the extension makes no analytics or telemetry requests

  Scenario: Preview images are requested without credentials
    Given a preview uses an image declared by the page
    When the image is loaded
    Then the request omits credentials and the referrer
    And a failed request falls back to the target's no-image layout

  Scenario: Design registry traffic is developer-only
    Given developer mode is disabled
    When the user opens the extension popup
    Then the extension makes no design registry request

  Scenario: Page metadata is not sent to third parties
    Given the user scans a page
    When the extraction finishes
    Then no page metadata has been transmitted to any server other than the manifest, explicitly resolved oEmbed endpoints, and page-declared image hosts

  Scenario: Unexpected values produce warnings, not data loss
    Given the page declares a malformed value for a supported field
    When the extension extracts metadata
    Then the raw value remains available
    And the section warning explains why the value could not be normalized

  Scenario: Extraction failure is contained
    Given one standard extractor throws an unexpected error
    When the user opens the extension popup
    Then that section reports an "error" status with a reason
    And the popup remains usable
    And the other sections complete normally
