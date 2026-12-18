@oembed
Feature: oEmbed discovery and resolution
  The extension discovers oEmbed endpoints advertised by link elements so that a page can be embedded by platforms such as WordPress, Reddit, Discord, Slack, and Notion.
  Discovery never contacts the endpoint. Resolution is an explicit user action.

  Background:
    Given the extension is scanning the active page

  Scenario: JSON endpoint is discovered
    Given the page head contains:
      """html
      <link rel="alternate" type="application/json+oembed"
        href="https://example.com/oembed?url=https%3A%2F%2Fexample.com%2Fwatch%2F1">
      """
    When the extension extracts oEmbed metadata
    Then the section reports one endpoint
    And the endpoint type is "application/json+oembed"
    And the endpoint URL is "https://example.com/oembed?url=https%3A%2F%2Fexample.com%2Fwatch%2F1"

  Scenario: XML endpoint is discovered
    Given the page head contains:
      """html
      <link rel="alternate" type="text/xml+oembed"
        href="https://example.com/oembed.xml?url=https%3A%2F%2Fexample.com%2Fwatch%2F1">
      """
    When the extension extracts oEmbed metadata
    Then the section reports one endpoint
    And the endpoint type is "text/xml+oembed"

  Scenario: Both endpoint formats are reported
    Given the page declares a JSON oEmbed endpoint
    And the page declares an XML oEmbed endpoint
    When the extension extracts oEmbed metadata
    Then the section reports two endpoints in document order
    And the endpoint types are "application/json+oembed" and "text/xml+oembed"

  Scenario: Relative endpoint URL is resolved
    Given the page URL is "https://example.com/watch/1"
    And the page declares a JSON oEmbed endpoint at "/oembed?url=1"
    When the extension extracts oEmbed metadata
    Then the endpoint URL is "https://example.com/oembed?url=1"

  Scenario: No endpoint is advertised
    Given the page has no oEmbed link
    When the extension extracts oEmbed metadata
    Then the oEmbed section shows an empty state
    And the empty state explains that no oEmbed discovery link was found

  Scenario: Discovery link without an href
    Given the page head contains a link with type "application/json+oembed" and no href
    When the extension extracts oEmbed metadata
    Then the section reports no endpoint
    And the section warns that the oEmbed link has no href

  Scenario: Endpoint is not contacted during discovery
    Given the page declares a JSON oEmbed endpoint
    When the user opens the extension popup
    Then the extension sends no request to the endpoint
    And the section offers a "Load oEmbed" action

  @network
  Scenario: Resolving a JSON endpoint
    Given the page declares a JSON oEmbed endpoint
    And the extension has permission for the endpoint host
    And the endpoint returns status 200 with:
      """json
      {
        "version": "1.0",
        "type": "video",
        "title": "Example Video",
        "author_name": "Jane Doe",
        "provider_name": "Example",
        "thumbnail_url": "https://cdn.example.com/thumb.jpg",
        "html": "<iframe src=\"https://example.com/embed/1\"></iframe>"
      }
      """
    When the user chooses "Load oEmbed"
    Then the section reports type "video"
    And the title is "Example Video"
    And the author name is "Jane Doe"
    And the provider name is "Example"
    And the thumbnail URL is "https://cdn.example.com/thumb.jpg"
    And the raw JSON response is available for inspection

  @network
  Scenario: Resolving an XML endpoint
    Given the page declares an XML oEmbed endpoint
    And the endpoint returns status 200 with:
      """xml
      <?xml version="1.0" encoding="utf-8"?>
      <oembed>
        <version>1.0</version>
        <type>video</type>
        <title>Example Video</title>
        <author_name>Jane Doe</author_name>
        <provider_name>Example</provider_name>
        <thumbnail_url>https://cdn.example.com/thumb.jpg</thumbnail_url>
      </oembed>
      """
    When the user chooses "Load oEmbed"
    Then the section reports type "video"
    And the title is "Example Video"
    And the author name is "Jane Doe"
    And the provider name is "Example"

  @network
  Scenario: Endpoint returns an error
    Given the page declares a JSON oEmbed endpoint
    And the endpoint returns status 404
    When the user chooses "Load oEmbed"
    Then the oEmbed section reports an HTTP 404 error
    And every other standard section keeps its values
    And the section offers a retry action

  @network
  Scenario: Endpoint response is not valid oEmbed
    Given the page declares a JSON oEmbed endpoint
    And the endpoint returns status 200 with content type "text/html"
    When the user chooses "Load oEmbed"
    Then the section reports that the response is not valid oEmbed JSON or XML
    And no fields are displayed from the response

  @network
  Scenario: Host permission is missing
    Given the page declares a JSON oEmbed endpoint
    And the extension does not have permission for the endpoint host
    When the user chooses "Load oEmbed"
    Then the extension asks for permission for that host
    And no request is made before permission is granted
    And declining the permission leaves the section with an explanatory message

  @security
  Scenario: Provider content is displayed as text
    Given an oEmbed response contains the title "<img src=x onerror=alert(1)>"
    When the user resolves the endpoint
    Then the title is displayed as literal text
    And no script or event handler from the response is executed
