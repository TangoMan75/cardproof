@standard-html
Feature: Standard HTML metadata
  Basic document metadata read from title, meta, and link elements.
  Browsers and search engines use these values directly, and social platforms use them as fallbacks.

  Background:
    Given the extension is scanning the active page

  Scenario: Core document fields
    Given the page head contains:
      """html
      <title>Example Article Title</title>
      <meta name="description" content="A concise summary.">
      <meta name="author" content="Jane Doe">
      <meta name="keywords" content="metadata, seo, social">
      <meta name="robots" content="index, follow">
      """
    And the html element has lang="en-GB"
    When the extension extracts standard HTML metadata
    Then the title is "Example Article Title"
    And the description is "A concise summary."
    And the author is "Jane Doe"
    And the keywords are "metadata, seo, social"
    And the robots directive is "index, follow"
    And the document language is "en-GB"

  Scenario: Canonical and icon links
    Given the page URL is "https://example.com/blog/post/"
    And the page head contains:
      """html
      <link rel="canonical" href="../post">
      <link rel="icon" href="/favicon.ico">
      <link rel="apple-touch-icon" href="/icons/touch-192.png">
      """
    When the extension extracts standard HTML metadata
    Then the canonical URL is "https://example.com/blog/post"
    And the favicon URL is "https://example.com/favicon.ico"
    And the touch icon URL is "https://example.com/icons/touch-192.png"

  Scenario: Missing title is flagged
    Given the page has no title element
    When the extension extracts standard HTML metadata
    Then the title is reported as missing
    And the section warns that the page has no title

  Scenario: Document character encoding
    Given the document declares charset "utf-8"
    When the extension extracts standard HTML metadata
    Then the charset is "utf-8"

  Scenario: Empty metadata values are treated as missing
    Given the page head contains:
      """html
      <meta name="description" content="   ">
      <meta name="author" content="">
      """
    When the extension extracts standard HTML metadata
    Then the description is reported as missing
    And the author is reported as missing

  Scenario: Duplicate metadata tags
    Given the page head contains two meta description tags
    When the extension extracts standard HTML metadata
    Then the first description in document order is reported
    And the section warns that duplicate description tags were found

  Scenario Outline: Recognized meta names are matched case-insensitively
    Given the page head contains a meta tag named "<name>" with content "<value>"
    When the extension extracts standard HTML metadata
    Then the reported <field> value is "<value>"

    Examples:
      | name        | value          | field       |
      | DESCRIPTION | Page summary   | description |
      | Author      | Jane Doe       | author      |
      | RoBoTs      | noindex        | robots      |
      | keywords    | one, two       | keywords    |

  Scenario: Unrecognized meta tags remain available as raw data
    Given the page head contains a meta tag named "custom-field" with content "custom value"
    When the extension extracts standard HTML metadata
    Then the normalized fields do not include "custom-field"
    And the raw tag list includes name "custom-field" with content "custom value"
