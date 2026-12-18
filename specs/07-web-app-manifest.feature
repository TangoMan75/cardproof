@web-app-manifest
Feature: Web App Manifest metadata
  The extension discovers a linked web app manifest, fetches it, and reports the values browsers use when installing a PWA or adding a site to a home screen.
  Manifest URLs are resolved against the manifest location, not the page location.

  Background:
    Given the extension is scanning the active page

  Scenario: Linked manifest is parsed
    Given the page URL is "https://example.com/app/"
    And the page head contains <link rel="manifest" href="/manifest.json">
    And the manifest endpoint returns status 200 with:
      """json
      {
        "name": "Example App",
        "short_name": "Example",
        "description": "An example application.",
        "start_url": "/app/",
        "scope": "/app/",
        "display": "standalone",
        "theme_color": "#0b57d0",
        "background_color": "#ffffff",
        "icons": [
          { "src": "/icons/192.png", "sizes": "192x192", "type": "image/png", "purpose": "any" },
          { "src": "/icons/512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" }
        ]
      }
      """
    When the extension extracts web app manifest metadata
    Then the manifest URL is "https://example.com/manifest.json"
    And the name is "Example App"
    And the short name is "Example"
    And the description is "An example application."
    And the start URL is "https://example.com/app/"
    And the scope is "https://example.com/app/"
    And the display mode is "standalone"
    And the theme color is "#0b57d0"
    And the background color is "#ffffff"
    And the section reports two icons

  Scenario: Manifest-relative URLs are resolved against the manifest
    Given the page URL is "https://example.com/app/"
    And the page links the manifest "https://example.com/assets/manifest.json"
    And the manifest returns status 200 with:
      """json
      {
        "name": "Example App",
        "start_url": "../app/",
        "scope": "./",
        "icons": [
          { "src": "icons/192.png", "sizes": "192x192" },
          { "src": "/icons/512.png", "sizes": "512x512" }
        ]
      }
      """
    When the extension extracts web app manifest metadata
    Then the start URL is "https://example.com/app/"
    And the scope is "https://example.com/assets/"
    And the first icon URL is "https://example.com/assets/icons/192.png"
    And the second icon URL is "https://example.com/icons/512.png"

  Scenario: Icon metadata is preserved
    Given the page links a manifest
    And the manifest declares an icon with sizes "192x192" and purpose "maskable"
    When the extension extracts web app manifest metadata
    Then the icon reports sizes "192x192"
    And the icon reports purpose "maskable"

  Scenario: No manifest link
    Given the page has no link with rel "manifest"
    When the extension extracts web app manifest metadata
    Then the manifest section shows an empty state
    And the empty state explains that no manifest is linked

  Scenario: Manifest cannot be fetched
    Given the page links the manifest "https://example.com/missing.json"
    And the manifest endpoint returns status 404
    When the extension extracts web app manifest metadata
    Then the manifest URL is still displayed
    And the section reports that the manifest could not be loaded with HTTP 404
    And every other standard section keeps its values

  Scenario: Manifest is not valid JSON
    Given the page links a manifest
    And the manifest endpoint returns status 200 with invalid JSON
    When the extension extracts web app manifest metadata
    Then the section reports a JSON parse error
    And the raw response body is available for inspection

  Scenario: Manifest is missing installability fields
    Given the page links a manifest
    And the manifest declares only a name
    When the extension extracts web app manifest metadata
    Then the section warns that icons and start_url are missing
    And the section lists short_name as a recommended field
    And the declared name is still displayed

  Scenario: Duplicate manifest links
    Given the page head contains two link elements with rel "manifest"
    When the extension extracts web app manifest metadata
    Then the first manifest link in document order is used
    And the section warns that duplicate manifest links were found

  Scenario: Manifest host permission is missing
    Given the page links a manifest on another origin
    And the extension does not have permission for that origin
    When the user opens the extension popup
    Then the section explains that the manifest host is not permitted
    And the extension offers to request permission for that origin
    And no manifest request is made before permission is granted

  Scenario: Manifest content type is unexpected
    Given the page links a manifest
    And the manifest endpoint returns valid JSON with content type "text/plain"
    When the extension extracts web app manifest metadata
    Then the manifest fields are reported
    And the section warns that the content type is not "application/manifest+json"
